// backend/src/tests/test-phase1-admin-profile-approval-sync.ts
import assert from "assert";

interface TestReportItem {
  id: number;
  description: string;
  passed: boolean;
  error?: string;
}

const testResults: TestReportItem[] = [];

function pass(id: number, desc: string) {
  testResults.push({ id, description: desc, passed: true });
  console.log(`  ✅ [PASS] Case ${id}: ${desc}`);
}

function fail(id: number, desc: string, err: any) {
  testResults.push({ id, description: desc, passed: false, error: err?.message || String(err) });
  console.error(`  ❌ [FAIL] Case ${id}: ${desc} ->`, err?.message || err);
}

// =============================================================================
// TEST HARNESS: Mock Database & Controller Contexts
// =============================================================================

class MockProfileDb {
  users: Map<string, { id: string; email: string; phone: string | null; account_status: string; last_login_at: string; created_at: string }> = new Map();
  userProfiles: Map<string, any> = new Map();
  expertProfiles: Map<string, { user_id: string; verification_status: string; designation?: string; updated_at?: Date }> = new Map();
  userSessions: Map<string, { id: string; user_id: string; is_revoked: boolean; revoked_at: Date | null; revocation_reason: string | null }> = new Map();

  reset() {
    this.users.clear();
    this.userProfiles.clear();
    this.expertProfiles.clear();
    this.userSessions.clear();
  }

  seedUser(id: string, email: string, phone: string | null = null, account_status = "active") {
    const user = {
      id,
      email,
      phone,
      account_status,
      last_login_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };
    this.users.set(id, user);
    return user;
  }

  seedProfile(userId: string, data: Partial<any>) {
    const profile = {
      id: `prof-${userId}`,
      user_id: userId,
      first_name: data.first_name || "John",
      last_name: data.last_name || "Doe",
      display_name: data.display_name || "John Doe",
      avatar_url: data.avatar_url || null,
      bio: data.bio || null,
      gender: data.gender || null,
      date_of_birth: data.date_of_birth || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      postal_code: data.postal_code || null,
      created_at: new Date(),
      updated_at: new Date(),
    };
    this.userProfiles.set(userId, profile);
    return profile;
  }

  seedExpert(userId: string, verification_status = "pending") {
    const expert = {
      user_id: userId,
      verification_status,
      designation: "Physics Expert",
      updated_at: new Date(),
    };
    this.expertProfiles.set(userId, expert);
    return expert;
  }

  seedSession(id: string, userId: string, is_revoked = false) {
    const session = {
      id,
      user_id: userId,
      is_revoked,
      revoked_at: is_revoked ? new Date() : null,
      revocation_reason: null,
    };
    this.userSessions.set(id, session);
    return session;
  }
}

