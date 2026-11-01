"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  HelpCategory,
  HelpArticle,
  HelpFAQ,
  SupportTicket,
  TicketMessage,
  SupportKPIs,
  AdminTicketFilters,
  CreateTicketInput,
  CreateArticleInput,
  CreateFAQInput,
  TicketPriority,
  TicketStatus,
  HelpAudience,
} from "@/types/support";

/**
 * Helper to verify Admin authorization
 */
async function verifyAdminAccess() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Unauthorized: Authentication required.");
  }

  // Check user_roles table first
  const { data: userRole } = await supabase
    .from("user_roles")
    .select("roles!inner(code)")
    .eq("user_id", user.id)
    .maybeSingle();

  const joinedRole = (userRole as any)?.roles?.code;
  if (joinedRole === "admin") {
    return user;
  }

  // Check user metadata fallback
  if (user.user_metadata?.role === "admin") {
    return user;
  }

  throw new Error("Forbidden: Admin access required.");
}

/**
 * Helper to get current authenticated user or return null
 */
async function getAuthenticatedUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user || null;
}

/**
 * ----------------------------------------------------------------------------
 * PUBLIC HELP CENTER ACTIONS
 * ----------------------------------------------------------------------------
 */

export async function getPublicHelpData() {
  const supabase = await createClient();

  const [catRes, artRes, faqRes] = await Promise.all([
    supabase
      .from("help_categories")
      .select("*")
      .order("display_order", { ascending: true }),
    supabase
      .from("help_articles")
      .select("*, help_categories(name, slug)")
      .eq("status", "PUBLISHED")
      .order("views_count", { ascending: false })
      .limit(6),
    supabase
      .from("help_faqs")
      .select("*")
      .eq("status", "PUBLISHED")
      .order("display_order", { ascending: true }),
  ]);

  return {
    categories: (catRes.data as HelpCategory[]) || [],
    popularArticles: (artRes.data as HelpArticle[]) || [],
    faqs: (faqRes.data as HelpFAQ[]) || [],
  };
}

export async function searchHelpContent(query: string, role?: string) {
  if (!query || query.trim().length === 0) {
    return { articles: [], faqs: [] };
  }

  const supabase = await createClient();
  const cleanQuery = `%${query.trim().toLowerCase()}%`;

  const [artRes, faqRes] = await Promise.all([
    supabase
      .from("help_articles")
      .select("*, help_categories(name, slug)")
      .eq("status", "PUBLISHED")
      .or(`title.ilike.${cleanQuery},summary.ilike.${cleanQuery},content.ilike.${cleanQuery}`)
      .limit(10),
    supabase
      .from("help_faqs")
      .select("*")
      .eq("status", "PUBLISHED")
      .or(`question.ilike.${cleanQuery},answer.ilike.${cleanQuery}`)
      .limit(10),
  ]);

  const targetAudience = role ? role.toUpperCase() : "PUBLIC";

  const articles = ((artRes.data as HelpArticle[]) || []).filter((a) =>
    a.audience?.includes("PUBLIC") || a.audience?.includes(targetAudience as HelpAudience)
  );

  const faqs = ((faqRes.data as HelpFAQ[]) || []).filter((f) =>
    f.audience?.includes("PUBLIC") || f.audience?.includes(targetAudience as HelpAudience)
  );

  return { articles, faqs };
}

export async function getHelpArticleBySlug(slug: string) {
  const supabase = await createClient();

  const { data: article, error } = await supabase
    .from("help_articles")
    .select("*, help_categories(id, name, slug)")
    .eq("slug", slug)
    .single();

  if (error || !article) {
    return null;
  }

  // Increment view count asynchronously
  try {
    const adminSupabase = createAdminClient();
    await adminSupabase
      .from("help_articles")
      .update({ views_count: (article.views_count || 0) + 1 })
      .eq("id", article.id);
  } catch {
    // Ignore increment failure
  }

  return article as HelpArticle;
}

/**
 * ----------------------------------------------------------------------------
 * ROLE-AWARE AUTHENTICATED USER HELP ACTIONS
 * ----------------------------------------------------------------------------
 */

