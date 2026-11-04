// frontend/lib/services/notification.service.ts
import { fetchFromBackend } from "./http-client";

export class NotificationService {
  static async sendApprovalEmail(userId: string, email: string): Promise<{ success: boolean; alreadySent?: boolean }> {
    return fetchFromBackend(`/api/admin/users/${userId}/approval`, {
      method: "POST",
      body: JSON.stringify({ action: "approve", email }),
    });
  }

  static async sendOnboardingCompletionEmail(userId: string, email: string, schoolName: string): Promise<{ success: boolean }> {
    return { success: true };
  }

  static async sendGenericOnboardingCompletionEmail(userId: string, email: string, roleCode: string): Promise<{ success: boolean; alreadySent?: boolean }> {
    return { success: true };
  }
}
