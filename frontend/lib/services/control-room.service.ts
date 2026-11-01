// lib/services/control-room.service.ts
import { createAdminClient } from '@/lib/supabase/server';
import { MockService } from './mock.service';
import { ControlRoomSession, ControlRoomBroadcast, ControlRoomLiveLog } from '@/types/mock';

export class ControlRoomService {
  /**
   * Fetch complete Control Room overview data for a Live Mock.
   */
  static async getControlRoomOverview(mockId: string) {
    const supabase = createAdminClient();

    const mock = await MockService.getMockById(mockId);
    if (!mock) throw new Error('Live mock session not found.');

    // Ensure Control Room is only accessible if Approved, Scheduled, Live, or Completed
    if (['draft', 'ready_for_review', 'resubmitted', 'rejected'].includes(mock.status)) {
      throw new Error(`Control Room is locked until Admin Approval. Current status: ${mock.status}`);
    }

    // Fetch live participant sessions
    const { data: participantSessions } = await supabase
      .from('control_room_sessions')
      .select(`
        *,
        user:users!user_id(email)
      `)
      .eq('mock_id', mock.id);

    // Compute live participant stats
    const sessions = (participantSessions || []) as unknown as ControlRoomSession[];
    const stats = {
      totalJoined: sessions.length,
      active: sessions.filter(s => s.status === 'attempting' || s.status === 'online').length,
      completed: sessions.filter(s => s.status === 'completed').length,
      disconnected: sessions.filter(s => s.status === 'disconnected' || s.status === 'suspicious').length,
      paused: sessions.filter(s => s.is_paused).length,
    };

    // Fetch recent live activity logs
    const { data: logs } = await supabase
      .from('control_room_live_logs')
      .select('*')
      .eq('mock_id', mock.id)
      .order('created_at', { ascending: false })
      .limit(30);

    // Fetch recent broadcasts
    const { data: broadcasts } = await supabase
      .from('control_room_broadcasts')
      .select('*')
      .eq('mock_id', mock.id)
      .order('sent_at', { ascending: false })
      .limit(10);

    return {
      mock,
      stats,
      sessions,
      logs: (logs || []) as ControlRoomLiveLog[],
      broadcasts: (broadcasts || []) as ControlRoomBroadcast[],
    };
  }