export async function getUserHelpData(role: string) {
  const user = await getAuthenticatedUser();
  const supabase = await createClient();
  const targetAudience = role.toUpperCase();

  const [catRes, artRes, faqRes] = await Promise.all([
    supabase
      .from("help_categories")
      .select("*")
      .order("display_order", { ascending: true }),
    supabase
      .from("help_articles")
      .select("*, help_categories(name, slug)")
      .eq("status", "PUBLISHED")
      .order("views_count", { ascending: false }),
    supabase
      .from("help_faqs")
      .select("*")
      .eq("status", "PUBLISHED")
      .order("display_order", { ascending: true }),
  ]);

  const categories = ((catRes.data as HelpCategory[]) || []).filter(
    (c) => c.audience?.includes("PUBLIC") || c.audience?.includes(targetAudience as HelpAudience)
  );

  const articles = ((artRes.data as HelpArticle[]) || []).filter(
    (a) => a.audience?.includes("PUBLIC") || a.audience?.includes(targetAudience as HelpAudience)
  );

  const faqs = ((faqRes.data as HelpFAQ[]) || []).filter(
    (f) => f.audience?.includes("PUBLIC") || f.audience?.includes(targetAudience as HelpAudience)
  );

  return { categories, articles, faqs, isAuthenticated: !!user };
}

export async function getUserTickets() {
  const user = await getAuthenticatedUser();
  if (!user) return [];

  const supabase = await createClient();
  const { data: tickets, error } = await supabase
    .from("support_tickets")
    .select(`
      *,
      ticket_messages(id, created_at)
    `)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error || !tickets) return [];

  return tickets.map((t: any) => ({
    ...t,
    messages_count: t.ticket_messages ? t.ticket_messages.length : 0,
  })) as SupportTicket[];
}

export async function getTicketDetails(ticketId: string) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("Unauthorized");

  const supabase = await createClient();

  // Fetch ticket
  const { data: ticket, error: ticketErr } = await supabase
    .from("support_tickets")
    .select(`
      *,
      user:users!support_tickets_user_id_fkey(
        id, email,
        profile:user_profiles(first_name, last_name, display_name, avatar_url)
      ),
      assigned_agent:users!support_tickets_assigned_to_fkey(
        id, email,
        profile:user_profiles(display_name)
      )
    `)
    .eq("id", ticketId)
    .single();

  if (ticketErr || !ticket) {
    throw new Error("Support ticket not found.");
  }

  // Check permission (User owns ticket OR is Admin)
  const isOwner = ticket.user_id === user.id;
  let isAdmin = false;

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("roles(code)")
    .eq("user_id", user.id)
    .maybeSingle();

  const userRoleCode = (roleRow as any)?.roles?.code || user.user_metadata?.role;
  if (userRoleCode === "admin") {
    isAdmin = true;
  }

  if (!isOwner && !isAdmin) {
    throw new Error("Forbidden: You do not have permission to view this ticket.");
  }

  // Fetch messages - STRICT SECURITY: If not admin, exclude is_internal = true!
  let msgQuery = supabase
    .from("ticket_messages")
    .select(`
      *,
      sender:users!ticket_messages_sender_id_fkey(
        id, email,
        profile:user_profiles(first_name, last_name, display_name, avatar_url)
      )
    `)
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true });

  if (!isAdmin) {
    msgQuery = msgQuery.eq("is_internal", false);
  }

  const { data: messages } = await msgQuery;

  return {
    ticket: ticket as SupportTicket,
    messages: (messages as TicketMessage[]) || [],
    isAdmin,
  };
}

export async function createSupportTicket(input: CreateTicketInput) {
  const user = await getAuthenticatedUser();
  if (!user) {
    throw new Error("Please sign in or create an account to submit a support request.");
  }

  const supabase = await createClient();

  // Resolve user role
  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("roles(code)")
    .eq("user_id", user.id)
    .maybeSingle();

  const userRole = (roleRow as any)?.roles?.code || user.user_metadata?.role || "student";

  // Create ticket in database
  const { data: ticket, error: ticketErr } = await supabase
    .from("support_tickets")
    .insert({
      user_id: user.id,
      role: userRole,
      category_id: input.category_id || null,
      category_name: input.category_name || "General Support",
      subject: input.subject.trim(),
      description: input.description.trim(),
      priority: input.priority || "NORMAL",
      status: "OPEN",
    })
    .select()
    .single();

  if (ticketErr || !ticket) {
    throw new Error(ticketErr?.message || "Failed to create support ticket.");
  }

  // Insert initial message into conversation thread
  await supabase.from("ticket_messages").insert({
    ticket_id: ticket.id,
    sender_id: user.id,
    is_internal: false,
    message: input.description.trim(),
    attachments: input.attachments || [],
  });

  // Notify Admins in notifications table
  try {
    const adminSupabase = createAdminClient();
    await adminSupabase.from("notifications").insert({
      user_id: null, // Broadcast to admin support
      type: "TICKET_CREATED",
      title: `New Support Ticket ${ticket.ticket_number}`,
      message: `[${ticket.priority}] ${input.subject}`,
      data: { ticket_id: ticket.id, ticket_number: ticket.ticket_number },
      priority: input.priority === "URGENT" ? "high" : "normal",
    });
  } catch {
    // Non-blocking notification fallback
  }

  return ticket as SupportTicket;
}

