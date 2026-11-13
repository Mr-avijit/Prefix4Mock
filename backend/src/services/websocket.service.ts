// src/services/websocket.service.ts
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { SessionService } from './session.service';
import { AuthenticatedUser } from '../types';
import { prisma } from '../config/prisma';
import { logger } from '../utils/logger';

export interface AuthenticatedWebSocket extends WebSocket {
  user?: AuthenticatedUser;
  subscribedSessions: Set<string>;
  isAlive: boolean;
}

export class WebSocketService {
  private static wss: WebSocketServer | null = null;
  // Map of sessionId -> Set of active WebSockets subscribed to that session
  private static sessionRooms: Map<string, Set<AuthenticatedWebSocket>> = new Map();

  /**
   * Initialize WebSocket server attached to HTTP server.
   */
  static init(server: http.Server): WebSocketServer {
    if (this.wss) return this.wss;

    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', async (ws: WebSocket, req: http.IncomingMessage) => {
      const client = ws as AuthenticatedWebSocket;
      client.subscribedSessions = new Set();
      client.isAlive = true;

      client.on('pong', () => {
        client.isAlive = true;
      });

      // 1. Authenticate via URL query parameter ?token=<jwt> or cookie
      let token: string | null = null;
      try {
        const parsedUrl = new URL(req.url || '', `http://${req.headers.host || 'localhost'}`);
        token = parsedUrl.searchParams.get('token');

        if (!token && req.headers.cookie) {
          const cookies = Object.fromEntries(
            req.headers.cookie.split(';').map((c) => {
              const [k, ...v] = c.trim().split('=');
              return [k, decodeURIComponent(v.join('='))];
            })
          );
          token = cookies[SessionService.ACCESS_COOKIE_NAME] || cookies[SessionService.COOKIE_NAME] || null;
        }
      } catch (parseErr) {
        logger.warn('[WebSocket] Error parsing connection URL or cookies:', parseErr);
      }

      if (!token) {
        client.send(JSON.stringify({ type: 'error', code: 'UNAUTHORIZED', message: 'Authentication token required' }));
        client.close(4401, 'Unauthorized');
        return;
      }

      const user = await SessionService.verifySessionToken(token);
      if (!user) {
        client.send(JSON.stringify({ type: 'error', code: 'UNAUTHORIZED', message: 'Invalid or expired session token' }));
        client.close(4401, 'Unauthorized');
        return;
      }

      client.user = user;
      client.send(
        JSON.stringify({
          type: 'authenticated',
          user: { id: user.id, email: user.email, role: user.role },
          timestamp: new Date().toISOString(),
        })
      );

      // 2. Handle messages from client
      client.on('message', async (rawMessage: string | Buffer) => {
        try {
          const payload = JSON.parse(rawMessage.toString());
          await WebSocketService.handleClientMessage(client, payload);
        } catch (err: any) {
          logger.warn('[WebSocket] Malformed message received:', err.message);
          client.send(JSON.stringify({ type: 'error', code: 'BAD_REQUEST', message: 'Malformed JSON payload' }));
        }
      });

      // 3. Handle disconnect
      client.on('close', () => {
        WebSocketService.removeClientFromAllRooms(client);
      });

      client.on('error', (err) => {
        logger.error('[WebSocket] Client error:', err);
        WebSocketService.removeClientFromAllRooms(client);
      });
    });

    // 4. Ping/pong interval to detect stale/dead sockets
    const pingInterval = setInterval(() => {
      if (!this.wss) return;
      this.wss.clients.forEach((wsClient) => {
        const client = wsClient as AuthenticatedWebSocket;
        if (!client.isAlive) {
          WebSocketService.removeClientFromAllRooms(client);
          return client.terminate();
        }
        client.isAlive = false;
        client.ping();
      });
    }, 30000);
    pingInterval.unref();

    this.wss.on('close', () => {
      clearInterval(pingInterval);
    });

    logger.info('[WebSocketService] WebSocket server initialized on path /ws');
    return this.wss;
  }

  /**
   * Handle incoming client message (subscription, heartbeat, leave).
   */
  private static async handleClientMessage(client: AuthenticatedWebSocket, payload: any) {
    if (!client.user) {
      client.send(JSON.stringify({ type: 'error', code: 'UNAUTHORIZED', message: 'Not authenticated' }));
      return;
    }

    const { action, type, sessionId } = payload;
    const command = action || type;

    switch (command) {
      case 'subscribe':
      case 'join_session': {
        if (!sessionId || typeof sessionId !== 'string') {
          client.send(JSON.stringify({ type: 'error', code: 'BAD_REQUEST', message: 'sessionId is required' }));
          return;
        }

        // Room subscription authorization check
        const isAuthorized = await WebSocketService.checkSessionRoomAccess(client.user, sessionId);
        if (!isAuthorized) {
          client.send(
            JSON.stringify({
              type: 'error',
              code: 'FORBIDDEN',
              sessionId,
              message: 'Forbidden: You do not have permission to subscribe to this session room.',
            })
          );
          return;
        }

        // Register in session room
        if (!this.sessionRooms.has(sessionId)) {
          this.sessionRooms.set(sessionId, new Set());
        }
        this.sessionRooms.get(sessionId)!.add(client);
        client.subscribedSessions.add(sessionId);

        client.send(
          JSON.stringify({
            type: 'subscribed',
            sessionId,
            timestamp: new Date().toISOString(),
          })
        );
        break;
      }

      case 'unsubscribe':
      case 'leave_session': {
        if (sessionId && this.sessionRooms.has(sessionId)) {
          this.sessionRooms.get(sessionId)!.delete(client);
          client.subscribedSessions.delete(sessionId);
          client.send(JSON.stringify({ type: 'unsubscribed', sessionId }));
        }
        break;
      }

      case 'heartbeat':
      case 'ping': {
        client.isAlive = true;
        client.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        break;
      }

      default:
        client.send(JSON.stringify({ type: 'ack', received: command }));
        break;
    }
  }

  /**
   * Strictly verify if user is allowed to subscribe to a session's real-time events.
   */
  static async checkSessionRoomAccess(user: AuthenticatedUser, sessionId: string): Promise<boolean> {
    try {
      // 1. Admin has global visibility
      if (user.role === 'admin') return true;

      // 2. Fetch mock to check ownership
      const mock = await prisma.mocks.findUnique({
        where: { id: sessionId },
        select: { id: true, created_by: true, status: true },
      });
      if (!mock) return false;

      // 3. Expert can access only their own sessions
      if (user.role === 'expert') {
        return mock.created_by === user.id;
      }

      // 4. Student / Aspirant: allowed only if registered for the session
      if (user.role === 'student' || user.role === 'aspirant') {
        const reg = await prisma.session_registrations.findFirst({
          where: {
            mock_id: sessionId,
            user_id: user.id,
          },
          select: { id: true },
        });
        return Boolean(reg);
      }

      return false;
    } catch (err: any) {
      logger.error('[WebSocketService.checkSessionRoomAccess] Error:', err);
      return false;
    }
  }

  /**
   * Broadcast an event to all authorized subscribers of a specific session room.
   */
  static broadcastToSession(sessionId: string, event: string, data: any) {
    const room = this.sessionRooms.get(sessionId);
    if (!room || room.size === 0) return;

    const message = JSON.stringify({
      type: event,
      sessionId,
      data,
      timestamp: new Date().toISOString(),
    });

    room.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  /**
   * Clean up client when connection closes.
   */
  private static removeClientFromAllRooms(client: AuthenticatedWebSocket) {
    client.subscribedSessions.forEach((sessionId) => {
      const room = this.sessionRooms.get(sessionId);
      if (room) {
        room.delete(client);
        if (room.size === 0) {
          this.sessionRooms.delete(sessionId);
        }
      }
    });
    client.subscribedSessions.clear();
  }

  /**
   * Helper to inspect room subscribers (for testing and telemetry).
   */
  static getRoomSubscriberCount(sessionId: string): number {
    return this.sessionRooms.get(sessionId)?.size || 0;
  }
}
