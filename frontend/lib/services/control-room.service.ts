// frontend/lib/services/control-room.service.ts
import { fetchFromBackend } from "./http-client";
import { ControlRoomSession, ControlRoomBroadcast, ControlRoomLiveLog } from "@/types/mock";

export class ControlRoomService {
  /**
   * Fetch complete Control Room overview data for a Live Mock.
   */
  static async getControlRoomOverview(mockId: string): Promise<any> {
    return fetchFromBackend(`/api/admin/mocks/${mockId}/control-room`);
  }

  /**
   * Execute an administrative control room intervention.
   */
  static async executeAction(action: {
    action_type: string;
    mock_id: string;
    target_session_id?: string;
    performed_by: string;
    metadata?: any;
  }): Promise<void> {
    await fetchFromBackend(`/api/admin/mocks/${action.mock_id}/control-room`, {
      method: "POST",
      body: JSON.stringify(action),
    });
  }

  /**
   * Send a real-time broadcast message to all live participants in a mock exam.
   */
  static async sendBroadcast(mockId: string, message: string, adminId: string): Promise<void> {
    await fetchFromBackend(`/api/admin/mocks/${mockId}/control-room`, {
      method: "POST",
      body: JSON.stringify({
        action_type: "broadcast_message",
        mock_id: mockId,
        performed_by: adminId,
        metadata: { message },
      }),
    });
  }
}