export async function addTicketMessage({
  ticketId,
  message,
  attachments = [],
}: {
  ticketId: string;
  message: string;
  attachments?: any[];
}) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("Unauthorized");

  const supabase = await createClient();

  // Verify ticket ownership/access
  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id, user_id, ticket_number, status")
    .eq("id", ticketId)
    .single();

  if (!ticket) throw new Error("Ticket not found.");

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("roles(code)")
    .eq("user_id", user.id)
    .maybeSingle();

  const userRole = (roleRow as any)?.roles?.code || user.user_metadata?.role;
  const isAdmin = userRole === "admin";
  const isOwner = ticket.user_id === user.id;

  if (!isOwner && !isAdmin) {
    throw new Error("Forbidden: You cannot post to this ticket.");
  }

  // Insert message
  const { data: newMsg, error: msgErr } = await supabase
    .from("ticket_messages")
    .insert({
      ticket_id: ticketId,
      sender_id: user.id,
      is_internal: false,
      message: message.trim(),
      attachments: attachments || [],
    })
    .select()
    .single();

  if (msgErr) throw new Error(msgErr.message);

  // Update ticket status
  const nextStatus = isAdmin ? "WAITING_FOR_USER" : "IN_PROGRESS";
  await supabase
    .from("support_tickets")
    .update({
      status: ticket.status === "CLOSED" ? "OPEN" : nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId);

  // Send Notification
  try {
    const adminSupabase = createAdminClient();
    if (isAdmin) {
      // Notify Ticket Owner
      await adminSupabase.from("notifications").insert({
        user_id: ticket.user_id,
        type: "TICKET_REPLY",
        title: `Reply on Ticket ${ticket.ticket_number}`,
        message: message.slice(0, 100),
        data: { ticket_id: ticket.id, ticket_number: ticket.ticket_number },
      });
    } else {
      // Notify Admin
      await adminSupabase.from("notifications").insert({
        user_id: null,
        type: "USER_REPLY",
        title: `User Reply on Ticket ${ticket.ticket_number}`,
        message: message.slice(0, 100),
        data: { ticket_id: ticket.id, ticket_number: ticket.ticket_number },
      });
    }
  } catch {
    // Non-blocking
  }

  return newMsg as TicketMessage;
}