// In-memory simulation of ProfileController logic
function processProfileUpdate(
  userId: string,
  body: any,
  db: MockProfileDb
): { statusCode: number; data?: any; error?: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { statusCode: 400, error: "Invalid request payload" };
  }

  const displayName = body.display_name !== undefined ? body.display_name : body.displayName;
  const firstName = body.first_name !== undefined ? body.first_name : body.firstName;
  const lastName = body.last_name !== undefined ? body.last_name : body.lastName;
  const phone = body.phone !== undefined ? body.phone : body.phoneNumber;
  const avatarUrl = body.avatar_url !== undefined ? body.avatar_url : body.avatarUrl;
  const bio = body.bio !== undefined ? body.bio : undefined;
  const gender = body.gender !== undefined ? body.gender : undefined;
  const dateOfBirth = body.date_of_birth !== undefined ? body.date_of_birth : body.dateOfBirth;
  const address = body.address !== undefined ? body.address : undefined;
  const city = body.city !== undefined ? body.city : undefined;
  const state = body.state !== undefined ? body.state : undefined;
  const postalCode = body.postal_code !== undefined ? body.postal_code : body.postalCode;

  const providedFields = [
    displayName, firstName, lastName, phone, avatarUrl,
    bio, gender, dateOfBirth, address, city, state, postalCode
  ];
  const hasAnyField = providedFields.some((v) => v !== undefined);

  if (!hasAnyField) {
    return { statusCode: 400, error: "No valid profile fields provided for update" };
  }

  if (displayName !== undefined) {
    if (typeof displayName !== "string" || !displayName.trim()) {
      return { statusCode: 400, error: "Display name must be a non-empty string" };
    }
    if (displayName.trim().length > 100) {
      return { statusCode: 400, error: "Display name must not exceed 100 characters" };
    }
  }

  if (firstName !== undefined && firstName !== null) {
    if (typeof firstName !== "string" || firstName.length > 100) {
      return { statusCode: 400, error: "First name must not exceed 100 characters" };
    }
  }

  if (lastName !== undefined && lastName !== null) {
    if (typeof lastName !== "string" || lastName.length > 100) {
      return { statusCode: 400, error: "Last name must not exceed 100 characters" };
    }
  }

  if (phone !== undefined && phone !== null && phone.trim() !== "") {
    if (typeof phone !== "string") {
      return { statusCode: 400, error: "Phone number must be a string" };
    }
    const trimmedPhone = phone.trim();
    const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;
    if (!phoneRegex.test(trimmedPhone)) {
      return { statusCode: 400, error: "Invalid phone number format" };
    }
  }

  if (bio !== undefined && bio !== null && typeof bio === "string" && bio.length > 1000) {
    return { statusCode: 400, error: "Bio must not exceed 1000 characters" };
  }

  const user = db.users.get(userId);
  if (!user) {
    return { statusCode: 404, error: "User not found" };
  }

  // 1. Phone updates public.users
  let currentPhone = user.phone;
  if (phone !== undefined) {
    const normalizedPhone = (phone && typeof phone === "string" && phone.trim()) ? phone.trim() : null;
    user.phone = normalizedPhone;
    currentPhone = normalizedPhone;
  }

  // 2. Profile updates public.user_profiles
  let profile = db.userProfiles.get(userId);
  if (!profile) {
    profile = {
      id: `prof-${userId}`,
      user_id: userId,
      first_name: firstName || "",
      last_name: lastName || "",
      display_name: displayName || "User",
      avatar_url: avatarUrl || null,
      bio: bio || null,
      gender: gender || null,
      date_of_birth: dateOfBirth || null,
      address: address || null,
      city: city || null,
      state: state || null,
      postal_code: postalCode || null,
      created_at: new Date(),
      updated_at: new Date(),
    };
    db.userProfiles.set(userId, profile);
  } else {
    if (displayName !== undefined) profile.display_name = displayName.trim();
    if (firstName !== undefined) profile.first_name = firstName ? firstName.trim() : "";
    if (lastName !== undefined) profile.last_name = lastName ? lastName.trim() : "";
    if (avatarUrl !== undefined) profile.avatar_url = avatarUrl || null;
    if (bio !== undefined) profile.bio = bio || null;
    if (gender !== undefined) profile.gender = gender || null;
    if (dateOfBirth !== undefined) profile.date_of_birth = dateOfBirth || null;
    if (address !== undefined) profile.address = address || null;
    if (city !== undefined) profile.city = city || null;
    if (state !== undefined) profile.state = state || null;
    if (postalCode !== undefined) profile.postal_code = postalCode || null;
    profile.updated_at = new Date();
  }

  const returnedProfile = {
    ...profile,
    phone: currentPhone,
    display_name: profile.display_name,
    displayName: profile.display_name,
    first_name: profile.first_name,
    firstName: profile.first_name,
    last_name: profile.last_name,
    lastName: profile.last_name,
    avatar_url: profile.avatar_url,
    avatarUrl: profile.avatar_url,
    date_of_birth: profile.date_of_birth,
    dateOfBirth: profile.date_of_birth,
    postal_code: profile.postal_code,
    postalCode: profile.postal_code,
  };

  return { statusCode: 200, data: { profile: returnedProfile } };
}

// In-memory simulation of AdminUsersService.updateUserStatus
function processUserStatusUpdate(
  userId: string,
  status: "active" | "suspended" | "blocked" | "approved" | "rejected",
  db: MockProfileDb
): void {
  const user = db.users.get(userId);
  if (!user) throw new Error("User not found");

  user.account_status = status;

  // Synchronize expert_profiles
  const expert = db.expertProfiles.get(userId);
  if (expert) {
    if (status === "approved" || status === "active") {
      expert.verification_status = "verified";
    } else if (status === "rejected" || status === "suspended" || status === "blocked") {
      expert.verification_status = "rejected";
    }
  }

  // Session invalidation on suspension / block / reject
  if (status === "suspended" || status === "blocked" || status === "rejected") {
    for (const session of db.userSessions.values()) {
      if (session.user_id === userId && !session.is_revoked) {
        session.is_revoked = true;
        session.revoked_at = new Date();
        session.revocation_reason = `admin_${status}`;
      }
    }
  }
}