  /**
   * Execute Admin Live Control Action.
   */
  static async executeAction(
    mockId: string,
    adminId: string,
    action: string,
    payload: {
      target_user_id?: string;
      extension_mins?: number;
      exam_date?: string;
      start_time?: string;
      timezone?: string;
      question_ids?: string[];
    }
  ) {
    const supabase = createAdminClient();
    const mock = await MockService.getMockById(mockId);
    if (!mock) throw new Error('Mock test not found.');

    let details = '';
    let severity: 'info' | 'warning' | 'critical' = 'info';
    let eventType = 'exam_event';

    switch (action) {
      case 'pause_exam':
        details = `Admin paused live mock: "${mock.title}".`;
        eventType = 'exam_paused';
        severity = 'warning';

        await supabase.from('mocks').update({ status: 'approved' }).eq('id', mock.id);
        await supabase
          .from('control_room_sessions')
          .update({ is_paused: true })
          .eq('mock_id', mock.id)
          .eq('status', 'attempting');
        break;

      case 'resume_exam':
        details = `Admin resumed live mock: "${mock.title}".`;
        eventType = 'exam_resumed';

        await supabase.from('mocks').update({ status: 'live' }).eq('id', mock.id);
        await supabase
          .from('control_room_sessions')
          .update({ is_paused: false })
          .eq('mock_id', mock.id)
          .eq('status', 'attempting');
        break;

      case 'extend_time':
        const extMins = payload.extension_mins || 10;
        details = `Admin extended exam duration by ${extMins} minutes.`;
        eventType = 'time_extended';

        if (mock.schedule) {
          const newMins = (mock.schedule.duration_mins || 60) + extMins;
          await supabase
            .from('mock_schedules')
            .update({ duration_mins: newMins })
            .eq('mock_id', mock.id);
        }
        break;

      case 'end_exam':
        details = `Admin manually ended live mock: "${mock.title}". All active candidates submitted.`;
        eventType = 'exam_ended';
        severity = 'critical';

        await supabase.from('mocks').update({ status: 'completed' }).eq('id', mock.id);
        await supabase
          .from('control_room_sessions')
          .update({ status: 'completed' })
          .eq('mock_id', mock.id)
          .in('status', ['online', 'attempting']);

        await supabase
          .from('test_sessions')
          .update({ status: 'submitted', submitted_at: new Date().toISOString() })
          .eq('mock_id', mock.id)
          .eq('status', 'active');
        break;

      case 'force_submit':
        if (!payload.target_user_id) throw new Error('target_user_id is required for force_submit.');
        details = `Admin force-submitted candidate (ID: ${payload.target_user_id}).`;
        eventType = 'force_submit';
        severity = 'warning';

        await supabase
          .from('control_room_sessions')
          .update({ status: 'completed' })
          .eq('mock_id', mock.id)
          .eq('user_id', payload.target_user_id);

        await supabase
          .from('test_sessions')
          .update({ status: 'submitted', submitted_at: new Date().toISOString() })
          .eq('mock_id', mock.id)
          .eq('user_id', payload.target_user_id)
          .eq('status', 'active');
        break;

      case 'allow_reentry':
        if (!payload.target_user_id) throw new Error('target_user_id is required.');
        details = `Admin allowed re-entry for user ID: ${payload.target_user_id}.`;
        eventType = 'reentry_allowed';

        await supabase
          .from('control_room_sessions')
          .update({ is_reentry_allowed: true })
          .eq('mock_id', mock.id)
          .eq('user_id', payload.target_user_id);
        break;

      case 'disable_reentry':
        if (!payload.target_user_id) throw new Error('target_user_id is required.');
        details = `Admin disabled re-entry for user ID: ${payload.target_user_id}.`;
        eventType = 'reentry_disabled';

        await supabase
          .from('control_room_sessions')
          .update({ is_reentry_allowed: false })
          .eq('mock_id', mock.id)
          .eq('user_id', payload.target_user_id);
        break;

      default:
        throw new Error(`Unsupported Control Room action: ${action}`);
    }

    // Write audit log
    await supabase.from('control_room_admin_actions').insert({
      mock_id: mock.id,
      admin_id: adminId,
      action,
      target_user_id: payload.target_user_id || null,
      details,
    });

    // Write live log
    await supabase.from('control_room_live_logs').insert({
      mock_id: mock.id,
      user_id: payload.target_user_id || null,
      event_type: eventType,
      message: details,
      severity,
    });

    return { status: 'success', details };
  }

  /**
   * Send live announcement/broadcast to candidates during mock exam.
   */
  static async sendBroadcast(
    mockId: string,
    adminId: string,
    payload: {
      type: 'text' | 'warning' | 'reminder' | 'update' | 'time_extension' | 'technical';
      target_type: 'all' | 'candidate' | 'batch' | 'selected';
      target_value?: string;
      message: string;
    }
  ) {
    const supabase = createAdminClient();

    const { data: broadcast, error } = await supabase
      .from('control_room_broadcasts')
      .insert({
        mock_id: mockId,
        sent_by: adminId,
        type: payload.type || 'text',
        target_type: payload.target_type || 'all',
        target_value: payload.target_value || null,
        message: payload.message,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);

    // Log event
    await supabase.from('control_room_live_logs').insert({
      mock_id: mockId,
      event_type: 'broadcast_sent',
      message: `Broadcast (${payload.type}): ${payload.message}`,
      severity: payload.type === 'warning' ? 'warning' : 'info',
    });

    return broadcast;
  }
}