export async function closeUserTicket(ticketId: string) {
  const user = await getAuthenticatedUser();
  if (!user) throw new Error("Unauthorized");

  const supabase = await createClient();

  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("user_id")
    .eq("id", ticketId)
    .single();

  if (!ticket || ticket.user_id !== user.id) {
    throw new Error("Forbidden or ticket not found.");
  }

  const { error } = await supabase
    .from("support_tickets")
    .update({
      status: "CLOSED",
      closed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId);

  if (error) throw new Error(error.message);
  return true;
}

/**
 * ----------------------------------------------------------------------------
 * ADMIN SUPPORT CENTER MANAGEMENT ACTIONS
 * ----------------------------------------------------------------------------
 */

export async function getAdminSupportDashboardKPIs(): Promise<SupportKPIs> {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { data: tickets } = await supabase
    .from("support_tickets")
    .select("status");

  const kpis: SupportKPIs = {
    open: 0,
    inProgress: 0,
    waitingForUser: 0,
    escalated: 0,
    resolved: 0,
    closed: 0,
    total: 0,
  };

  if (tickets) {
    kpis.total = tickets.length;
    tickets.forEach((t) => {
      switch (t.status) {
        case "OPEN":
          kpis.open++;
          break;
        case "IN_PROGRESS":
          kpis.inProgress++;
          break;
        case "WAITING_FOR_USER":
          kpis.waitingForUser++;
          break;
        case "ESCALATED":
          kpis.escalated++;
          break;
        case "RESOLVED":
          kpis.resolved++;
          break;
        case "CLOSED":
          kpis.closed++;
          break;
      }
    });
  }

  return kpis;
}

export async function getAdminTickets(filters: AdminTicketFilters = {}) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const page = filters.page || 1;
  const limit = filters.limit || 15;
  const offset = (page - 1) * limit;

  let query = supabase.from("support_tickets").select(
    `
      *,
      user:users!support_tickets_user_id_fkey(
        id, email,
        profile:user_profiles(first_name, last_name, display_name, avatar_url)
      ),
      assigned_agent:users!support_tickets_assigned_to_fkey(
        id, email,
        profile:user_profiles(display_name)
      )
    `,
    { count: "exact" }
  );

  // Tab Filtering
  if (filters.tab) {
    switch (filters.tab) {
      case "students":
        query = query.eq("role", "student");
        break;
      case "aspirants":
        query = query.eq("role", "aspirant");
        break;
      case "experts":
        query = query.eq("role", "expert");
        break;
      case "open":
        query = query.eq("status", "OPEN");
        break;
      case "in_progress":
        query = query.eq("status", "IN_PROGRESS");
        break;
      case "waiting_for_user":
        query = query.eq("status", "WAITING_FOR_USER");
        break;
      case "escalated":
        query = query.eq("status", "ESCALATED");
        break;
      case "resolved":
        query = query.eq("status", "RESOLVED");
        break;
      case "closed":
        query = query.eq("status", "CLOSED");
        break;
    }
  }

  // Field Filters
  if (filters.role) query = query.eq("role", filters.role);
  if (filters.category_id) query = query.eq("category_id", filters.category_id);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.assigned_to) query = query.eq("assigned_to", filters.assigned_to);

  // Search by Ticket ID, Subject, Category Name
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    query = query.or(`ticket_number.ilike.${q},subject.ilike.${q},category_name.ilike.${q}`);
  }

  query = query.order("updated_at", { ascending: false }).range(offset, offset + limit - 1);

  const { data: tickets, count, error } = await query;
  if (error) throw new Error(error.message);

  return {
    tickets: (tickets as SupportTicket[]) || [],
    total: count || 0,
    page,
    limit,
    totalPages: Math.ceil((count || 0) / limit),
  };
}

export async function replyAdminTicket({
  ticketId,
  message,
  isInternal = false,
  attachments = [],
  newStatus,
}: {
  ticketId: string;
  message: string;
  isInternal?: boolean;
  attachments?: any[];
  newStatus?: TicketStatus;
}) {
  const admin = await verifyAdminAccess();
  const supabase = createAdminClient();

  // Verify ticket
  const { data: ticket } = await supabase
    .from("support_tickets")
    .select("id, user_id, ticket_number, status")
    .eq("id", ticketId)
    .single();

  if (!ticket) throw new Error("Ticket not found.");

  // Insert message (is_internal = true for internal note)
  const { data: newMsg, error: msgErr } = await supabase
    .from("ticket_messages")
    .insert({
      ticket_id: ticketId,
      sender_id: admin.id,
      is_internal: isInternal,
      message: message.trim(),
      attachments: attachments || [],
    })
    .select()
    .single();

  if (msgErr) throw new Error(msgErr.message);

  // Update ticket status
  const updatedStatus = newStatus || (isInternal ? ticket.status : "WAITING_FOR_USER");
  const updatePayload: any = {
    status: updatedStatus,
    updated_at: new Date().toISOString(),
  };

  if (updatedStatus === "RESOLVED") {
    updatePayload.resolved_at = new Date().toISOString();
  } else if (updatedStatus === "CLOSED") {
    updatePayload.closed_at = new Date().toISOString();
  }

  await supabase.from("support_tickets").update(updatePayload).eq("id", ticketId);

  // If public reply, notify ticket owner
  if (!isInternal) {
    try {
      await supabase.from("notifications").insert({
        user_id: ticket.user_id,
        type: "SUPPORT_REPLY",
        title: `Support Agent Replied to ${ticket.ticket_number}`,
        message: message.slice(0, 120),
        data: { ticket_id: ticket.id, ticket_number: ticket.ticket_number },
      });
    } catch {
      // Non-blocking
    }
  }

  return newMsg as TicketMessage;
}

