// src/services/school.service.ts
import { prisma } from "../config/prisma";
import { taxonomy_status_enum } from "@prisma/client";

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
   * Verify if the given user is an admin via Prisma.
   */
  static async isAdmin(userId: string): Promise<boolean> {
    const userRole = await prisma.user_roles.findFirst({
      where: { user_id: userId },
      include: { roles: true },
    });

    return userRole?.roles?.code === "admin";
  }

  /**
   * Fetch list of schools with server-side pagination, search, sorting, and filtering via Prisma.
   */
  static async getSchoolsList(params: {
    search?: string;
    district?: string;
    block?: string;
    management?: string;
    category?: string;
    status?: string;
    pin_code?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: "ASC" | "DESC";
  }) {
    const page = params.page || 1;
    const limit = params.limit || 25;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (params.status && params.status !== "all") {
      where.status = params.status as taxonomy_status_enum;
    }
    if (params.district && params.district !== "all") {
      where.district = params.district;
    }
    if (params.block && params.block !== "all") {
      where.block = params.block;
    }
    if (params.management && params.management !== "all") {
      where.management = params.management;
    }
    if (params.category && params.category !== "all") {
      where.category = params.category;
    }
    if (params.pin_code && params.pin_code.trim()) {
      where.pin_code = { contains: params.pin_code.trim(), mode: "insensitive" };
    }

    if (params.search && params.search.trim()) {
      const cleanSearch = params.search.trim();
      where.OR = [
        { name: { contains: cleanSearch, mode: "insensitive" } },
        { udise_code: { contains: cleanSearch, mode: "insensitive" } },
        { pin_code: { contains: cleanSearch, mode: "insensitive" } },
      ];
    }

    const allowedSortFields = [
      "name",
      "district",
      "block",
      "management",
      "category",
      "pin_code",
      "status",
      "udise_code",
      "created_at",
      "updated_at",
    ];
    const sortBy = allowedSortFields.includes(params.sortBy || "") ? (params.sortBy || "name") : "name";
    const sortOrder = params.sortOrder === "DESC" ? "desc" : "asc";

    const [data, count] = await Promise.all([
      prisma.schools.findMany({
        where,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      prisma.schools.count({ where }),
    ]);

    return {
      list: data || [],
      totalRecords: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }

  /**
   * Fetch a single school's details by ID via Prisma.
   */
  static async getSchoolDetails(schoolId: string) {
    return prisma.schools.findUnique({
      where: { id: schoolId },
    });
  }

  /**
   * Create a new school record via Prisma.
   */
  static async createSchool(userId: string, data: SchoolData) {
    // Check duplicate UDISE code if provided
    if (data.udise_code && data.udise_code.trim() !== "") {
      const existing = await prisma.schools.findUnique({
        where: { udise_code: data.udise_code.trim() },
        select: { id: true, name: true },
      });

      if (existing) {
        throw new Error(`A school named "${existing.name}" already exists with UDISE code "${data.udise_code}".`);
      }
    }

    const created = await prisma.schools.create({
      data: {
        name: data.name.trim(),
        udise_code: data.udise_code ? data.udise_code.trim() : null,
        address: data.address || undefined,
        status: (data.status as taxonomy_status_enum) || taxonomy_status_enum.active,
        state: data.state || "West Bengal",
        district: data.district ? data.district.trim() : null,
        block: data.block ? data.block.trim() : null,
        management: data.management ? data.management.trim() : null,
        category: data.category ? data.category.trim() : null,
        pin_code: data.pin_code ? data.pin_code.trim() : null,
      },
    });

    // Log mutation in audit log
    await prisma.audit_logs.create({
      data: {
        actor_user_id: userId,
        resource_type: "school",
        resource_id: created.id,
        action: "school_created",
        reason: `Created new school: ${created.name} (UDISE: ${created.udise_code || "N/A"})`,
      },
    });

    return created.id;
  }

  /**
   * Update an existing school record via Prisma.
   */
  static async updateSchool(userId: string, schoolId: string, data: Partial<SchoolData>) {
    const current = await this.getSchoolDetails(schoolId);
    if (!current) throw new Error("School not found.");

    if (data.udise_code && data.udise_code.trim() !== "" && data.udise_code.trim() !== current.udise_code) {
      const existing = await prisma.schools.findUnique({
        where: { udise_code: data.udise_code.trim() },
        select: { id: true, name: true },
      });

      if (existing) {
        throw new Error(`Another school named "${existing.name}" already exists with UDISE code "${data.udise_code}".`);
      }
    }

    const updateData: any = {
      updated_at: new Date(),
    };

    if (data.name !== undefined) updateData.name = data.name.trim();
    if (data.udise_code !== undefined) updateData.udise_code = data.udise_code ? data.udise_code.trim() : null;
    if (data.address !== undefined) updateData.address = data.address;
    if (data.status !== undefined) updateData.status = data.status as taxonomy_status_enum;
    if (data.state !== undefined) updateData.state = data.state;
    if (data.district !== undefined) updateData.district = data.district ? data.district.trim() : null;
    if (data.block !== undefined) updateData.block = data.block ? data.block.trim() : null;
    if (data.management !== undefined) updateData.management = data.management ? data.management.trim() : null;
    if (data.category !== undefined) updateData.category = data.category ? data.category.trim() : null;
    if (data.pin_code !== undefined) updateData.pin_code = data.pin_code ? data.pin_code.trim() : null;

    await prisma.schools.update({
      where: { id: schoolId },
      data: updateData,
    });

    // Log mutation in audit log
    await prisma.audit_logs.create({
      data: {
        actor_user_id: userId,
        resource_type: "school",
        resource_id: schoolId,
        action: "school_updated",
        reason: `Updated school fields on school: ${updateData.name || current.name}`,
      },
    });

    return true;
  }

  /**
   * Fetch distinct dropdown metadata values via SQL-level SELECT DISTINCT queries.
   */
  static async getDistinctMetadata() {
    const [districtRows, categoryRows, managementRows] = await Promise.all([
      prisma.schools.findMany({
        distinct: ["district"],
        where: { district: { not: null } },
        select: { district: true },
        orderBy: { district: "asc" },
      }),
      prisma.schools.findMany({
        distinct: ["category"],
        where: { category: { not: null } },
        select: { category: true },
        orderBy: { category: "asc" },
      }),
      prisma.schools.findMany({
        distinct: ["management"],
        where: { management: { not: null } },
        select: { management: true },
        orderBy: { management: "asc" },
      }),
    ]);

    const districts = districtRows.map((r) => r.district).filter(Boolean) as string[];
    const categories = categoryRows.map((r) => r.category).filter(Boolean) as string[];
    const managements = managementRows.map((r) => r.management).filter(Boolean) as string[];

    return {
      districts,
      categories,
      managements,
    };
  }

  /**
   * Fetch distinct blocks for a district via SQL-level SELECT DISTINCT.
   */
  static async getDistinctBlocks(district: string) {
    const rows = await prisma.schools.findMany({
      distinct: ["block"],
      where: {
        district,
        block: { not: null },
      },
      select: { block: true },
      orderBy: { block: "asc" },
    });

    return rows.map((r) => r.block).filter(Boolean) as string[];
  }
}
