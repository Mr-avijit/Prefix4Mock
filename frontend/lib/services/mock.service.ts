// frontend/lib/services/mock.service.ts
import { fetchFromBackend } from "./http-client";
import { LiveMock, MockStatus, MockWorkflow } from "@/types/mock";

export class MockService {
  /**
   * Fetch list of mock tests filtered by status, creator, or target audience.
   */
  static async getMocksList(params: {
    role?: string;
    userId?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{ list: any[]; total: number; page: number; limit: number; totalPages: number }> {
    const qParams = new URLSearchParams();
    if (params.status) qParams.set("status", params.status);
    if (params.search) qParams.set("search", params.search);
    if (params.page) qParams.set("page", String(params.page));
    if (params.limit) qParams.set("limit", String(params.limit));

    const endpoint = params.role === "expert" ? "/api/expert/mocks" : "/api/admin/mocks";
    return fetchFromBackend(`${endpoint}?${qParams.toString()}`);
  }

  /**
   * Fetch complete mock test details by ID.
   */
  static async getMockById(id: string): Promise<any> {
    const data = await fetchFromBackend(`/api/admin/mocks/${id}`);
    return data?.mock || data;
  }

  /**
   * Create a new mock test draft.
   */
  static async createMock(data: any): Promise<any> {
    const res = await fetchFromBackend("/api/admin/mocks", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res?.mock || res;
  }

  /**
   * Update an existing mock test draft or content.
   */
  static async updateMock(id: string, data: any): Promise<any> {
    const res = await fetchFromBackend(`/api/admin/mocks/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    return res?.mock || res;
  }

  /**
   * Expert workflow: Submit mock test for Admin review.
   */
  static async submitMockForReview(id: string, userId?: string): Promise<any> {
    return fetchFromBackend(`/api/expert/mocks/${id}/submit`, {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
  }

  /**
   * Admin workflow: Approve mock test.
   */
  static async approveMock(id: string, adminId: string, notes?: string): Promise<any> {
    return fetchFromBackend("/api/admin/mocks/approval", {
      method: "POST",
      body: JSON.stringify({ mockId: id, action: "approve", adminId, notes }),
    });
  }

  /**
   * Admin workflow: Reject mock test.
   */
  static async rejectMock(id: string, adminId: string, reason: string): Promise<any> {
    return fetchFromBackend("/api/admin/mocks/approval", {
      method: "POST",
      body: JSON.stringify({ mockId: id, action: "reject", adminId, notes: reason }),
    });
  }

  /**
   * Get count of pending review mocks for dashboard indicators.
   */
  static async getPendingApprovalsCount(): Promise<number> {
    try {
      const data = await fetchFromBackend("/api/admin/mocks/approval");
      return data?.count || 0;
    } catch {
      return 0;
    }
  }
}