export async function updateTicketStatus({
  ticketId,
  status,
}: {
  ticketId: string;
  status: TicketStatus;
}) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const updatePayload: any = {
    status,
    updated_at: new Date().toISOString(),
  };

  if (status === "RESOLVED") updatePayload.resolved_at = new Date().toISOString();
  if (status === "CLOSED") updatePayload.closed_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("support_tickets")
    .update(updatePayload)
    .eq("id", ticketId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Send status update notification
  try {
    await supabase.from("notifications").insert({
      user_id: data.user_id,
      type: "TICKET_STATUS_CHANGED",
      title: `Ticket ${data.ticket_number} status updated`,
      message: `Your ticket status is now: ${status.replace("_", " ")}`,
      data: { ticket_id: data.id, ticket_number: data.ticket_number, status },
    });
  } catch {
    // Non-blocking
  }

  return data as SupportTicket;
}

export async function updateTicketPriority({
  ticketId,
  priority,
}: {
  ticketId: string;
  priority: TicketPriority;
}) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("support_tickets")
    .update({ priority, updated_at: new Date().toISOString() })
    .eq("id", ticketId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as SupportTicket;
}

export async function assignTicket({
  ticketId,
  assignedTo,
}: {
  ticketId: string;
  assignedTo: string | null;
}) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("support_tickets")
    .update({ assigned_to: assignedTo, updated_at: new Date().toISOString() })
    .eq("id", ticketId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as SupportTicket;
}

/**
 * ----------------------------------------------------------------------------
 * KNOWLEDGE BASE CMS ACTIONS (ADMIN)
 * ----------------------------------------------------------------------------
 */

export async function getAdminArticles(search?: string) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  let query = supabase
    .from("help_articles")
    .select("*, help_categories(name, slug)")
    .order("created_at", { ascending: false });

  if (search && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    query = query.or(`title.ilike.${q},summary.ilike.${q}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data as HelpArticle[]) || [];
}

export async function createArticle(input: CreateArticleInput) {
  const admin = await verifyAdminAccess();
  const supabase = createAdminClient();

  const slug =
    input.slug ||
    input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

  const { data, error } = await supabase
    .from("help_articles")
    .insert({
      title: input.title.trim(),
      slug,
      category_id: input.category_id || null,
      summary: input.summary?.trim() || null,
      content: input.content.trim(),
      audience: input.audience || ["PUBLIC", "STUDENT", "ASPIRANT", "EXPERT"],
      status: input.status || "PUBLISHED",
      author_id: admin.id,
      published_at: input.status === "PUBLISHED" ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as HelpArticle;
}

export async function updateArticle(id: string, input: Partial<CreateArticleInput>) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const updatePayload: any = {
    ...input,
    updated_at: new Date().toISOString(),
  };

  if (input.status === "PUBLISHED") {
    updatePayload.published_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("help_articles")
    .update(updatePayload)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as HelpArticle;
}

export async function deleteArticle(id: string) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { error } = await supabase.from("help_articles").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return true;
}

/**
 * ----------------------------------------------------------------------------
 * FAQ CMS ACTIONS (ADMIN)
 * ----------------------------------------------------------------------------
 */

export async function getAdminFAQs(search?: string) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  let query = supabase
    .from("help_faqs")
    .select("*, help_categories(name, slug)")
    .order("display_order", { ascending: true });

  if (search && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    query = query.or(`question.ilike.${q},answer.ilike.${q}`);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data as HelpFAQ[]) || [];
}

export async function createFAQ(input: CreateFAQInput) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("help_faqs")
    .insert({
      question: input.question.trim(),
      answer: input.answer.trim(),
      category_id: input.category_id || null,
      audience: input.audience || ["PUBLIC", "STUDENT", "ASPIRANT", "EXPERT"],
      status: input.status || "PUBLISHED",
      display_order: input.display_order || 0,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as HelpFAQ;
}

export async function updateFAQ(id: string, input: Partial<CreateFAQInput>) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("help_faqs")
    .update({
      ...input,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data as HelpFAQ;
}

export async function deleteFAQ(id: string) {
  await verifyAdminAccess();
  const supabase = createAdminClient();

  const { error } = await supabase.from("help_faqs").delete().eq("id", id);
  if (error) throw new Error(error.message);
  return true;
}
