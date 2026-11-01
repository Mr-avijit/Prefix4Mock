// lib/services/school.service.ts
import { createAdminClient } from '@/lib/supabase/server';

export interface SchoolData {
  name: string;
  udise_code?: string | null;
  address?: any | null; // JSONB
  status?: 'active' | 'inactive';
  state?: string;
  district?: string | null;
  block?: string | null;
  management?: string | null;
  category?: string | null;
  pin_code?: string | null;
}

export class SchoolService {
  /**
   * Verify if the given user is an admin.
   */
  static async isAdmin(userId: string): Promise<boolean> {
    const adminClient = createAdminClient();
    const { data: roleData } = await adminClient
      .from('user_roles')
      .select('roles(code)')
      .eq('user_id', userId)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const userRole = joinedRole && typeof joinedRole === 'object' && 'code' in joinedRole 
      ? (joinedRole as { code: string }).code 
      : null;

    return userRole === 'admin';
  }

  /**
   * Fetch list of schools with server-side pagination, search, sorting, and filtering.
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
    sortOrder?: 'ASC' | 'DESC';
  }) {
    const supabase = createAdminClient();
    const page = params.page || 1;
    const limit = params.limit || 25;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('schools')
      .select('*', { count: 'exact' });

    // Apply filters
    if (params.status && params.status !== 'all') {
      query = query.eq('status', params.status);
    }
    if (params.district && params.district !== 'all') {
      query = query.eq('district', params.district);
    }
    if (params.block && params.block !== 'all') {
      query = query.eq('block', params.block);
    }
    if (params.management && params.management !== 'all') {
      query = query.eq('management', params.management);
    }
    if (params.category && params.category !== 'all') {
      query = query.eq('category', params.category);
    }
    if (params.pin_code) {
      query = query.eq('pin_code', params.pin_code.trim());
    }

    // Apply search (matches name or udise_code)
    if (params.search) {
      const cleanSearch = params.search.trim();
      query = query.or(`name.ilike.%${cleanSearch}%,udise_code.ilike.%${cleanSearch}%`);
    }

    // Sorting
    const allowedSortFields = ['name', 'district', 'block', 'udise_code', 'created_at', 'updated_at'];
    const sortBy = allowedSortFields.includes(params.sortBy || '') ? (params.sortBy || 'name') : 'name';
    const sortOrder = params.sortOrder === 'DESC' ? 'DESC' : 'ASC';
    query = query.order(sortBy, { ascending: sortOrder === 'ASC' });

    const { data, count, error } = await query.range(from, to);
    if (error) {
      console.error('[SchoolService.getSchoolsList] DB Error:', error);
      throw error;
    }

    return {
      list: data || [],
      totalRecords: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit)
    };
  }

  /**
   * Fetch a single school's details by ID.
   */
  static async getSchoolDetails(schoolId: string) {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from('schools')
      .select('*')
      .eq('id', schoolId)
      .single();

    if (error) {
      console.error('[SchoolService.getSchoolDetails] DB Error:', error);
      throw error;
    }
    return data;
  }

