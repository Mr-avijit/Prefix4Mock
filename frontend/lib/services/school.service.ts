// frontend/lib/services/school.service.ts
import { fetchFromBackend } from "./http-client";

export interface SchoolData {
  name: string;
  udise_code?: string | null;
  address?: any | null; // JSONB
  status?: "active" | "inactive";
  state?: string;
  district?: string | null;
  block?: string | null;
  management?: string | null;
  category?: string | null;
  pin_code?: string | null;
}

export class SchoolService {
  /**
   * Verify if the current user is an admin.
   */
  static async isAdmin(_userId?: string): Promise<boolean> {
    try {
      const data = await fetchFromBackend("/api/auth/me");
      return data?.user?.role === "admin";
    } catch {
      return false;
    }
  }

  /**
   * Fetch paginated list of schools with filtering & search via Express backend.
   */
  static async getSchoolsList(params: {
    search?: string;
    district?: string;
    block?: string;
    management?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    list: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const qParams = new URLSearchParams();
    if (params.search) qParams.set("search", params.search);
    if (params.district) qParams.set("district", params.district);
    if (params.block) qParams.set("block", params.block);
    if (params.management) qParams.set("management", params.management);
    if (params.status) qParams.set("status", params.status);
    if (params.page) qParams.set("page", String(params.page));
    if (params.limit) qParams.set("limit", String(params.limit));

    return fetchFromBackend(`/api/admin/content/schools?${qParams.toString()}`);
  }

  /**
   * Fetch single school details by ID via Express backend.
   */
  static async getSchoolDetails(id: string): Promise<any> {
    const data = await fetchFromBackend(`/api/admin/content/schools/${id}`);
    return data?.school || data;
  }

  /**
   * Create a new school via Express backend.
   */
  static async createSchool(_userId: string, data: SchoolData): Promise<string> {
    const res = await fetchFromBackend("/api/admin/content/schools", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return res?.id || res?.school?.id || "";
  }

  /**
   * Update existing school details via Express backend.
   */
  static async updateSchool(id: string, _userId: string, data: Partial<SchoolData>): Promise<void> {
    await fetchFromBackend(`/api/admin/content/schools/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  /**
   * Fetch distinct metadata for filter dropdowns via Express backend.
   */
  static async getDistinctMetadata(): Promise<{
    districts: string[];
    blocks: string[];
    managements: string[];
    categories: string[];
  }> {
    return fetchFromBackend("/api/admin/content/schools/metadata");
  }

  /**
   * Fetch distinct blocks for a specific district via Express backend.
   */
  static async getDistinctBlocks(district?: string): Promise<string[]> {
    const qParams = district ? `?district=${encodeURIComponent(district)}` : "";
    const data = await fetchFromBackend(`/api/admin/content/schools/blocks${qParams}`);
    return data?.blocks || [];
  }
}
