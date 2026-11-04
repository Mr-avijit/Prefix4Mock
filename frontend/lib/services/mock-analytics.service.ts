// frontend/lib/services/mock-analytics.service.ts
import { fetchFromBackend } from "./http-client";

export class MockAnalyticsService {
  /**
   * Compute comprehensive analytics for a Live Mock.
   */
  static async getMockAnalytics(mockId: string): Promise<any> {
    return fetchFromBackend(`/api/admin/mocks/${mockId}/analytics`);
  }
}