  /**
   * Create a new school record.
   */
  static async createSchool(userId: string, data: SchoolData) {
    const supabase = createAdminClient();

    // Check duplicate UDISE code if provided
    if (data.udise_code && data.udise_code.trim() !== '') {
      const { data: existing } = await supabase
        .from('schools')
        .select('id, name')
        .eq('udise_code', data.udise_code.trim())
        .maybeSingle();

      if (existing) {
        throw new Error(`A school named "${existing.name}" already exists with UDISE code "${data.udise_code}".`);
      }
    }

    const schoolInsert = {
      name: data.name.trim(),
      udise_code: data.udise_code ? data.udise_code.trim() : null,
      address: data.address || null,
      status: data.status || 'active',
      state: data.state || 'West Bengal',
      district: data.district ? data.district.trim() : null,
      block: data.block ? data.block.trim() : null,
      management: data.management ? data.management.trim() : null,
      category: data.category ? data.category.trim() : null,
      pin_code: data.pin_code ? data.pin_code.trim() : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { data: inserted, error } = await supabase
      .from('schools')
      .insert(schoolInsert)
      .select('id')
      .single();

    if (error) {
      console.error('[SchoolService.createSchool] DB Error:', error);
      throw error;
    }

    // Log mutation in audit log
    await supabase.from('audit_logs').insert({
      actor_user_id: userId,
      resource_type: 'school',
      resource_id: inserted.id,
      action: 'school_created',
      details: `Created new school: ${schoolInsert.name} (UDISE: ${schoolInsert.udise_code || 'N/A'})`
    });

    return inserted.id;
  }

  /**
   * Update an existing school record.
   */
  static async updateSchool(userId: string, schoolId: string, data: Partial<SchoolData>) {
    const supabase = createAdminClient();

    // Fetch the current record for logging and comparison
    const current = await this.getSchoolDetails(schoolId);
    if (!current) throw new Error('School not found.');

    // Check duplicate UDISE code if changing
    if (data.udise_code && data.udise_code.trim() !== '' && data.udise_code.trim() !== current.udise_code) {
      const { data: existing } = await supabase
        .from('schools')
        .select('id, name')
        .eq('udise_code', data.udise_code.trim())
        .maybeSingle();

      if (existing) {
        throw new Error(`Another school named "${existing.name}" already exists with UDISE code "${data.udise_code}".`);
      }
    }

    const schoolUpdate: any = {
      updated_at: new Date().toISOString()
    };

    if (data.name !== undefined) schoolUpdate.name = data.name.trim();
    if (data.udise_code !== undefined) schoolUpdate.udise_code = data.udise_code ? data.udise_code.trim() : null;
    if (data.address !== undefined) schoolUpdate.address = data.address;
    if (data.status !== undefined) schoolUpdate.status = data.status;
    if (data.state !== undefined) schoolUpdate.state = data.state;
    if (data.district !== undefined) schoolUpdate.district = data.district ? data.district.trim() : null;
    if (data.block !== undefined) schoolUpdate.block = data.block ? data.block.trim() : null;
    if (data.management !== undefined) schoolUpdate.management = data.management ? data.management.trim() : null;
    if (data.category !== undefined) schoolUpdate.category = data.category ? data.category.trim() : null;
    if (data.pin_code !== undefined) schoolUpdate.pin_code = data.pin_code ? data.pin_code.trim() : null;

    const { error } = await supabase
      .from('schools')
      .update(schoolUpdate)
      .eq('id', schoolId);

    if (error) {
      console.error('[SchoolService.updateSchool] DB Error:', error);
      throw error;
    }

    // Log mutation in audit log
    await supabase.from('audit_logs').insert({
      actor_user_id: userId,
      resource_type: 'school',
      resource_id: schoolId,
      action: 'school_updated',
      details: `Updated school fields on school: ${schoolUpdate.name || current.name}`
    });

    return true;
  }

  /**
   * Fetch distinct dropdown metadata values.
   */
  static async getDistinctMetadata() {
    const supabase = createAdminClient();
    
    // We fetch distinct values in parallel to populate filters
    const [districtsRes, categoriesRes, managementsRes] = await Promise.all([
      supabase.rpc('get_distinct_schools_column', { col_name: 'district' }),
      supabase.rpc('get_distinct_schools_column', { col_name: 'category' }),
      supabase.rpc('get_distinct_schools_column', { col_name: 'management' })
    ]);

    // Fallbacks if RPC functions don't exist
    let districts = districtsRes.data || [];
    let categories = categoriesRes.data || [];
    let managements = managementsRes.data || [];

    if (districtsRes.error || categoriesRes.error || managementsRes.error) {
      console.log('SQL RPC functions not found, falling back to basic queries...');
      
      const dQuery = await supabase.from('schools').select('district').neq('district', null);
      const cQuery = await supabase.from('schools').select('category').neq('category', null);
      const mQuery = await supabase.from('schools').select('management').neq('management', null);

      districts = Array.from(new Set((dQuery.data || []).map(r => r.district).filter(Boolean))).sort();
      categories = Array.from(new Set((cQuery.data || []).map(r => r.category).filter(Boolean))).sort();
      managements = Array.from(new Set((mQuery.data || []).map(r => r.management).filter(Boolean))).sort();
    }

    return {
      districts,
      categories,
      managements
    };
  }

  /**
   * Fetch distinct blocks for a district.
   */
  static async getDistinctBlocks(district: string) {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .rpc('get_distinct_blocks', { district_name: district });

    if (error) {
      console.warn('[SchoolService.getDistinctBlocks] RPC Failed, falling back to query...', error);
      const { data: qData, error: qError } = await supabase
        .from('schools')
        .select('block')
        .eq('district', district)
        .neq('block', null);

      if (qError) throw qError;
      return Array.from(new Set((qData || []).map(r => r.block).filter(Boolean))).sort();
    }

    return data || [];
  }
}