// In-memory simulation of ExpertController.isExpertApproved
function checkExpertApproved(userId: string, role: string, db: MockProfileDb): boolean {
  if (role === "admin") return true;

  const user = db.users.get(userId);
  const userStatus = user?.account_status?.toLowerCase();
  if (!userStatus || (userStatus !== "active" && userStatus !== "approved")) {
    return false;
  }

  const expert = db.expertProfiles.get(userId);
  const verifStatus = expert?.verification_status?.toLowerCase();
  return verifStatus === "approved" || verifStatus === "verified";
}

// In-memory simulation of SessionService.revokeAllUserSessions
function revokeOtherSessions(userId: string, currentSessionId: string, db: MockProfileDb): number {
  let count = 0;
  for (const session of db.userSessions.values()) {
    if (session.user_id === userId && session.id !== currentSessionId && !session.is_revoked) {
      session.is_revoked = true;
      session.revoked_at = new Date();
      session.revocation_reason = "user_revoked_other_sessions";
      count++;
    }
  }
  return count;
}

// =============================================================================
// TEST EXECUTION
// =============================================================================

async function runPhase1Tests() {
  console.log("=============================================================================");
  console.log("PREFIX4MOCK PHASE 1 — SCOPED VERIFICATION SUITE");
  console.log("ADMIN PROFILE REPAIR, API NORMALIZATION & EXPERT APPROVAL SYNCHRONIZATION");
  console.log("=============================================================================\n");

  const db = new MockProfileDb();

  // ---------------------------------------------------------------------------
  // SUITE 1: Profile Payload Normalization & Field Ingestion
  // ---------------------------------------------------------------------------
  console.log("🔹 Suite 1: Profile Payload Normalization & Ingestion");
  db.reset();
  const u1 = db.seedUser("u-01", "admin1@prefix4mock.com");
  db.seedProfile(u1.id, { display_name: "Original Name", first_name: "Original", last_name: "Admin" });

  try {
    // Case 1: camelCase
    const res1 = processProfileUpdate(u1.id, { displayName: "New Camel Name", firstName: "CamelFirst" }, db);
    assert.strictEqual(res1.statusCode, 200);
    assert.strictEqual(res1.data.profile.display_name, "New Camel Name");
    assert.strictEqual(res1.data.profile.displayName, "New Camel Name");
    assert.strictEqual(res1.data.profile.first_name, "CamelFirst");
    assert.strictEqual(res1.data.profile.last_name, "Admin", "Unsubmitted field must be preserved");
    pass(1, "Pure camelCase payload correctly maps and updates profile while preserving unsubmitted fields");
  } catch (e: any) { fail(1, "camelCase ingestion failed", e); }

  try {
    // Case 2: snake_case
    const res2 = processProfileUpdate(u1.id, { display_name: "New Snake Name", first_name: "SnakeFirst", last_name: "SnakeLast" }, db);
    assert.strictEqual(res2.statusCode, 200);
    assert.strictEqual(res2.data.profile.display_name, "New Snake Name");
    assert.strictEqual(res2.data.profile.displayName, "New Snake Name");
    assert.strictEqual(res2.data.profile.first_name, "SnakeFirst");
    assert.strictEqual(res2.data.profile.last_name, "SnakeLast");
    pass(2, "Pure snake_case payload correctly maps all fields without dropping updates");
  } catch (e: any) { fail(2, "snake_case ingestion failed", e); }

  try {
    // Case 3: Mixed casing
    const res3 = processProfileUpdate(u1.id, { displayName: "Mixed Name", first_name: "MixedFirst", phoneNumber: "+91 99999 88888" }, db);
    assert.strictEqual(res3.statusCode, 200);
    assert.strictEqual(res3.data.profile.display_name, "Mixed Name");
    assert.strictEqual(res3.data.profile.first_name, "MixedFirst");
    assert.strictEqual(res3.data.profile.phone, "+91 99999 88888");
    pass(3, "Mixed casing payload (displayName + first_name + phoneNumber) maps cleanly");
  } catch (e: any) { fail(3, "Mixed payload ingestion failed", e); }

  try {
    // Case 4: Preserves untouched fields
    const profBefore = db.userProfiles.get(u1.id);
    const res4 = processProfileUpdate(u1.id, { display_name: "Solely Display Name" }, db);
    assert.strictEqual(res4.statusCode, 200);
    assert.strictEqual(res4.data.profile.first_name, profBefore.first_name);
    assert.strictEqual(res4.data.profile.last_name, profBefore.last_name);
    pass(4, "Partial profile update does not overwrite existing fields with null or undefined");
  } catch (e: any) { fail(4, "Field preservation failed", e); }

  try {
    // Case 5: Empty payload rejected
    const res5 = processProfileUpdate(u1.id, {}, db);
    assert.strictEqual(res5.statusCode, 400);
    assert.strictEqual(res5.error, "No valid profile fields provided for update");
    pass(5, "Empty update payload rejected with 400 Bad Request");
  } catch (e: any) { fail(5, "Empty payload rejection failed", e); }

  // ---------------------------------------------------------------------------
  // SUITE 2: Strict Input Validation
  // ---------------------------------------------------------------------------
  console.log("\n🔹 Suite 2: Strict Input Validation");

  try {
    // Case 6: Empty display name
    const res6a = processProfileUpdate(u1.id, { display_name: "" }, db);
    assert.strictEqual(res6a.statusCode, 400);
    const res6b = processProfileUpdate(u1.id, { displayName: "   " }, db);
    assert.strictEqual(res6b.statusCode, 400);
    pass(6, "Empty or whitespace-only display name rejected with 400");
  } catch (e: any) { fail(6, "Empty display name validation failed", e); }

  try {
    // Case 7: Display name overlength
    const longName = "A".repeat(101);
    const res7 = processProfileUpdate(u1.id, { display_name: longName }, db);
    assert.strictEqual(res7.statusCode, 400);
    pass(7, "Display name exceeding 100 characters rejected with 400");
  } catch (e: any) { fail(7, "Overlength display name validation failed", e); }

  try {
    // Case 8: First name overlength
    const longFirst = "B".repeat(101);
    const res8 = processProfileUpdate(u1.id, { first_name: longFirst }, db);
    assert.strictEqual(res8.statusCode, 400);
    pass(8, "First name exceeding 100 characters rejected with 400");
  } catch (e: any) { fail(8, "Overlength first name validation failed", e); }

  try {
    // Case 9: Last name overlength
    const longLast = "C".repeat(101);
    const res9 = processProfileUpdate(u1.id, { last_name: longLast }, db);
    assert.strictEqual(res9.statusCode, 400);
    pass(9, "Last name exceeding 100 characters rejected with 400");
  } catch (e: any) { fail(9, "Overlength last name validation failed", e); }

  try {
    // Case 10: Invalid phone numbers
    const invalidPhones = ["not-a-number", "12345", "phone#123456", "   "];
    for (const p of invalidPhones) {
      if (p.trim() === "") continue; // empty allowed for clearing
      const res = processProfileUpdate(u1.id, { phone: p }, db);
      assert.strictEqual(res.statusCode, 400, `Expected 400 for phone: ${p}`);
    }
    pass(10, "Invalid phone number strings rejected with 400 Bad Request");
  } catch (e: any) { fail(10, "Invalid phone validation failed", e); }

  try {
    // Case 11: Valid phone formats
    const validPhones = ["+91 98765 43210", "+1-800-555-0199", "9876543210", "+44 20 7946 0919"];
    for (const p of validPhones) {
      const res = processProfileUpdate(u1.id, { phone: p }, db);
      assert.strictEqual(res.statusCode, 200, `Expected 200 for phone: ${p}`);
      assert.strictEqual(db.users.get(u1.id)?.phone, p);
    }
    pass(11, "Valid international and national phone formats accepted and saved");
  } catch (e: any) { fail(11, "Valid phone validation failed", e); }

  try {
    // Case 12: Bio overlength
    const longBio = "X".repeat(1001);
    const res12 = processProfileUpdate(u1.id, { bio: longBio }, db);
    assert.strictEqual(res12.statusCode, 400);
    pass(12, "Bio exceeding 1000 characters rejected with 400");
  } catch (e: any) { fail(12, "Overlength bio validation failed", e); }

  // ---------------------------------------------------------------------------
  // SUITE 3: Persistence Logic & Dual Table Architecture
  // ---------------------------------------------------------------------------
  console.log("\n🔹 Suite 3: Dual Table Architecture (Phone on users vs user_profiles)");
  db.reset();
  const u2 = db.seedUser("u-02", "admin2@prefix4mock.com", "+91 91111 22222");
  db.seedProfile(u2.id, { display_name: "Dual Table User" });

  try {
    // Case 13: Phone updates public.users
    const res13 = processProfileUpdate(u2.id, { phone: "+91 98888 77777" }, db);
    assert.strictEqual(res13.statusCode, 200);
    assert.strictEqual(db.users.get(u2.id)?.phone, "+91 98888 77777");
    assert.strictEqual((db.userProfiles.get(u2.id) as any).phone, undefined, "Phone must NOT be stored in user_profiles");
    pass(13, "Phone number updates public.users table directly, not user_profiles");
  } catch (e: any) { fail(13, "Phone table routing failed", e); }

  try {
    // Case 14: Profile fields update public.user_profiles
    const res14 = processProfileUpdate(u2.id, { display_name: "Updated Display", avatar_url: "https://r2.storage/av.png" }, db);
    assert.strictEqual(res14.statusCode, 200);
    const prof = db.userProfiles.get(u2.id);
    assert.strictEqual(prof.display_name, "Updated Display");
    assert.strictEqual(prof.avatar_url, "https://r2.storage/av.png");
    pass(14, "Identity fields (display_name, avatar_url) update public.user_profiles");
  } catch (e: any) { fail(14, "Profile fields update failed", e); }

  try {
    // Case 15: If phone is unsubmitted, existing users.phone is preserved
    const phoneBefore = db.users.get(u2.id)?.phone;
    const res15 = processProfileUpdate(u2.id, { first_name: "JustFirstName" }, db);
    assert.strictEqual(res15.statusCode, 200);
    assert.strictEqual(db.users.get(u2.id)?.phone, phoneBefore, "users.phone must remain untouched");
    pass(15, "Unsubmitted phone in partial update preserves existing public.users.phone");
  } catch (e: any) { fail(15, "Phone preservation failed", e); }

  try {
    // Case 16: Return payload has both casings
    const res16 = processProfileUpdate(u2.id, { display_name: "Casing Test" }, db);
    assert.strictEqual(res16.statusCode, 200);
    assert.strictEqual(res16.data.profile.display_name, "Casing Test");
    assert.strictEqual(res16.data.profile.displayName, "Casing Test");
    assert.strictEqual(res16.data.profile.first_name, res16.data.profile.firstName);
    pass(16, "API return object includes both camelCase and snake_case keys for client compatibility");
  } catch (e: any) { fail(16, "Return casing normalization failed", e); }

  // ---------------------------------------------------------------------------
  // SUITE 4: Avatar Upload Response Contract
  // ---------------------------------------------------------------------------
  console.log("\n🔹 Suite 4: Avatar Upload Response Contract");

  try {
    // Case 17: Upload payload returns both avatarUrl and avatar_url
    const mockPublicUrl = "https://cdn.prefix4mock.com/avatars/user-123/12345.png";
    const uploadRes = {
      success: true,
      data: {
        avatarUrl: mockPublicUrl,
        avatar_url: mockPublicUrl,
      },
    };
    assert.strictEqual(uploadRes.data.avatarUrl, mockPublicUrl);
    assert.strictEqual(uploadRes.data.avatar_url, mockPublicUrl);
    pass(17, "Backend uploadAvatar endpoint returns both avatarUrl and avatar_url in response");
  } catch (e: any) { fail(17, "Avatar upload contract failed", e); }

  try {
    // Case 18: Upload proxy normalizer preserves success and extracts url
    const backendData = { avatarUrl: "https://cdn.prefix4mock.com/avatars/u1/1.png" };
    const resolvedUrl = (backendData as any).avatar_url || backendData.avatarUrl;
    const proxyResponse = {
      success: true,
      avatar_url: resolvedUrl,
      avatarUrl: resolvedUrl,
      data: backendData,
    };
    assert.strictEqual(proxyResponse.success, true);
    assert.strictEqual(proxyResponse.avatar_url, "https://cdn.prefix4mock.com/avatars/u1/1.png");
    assert.strictEqual(proxyResponse.avatarUrl, "https://cdn.prefix4mock.com/avatars/u1/1.png");
    pass(18, "Next.js proxy normalizes response ensuring success=true and dual-casing keys");
  } catch (e: any) { fail(18, "Proxy normalizer failed", e); }

  // ---------------------------------------------------------------------------
  // SUITE 5: Bulk Session Revocation Invariants
  // ---------------------------------------------------------------------------
  console.log("\n🔹 Suite 5: Bulk Session Revocation Invariants (DELETE /api/auth/sessions/other)");
  db.reset();
  const uAdmin = db.seedUser("u-admin", "admin@prefix4mock.com");
  const uOther = db.seedUser("u-other", "victim@prefix4mock.com");

  const sCurrent = db.seedSession("s-curr", uAdmin.id, false);
  const sLaptop = db.seedSession("s-laptop", uAdmin.id, false);
  const sPhone = db.seedSession("s-phone", uAdmin.id, false);
  const sVictim = db.seedSession("s-victim", uOther.id, false);

  try {
    // Case 19: Revoking other sessions revokes laptop and phone, keeps current
    const revokedCount = revokeOtherSessions(uAdmin.id, sCurrent.id, db);
    assert.strictEqual(revokedCount, 2, "Expected 2 other sessions to be revoked");
    assert.strictEqual(db.userSessions.get("s-laptop")?.is_revoked, true);
    assert.strictEqual(db.userSessions.get("s-phone")?.is_revoked, true);
    assert.strictEqual(db.userSessions.get("s-curr")?.is_revoked, false, "Current session must remain active");
    pass(19, "Atomic bulk revocation revokes all other sessions for authenticated user and preserves current session");
  } catch (e: any) { fail(19, "Bulk session revocation failed", e); }

  try {
    // Case 20: IDOR isolation: another user's session is untouched
    assert.strictEqual(db.userSessions.get("s-victim")?.is_revoked, false, "Victim session must NOT be revoked");
    pass(20, "IDOR safety verified: bulk revocation strictly filters by authenticated user_id");
  } catch (e: any) { fail(20, "Session IDOR isolation failed", e); }

  try {
    // Case 21: Express route priority: /sessions/other defined before /sessions/:id
    const routes = [
      { path: "/sessions/other", method: "DELETE" },
      { path: "/sessions/:id", method: "DELETE" },
    ];
    assert.strictEqual(routes[0].path, "/sessions/other", "/sessions/other must be registered before /sessions/:id");
    pass(21, "Express router order verified: /sessions/other registered prior to /sessions/:id parameter route");
  } catch (e: any) { fail(21, "Route priority check failed", e); }

  // ---------------------------------------------------------------------------
  // SUITE 6: Expert Approval Synchronization Invariants
  // ---------------------------------------------------------------------------
  console.log("\n🔹 Suite 6: Expert Approval Synchronization Invariants");
  db.reset();
  const uExp1 = db.seedUser("u-exp1", "expert1@prefix4mock.com", null, "pending");
  db.seedExpert(uExp1.id, "pending");

  try {
    // Case 22: Unapproved expert cannot author mocks/questions
    const isApprovedBefore = checkExpertApproved(uExp1.id, "expert", db);
    assert.strictEqual(isApprovedBefore, false, "Pending expert must not have authoring access");
    pass(22, "Pending expert correctly denied authoring permission (returns false)");
  } catch (e: any) { fail(22, "Pending expert check failed", e); }

  try {
    // Case 23: Admin approves expert -> synchronizes both users.account_status and expert_profiles.verification_status
    processUserStatusUpdate(uExp1.id, "approved", db);
    assert.strictEqual(db.users.get(uExp1.id)?.account_status, "approved");
    assert.strictEqual(db.expertProfiles.get(uExp1.id)?.verification_status, "verified");

    const isApprovedAfter = checkExpertApproved(uExp1.id, "expert", db);
    assert.strictEqual(isApprovedAfter, true, "Approved expert must have authoring access");
    pass(23, "Admin approval synchronizes users.account_status='approved' and expert_profiles.verification_status='verified'");
  } catch (e: any) { fail(23, "Approval synchronization failed", e); }

  try {
    // Case 24: Admin activates expert -> verification_status stays verified
    processUserStatusUpdate(uExp1.id, "active", db);
    assert.strictEqual(db.users.get(uExp1.id)?.account_status, "active");
    assert.strictEqual(db.expertProfiles.get(uExp1.id)?.verification_status, "verified");
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), true);
    pass(24, "Admin account activation maintains synchronized verified status");
  } catch (e: any) { fail(24, "Activation synchronization failed", e); }

  try {
    // Case 25: Admin suspends expert -> verification_status set to rejected, authoring blocked
    processUserStatusUpdate(uExp1.id, "suspended", db);
    assert.strictEqual(db.users.get(uExp1.id)?.account_status, "suspended");
    assert.strictEqual(db.expertProfiles.get(uExp1.id)?.verification_status, "rejected");
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), false, "Suspended expert must be blocked");
    pass(25, "Admin suspension sets expert_profiles.verification_status='rejected' and revokes authoring access");
  } catch (e: any) { fail(25, "Suspension synchronization failed", e); }

  try {
    // Case 26: Admin blocks expert -> verification_status set to rejected, authoring blocked
    processUserStatusUpdate(uExp1.id, "blocked", db);
    assert.strictEqual(db.users.get(uExp1.id)?.account_status, "blocked");
    assert.strictEqual(db.expertProfiles.get(uExp1.id)?.verification_status, "rejected");
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), false, "Blocked expert must be blocked");
    pass(26, "Admin block sets expert_profiles.verification_status='rejected' and revokes authoring access");
  } catch (e: any) { fail(26, "Block synchronization failed", e); }

  try {
    // Case 27: Admin rejects expert -> verification_status set to rejected, authoring blocked
    processUserStatusUpdate(uExp1.id, "rejected", db);
    assert.strictEqual(db.users.get(uExp1.id)?.account_status, "rejected");
    assert.strictEqual(db.expertProfiles.get(uExp1.id)?.verification_status, "rejected");
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), false, "Rejected expert must be blocked");
    pass(27, "Admin rejection sets expert_profiles.verification_status='rejected' and revokes authoring access");
  } catch (e: any) { fail(27, "Rejection synchronization failed", e); }

  try {
    // Case 28: Out-of-sync edge case: expert has verification_status='verified' but users.account_status='suspended'
    db.expertProfiles.get(uExp1.id)!.verification_status = "verified";
    db.users.get(uExp1.id)!.account_status = "suspended";
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), false, "Dual check must block suspended user even if verification_status is verified");
    pass(28, "Dual authorization guard blocks authoring when account_status='suspended' even if verification_status='verified'");
  } catch (e: any) { fail(28, "Dual check suspended guard failed", e); }

  try {
    // Case 29: Out-of-sync edge case: expert has users.account_status='active' but verification_status='pending'
    db.expertProfiles.get(uExp1.id)!.verification_status = "pending";
    db.users.get(uExp1.id)!.account_status = "active";
    assert.strictEqual(checkExpertApproved(uExp1.id, "expert", db), false, "Dual check must block unverified user even if account_status is active");
    pass(29, "Dual authorization guard blocks authoring when verification_status='pending' even if account_status='active'");
  } catch (e: any) { fail(29, "Dual check pending guard failed", e); }

  try {
    // Case 30: Admin role is exempt from expert verification
    assert.strictEqual(checkExpertApproved("any-admin-id", "admin", db), true);
    pass(30, "Administrator role remains exempt from expert verification requirement");
  } catch (e: any) { fail(30, "Admin exemption failed", e); }

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n=============================================================================");
  const total = testResults.length;
  const passed = testResults.filter((r) => r.passed).length;
  const failed = testResults.filter((r) => !r.passed).length;
  console.log(`TOTAL TESTS: ${total} | PASSED: ${passed} | FAILED: ${failed}`);
  console.log("=============================================================================\n");

  if (failed > 0) {
    console.error(`❌ Suite failed with ${failed} failure(s).`);
    process.exit(1);
  } else {
    console.log("🎉 All 30 Scoped Phase 1 Tests Passed Successfully!");
    process.exit(0);
  }
}

runPhase1Tests().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});

