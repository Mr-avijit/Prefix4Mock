// frontend/lib/services/roadmap.service.ts
import { apiClient } from "../api-client";

export interface RoadmapAttachedResource {
  id: string;
  title: string;
  file_extension: string;
  mime_type?: string;
  file_size_bytes: number;
  access_type: "free" | "subscription_protected" | "assigned_only";
  download_policy: "download_allowed" | "preview_only" | "subscription_required" | "download_disabled";
  is_available: boolean;
}

export interface RoadmapTask {
  id: string;
  milestone_id: string;
  title: string;
  description: string | null;
  task_type: "read_resource" | "practice_questions" | "revision" | "take_mock" | "analyze_pyq";
  estimated_minutes: number;
  order_index: number;
  is_mandatory: boolean;
  is_completed?: boolean;
  resource?: RoadmapAttachedResource | null;
}

export interface RoadmapMilestone {
  id: string;
  phase_id: string;
  title: string;
  description: string | null;
  order_index: number;
  tasks: RoadmapTask[];
  total_tasks: number;
  completed_tasks: number;
  is_completed?: boolean;
}

export interface RoadmapPhase {
  id: string;
  roadmap_id: string;
  title: string;
  description: string | null;
  order_index: number;
  target_week_start: number;
  target_week_end: number;
  milestones: RoadmapMilestone[];
  total_tasks: number;
  completed_tasks: number;
  is_completed?: boolean;
}

export interface Roadmap {
  id: string;
  title: string;
  description: string | null;
  exam_id: string;
  exam_name?: string;
  exam_code?: string;
  exam_category_id?: string | null;
  target_duration_weeks: number;
  estimated_total_hours: number;
  difficulty_level: "beginner" | "intermediate" | "advanced" | "comprehensive";
  access_type: "free" | "subscription_protected";
  status: "draft" | "published" | "archived";
  published_at: string | null;
  tags?: string[];
  phase_count?: number;
  milestone_count?: number;
  task_count?: number;
  enrollment_count?: number;
  is_enrolled?: boolean;
}

export interface RoadmapDetails extends Roadmap {
  phases: RoadmapPhase[];
  total_tasks: number;
  completed_tasks: number;
  progress_percentage: number;
  next_task?: RoadmapTask | null;
  enrollment_status?: "active" | "completed" | "paused" | null;
  enrolled_at?: string | null;
  last_activity_at?: string | null;
}

export interface RoadmapEnrollment {
  enrollment_id: string;
  enrollment_status: "active" | "completed" | "paused";
  enrolled_at: string;
  completed_at: string | null;
  last_activity_at: string;
  daily_study_goal_minutes: number;
  target_completion_date: string | null;
  roadmap_id: string;
  title: string;
  description: string | null;
  difficulty_level: string;
  target_duration_weeks: number;
  estimated_total_hours: number;
  access_type: string;
  exam_name?: string;
  exam_code?: string;
  total_tasks: number;
  completed_tasks: number;
  progress_percentage: number;
}

export interface AdminRoadmapAnalytics {
  total_roadmaps: number;
  published_roadmaps: number;
  draft_roadmaps: number;
  archived_roadmaps?: number;
  premium_roadmaps: number;
  total_enrollments: number;
  completed_enrollments: number;
  completion_rate_percentage: number;
}

export class RoadmapClientService {
  /**
   * 1. Discovery: List Published Roadmaps
   */
  static async listRoadmaps(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: Roadmap[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/roadmaps?${query}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 2. Details: Get Full Structured Roadmap
   */
  static async getRoadmapDetails(id: string): Promise<{ roadmap: RoadmapDetails }> {
    const res = await apiClient.get<{ roadmap: RoadmapDetails }>(`/api/roadmaps/${id}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 3. Enrollment: Enroll in Roadmap
   */
  static async enroll(id: string, options: { targetDate?: string; dailyGoalMinutes?: number } = {}) {
    const res = await apiClient.post<any>(`/api/roadmaps/${id}/enroll`, options);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 4. Personal Enrollments
   */
  static async getMyEnrollments(status?: string): Promise<{ items: RoadmapEnrollment[] }> {
    const query = status ? `?status=${status}` : "";
    const res = await apiClient.get<{ items: RoadmapEnrollment[] }>(`/api/roadmaps/my-enrollments${query}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 5. Task Progression
   */
  static async updateTaskProgress(
    taskId: string,
    status: "completed" | "in_progress",
    notes?: string,
    timeSpentMinutes?: number
  ) {
    const res = await apiClient.post<any>(`/api/roadmaps/tasks/${taskId}/progress`, {
      status,
      notes,
      timeSpentMinutes,
    });
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 6. Dashboard Active Roadmap Widget
   */
  static async getDashboardWidget(): Promise<{ roadmap: RoadmapDetails } | null> {
    const res = await apiClient.get<{ roadmap: RoadmapDetails } | null>("/api/roadmaps/dashboard-widget");
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 7. Admin: Create Roadmap
   */
  static async adminCreateRoadmap(payload: any): Promise<Roadmap> {
    const res = await apiClient.post<Roadmap>("/api/admin/roadmaps", payload);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 8. Admin: Update Roadmap
   */
  static async adminUpdateRoadmap(id: string, payload: any): Promise<Roadmap> {
    const res = await apiClient.put<Roadmap>(`/api/admin/roadmaps/${id}`, payload);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 9. Admin: Delete Roadmap
   */
  static async adminDeleteRoadmap(id: string): Promise<{ id: string; deleted: boolean }> {
    const res = await apiClient.delete<any>(`/api/admin/roadmaps/${id}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 10. Admin: Publish / Unpublish Roadmap
   */
  static async adminSetPublishStatus(id: string, publish: boolean): Promise<Roadmap> {
    const res = await apiClient.post<Roadmap>(`/api/admin/roadmaps/${id}/publish`, { publish });
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 10b. Admin: Archive Roadmap
   */
  static async adminArchiveRoadmap(id: string): Promise<Roadmap> {
    const res = await apiClient.post<Roadmap>(`/api/admin/roadmaps/${id}/archive`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 10c. Admin: Unarchive Roadmap
   */
  static async adminUnarchiveRoadmap(id: string): Promise<Roadmap> {
    const res = await apiClient.post<Roadmap>(`/api/admin/roadmaps/${id}/unarchive`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 10d. Admin: List All Roadmaps (Published, Draft, Archived)
   */
  static async adminListRoadmaps(params: Record<string, any> = {}) {
    const query = new URLSearchParams(params).toString();
    const res = await apiClient.get<{
      items: Roadmap[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(`/api/admin/roadmaps?${query}`);
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 11. Admin: Save Structure (Phases, Milestones & Tasks)
   */
  static async adminSaveStructure(id: string, phases: any[]): Promise<{ roadmap: RoadmapDetails }> {
    const res = await apiClient.post<{ roadmap: RoadmapDetails }>(`/api/admin/roadmaps/${id}/structure`, {
      phases,
    });
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }

  /**
   * 12. Admin: Analytics
   */
  static async adminGetAnalytics(): Promise<AdminRoadmapAnalytics> {
    const res = await apiClient.get<AdminRoadmapAnalytics>("/api/admin/roadmaps/analytics");
    return (res as any)?.data !== undefined ? (res as any).data : res;
  }
}
