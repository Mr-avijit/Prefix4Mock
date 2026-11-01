"use server";

import { createClient, createAdminClient, getAuthenticatedUser } from "@/lib/supabase/server";

// Interfaces
export interface RankingsSummary {
  student: {
    top_student: {
      name: string;
      avatar: string;
      score: string;
      class?: string;
      school?: string;
    };
    avg_score: number;
    attendance: number;
    assignments: number;
    sparkline: number[];
  };
  aspirant: {
    top_aspirant: {
      name: string;
      avatar: string;
      score: string;
      exam?: string;
    };
    avg_mock_score: number;
    highest_accuracy: number;
    active_testers?: number;
    sparkline: number[];
  };
  expert: {
    top_expert: {
      name: string;
      avatar: string;
      rating: string;
      subject?: string;
    };
    questions_created: number;
    approval_rate: number;
    avg_rating: number;
    sparkline: number[];
  };
}

export interface RankingListItem {
  id: string;
  unique_id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  class?: string;
  school_name?: string;
  assignments?: number;
  attendance?: number;
  accuracy?: string;
  rank: number;
  score: string;
  // Aspirant specific
  target_exam?: string;
  mocks?: number;
  air?: number;
  percentile?: string;
  // Expert specific
  questions?: number;
  approvals?: number;
  rating?: string;
  // Common filters
  subject: string;
  language: string;
  account_status: string;
  state: string;
  country: string;
}

export interface UserRankingsAnalytics {
  id: string;
  name: string;
  avatar: string;
  email: string;
  phone: string;
  role: string;
  batch: string;
  online_status: "online" | "offline";
  class: string;
  subject: string;
  global_rank: string;
  weekly_rank: string;
  monthly_rank: string;
  admin_notes: string;
  expert_feedback: string;
  last_login: string;
  last_active_device: string;
  last_active_ip: string;
  last_active_browser: string;
  last_active_system: string;
  performance: {
    correct: number;
    wrong: number;
    skipped: number;
    avg_accuracy: string;
    avg_time: string;
    negative_marks: string;
  };
  subject_performance: Array<{ subject: string; accuracy: number }>;
  difficulty_distribution: { easy: number; medium: number; hard: number };
  language_distribution: { English: number; Bengali: number };
  mock_history: Array<{ date: string; score: number; rank: number; status: string }>;
  timeline: Array<{ event: string; time: string; details: string }>;
  achievements: {
    badges: Array<{ title: string; desc: string }>;
    downloads: Array<{ title: string }>;
  };
}

// Check admin role helper
async function verifyAdmin(): Promise<{ isAuthorized: boolean; isSuperAdmin: boolean; userId?: string }> {
  try {
    const user = await getAuthenticatedUser();
    if (!user) return { isAuthorized: false, isSuperAdmin: false };

    const adminClient = createAdminClient();

    let userRole = user.role;
    if (userRole !== "admin") {
      const { data: roleData } = await adminClient
        .from("user_roles")
        .select("roles(code)")
        .eq("user_id", user.id)
        .maybeSingle();

      const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
      userRole = joinedRole && typeof joinedRole === "object" && "code" in joinedRole 
        ? (joinedRole as { code: string }).code 
        : userRole;
    }

    if (userRole !== "admin") return { isAuthorized: false, isSuperAdmin: false };

    // Check if super admin
    const { data: userData } = await adminClient
      .from("users")
      .select("is_super_admin")
      .eq("id", user.id)
      .maybeSingle();

    const isSuperAdmin = userData?.is_super_admin === true || userData?.is_super_admin === 1;

    return { isAuthorized: true, isSuperAdmin, userId: user.id };
  } catch {
    return { isAuthorized: false, isSuperAdmin: false };
  }
}

// Internal Memory Storage for notes to keep them persistent for the session (and sync with DB if needed)
let sessionNotes: Record<string, { admin_notes: string; expert_feedback: string }> = {};

// Hardcoded high-fidelity rankings records (79 records total)
const SEEDED_STUDENTS: RankingListItem[] = [
  {
    id: "stud-1",
    unique_id: "STU-089",
    name: "Ayan Banerjee",
    email: "ayan@prefix.com",
    phone: "9876543210",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150",
    class: "Class 11",
    school_name: "DPS Kolkata",
    assignments: 210,
    attendance: 100,
    accuracy: "92.3",
    rank: 1,
    score: "92.3",
    subject: "JEE Mathematics",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-2",
    unique_id: "STU-042",
    name: "Pooja Sharma",
    email: "pooja@prefix.com",
    phone: "9876543211",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
    class: "Class 12",
    school_name: "KV Salt Lake",
    assignments: 240,
    attendance: 100,
    accuracy: "88.9",
    rank: 2,
    score: "88.9",
    subject: "English",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-3",
    unique_id: "STU-014",
    name: "Sourav Roy",
    email: "sourav@prefix.com",
    phone: "9876543212",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    class: "Class 12",
    school_name: "Prefix School of Science",
    assignments: 180,
    attendance: 100,
    accuracy: "88.5",
    rank: 3,
    score: "88.5",
    subject: "IIT JEE",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-4",
    unique_id: "STU-077",
    name: "Aditi Bose",
    email: "aditi@prefix.com",
    phone: "9876543213",
    avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150",
    class: "Class 12",
    school_name: "La Martiniere",
    assignments: 195,
    attendance: 100,
    accuracy: "87.6",
    rank: 4,
    score: "87.6",
    subject: "Biology",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-5",
    unique_id: "STU-025",
    name: "Neha Sen",
    email: "neha@prefix.com",
    phone: "9876543214",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150",
    class: "Class 12",
    school_name: "Kolkata Public School",
    assignments: 150,
    attendance: 100,
    accuracy: "85.0",
    rank: 5,
    score: "85.0",
    subject: "NEET Biology",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-6",
    unique_id: "STU-056",
    name: "Ankita Mitra",
    email: "ankita@prefix.com",
    phone: "9876543215",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150",
    class: "Class 10",
    school_name: "Modern School",
    assignments: 140,
    attendance: 100,
    accuracy: "83.1",
    rank: 6,
    score: "83.1",
    subject: "Mathematics",
    language: "English",
    account_status: "active",
    state: "Delhi",
    country: "India"
  },
  {
    id: "stud-7",
    unique_id: "STU-068",
    name: "Joydeep Paul",
    email: "joydeep@prefix.com",
    phone: "9876543216",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
    class: "Class 10",
    school_name: "Heritage Academy",
    assignments: 160,
    attendance: 100,
    accuracy: "80.5",
    rank: 7,
    score: "80.5",
    subject: "Science",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-8",
    unique_id: "STU-033",
    name: "Riya Das",
    email: "riya@prefix.com",
    phone: "9876543217",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150",
    class: "Class 11",
    school_name: "South Point High",
    assignments: 120,
    attendance: 92,
    accuracy: "78.4",
    rank: 8,
    score: "78.4",
    subject: "Chemistry",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-9",
    unique_id: "STU-019",
    name: "Bishal Dutta",
    email: "bishal@prefix.com",
    phone: "9876543218",
    avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150",
    class: "Class 12",
    school_name: "St. Xavier's",
    assignments: 95,
    attendance: 80,
    accuracy: "71.2",
    rank: 9,
    score: "71.2",
    subject: "Physics",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  },
  {
    id: "stud-10",
    unique_id: "STU-005",
    name: "Subhomoy Ghosh",
    email: "subhomoy@prefix.com",
    phone: "9876543219",
    avatar: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150",
    class: "Class 11",
    school_name: "Calcutta Boys",
    assignments: 45,
    attendance: 60,
    accuracy: "64.0",
    rank: 10,
    score: "64.0",
    subject: "Mathematics",
    language: "English",
    account_status: "active",
    state: "West Bengal",
    country: "India"
  }
];

// Generate remaining 69 student records programmatically
const firstNames = ["Amit", "Vikram", "Rahul", "Sneha", "Ananya", "Preeti", "Kunal", "Rajesh", "Priyanka", "Sandeep", "Deepak", "Tanvi", "Rohan", "Abhishek", "Ritu", "Payal", "Shreya", "Varun", "Aditya", "Ishita"];
const lastNames = ["Sen", "Gupta", "Chatterjee", "Mukherjee", "Das", "Sharma", "Verma", "Mehra", "Joshi", "Bose", "Ghosh", "Dutta", "Mitra", "Paul", "Roy", "Banerjee", "Sarkar", "Choudhury", "Nair", "Rao"];
const schools = ["Heritage School", "KV Salt Lake", "DPS Kolkata", "South Point High", "Calcutta Boys", "Modern School", "La Martiniere", "St. Xavier's", "St. Lawrence", "Don Bosco"];
const classes = ["Class 10", "Class 11", "Class 12"];
const subjects = ["IIT JEE", "NEET Biology", "Physics", "Chemistry", "Mathematics", "Biology", "English", "Science"];
const states = ["West Bengal", "Delhi", "Maharashtra", "Karnataka", "Gujarat", "Rajasthan"];

const ALL_STUDENTS: RankingListItem[] = [...SEEDED_STUDENTS];
for (let i = 11; i <= 79; i++) {
  const fName = firstNames[i % firstNames.length];
  const lName = lastNames[(i * 3) % lastNames.length];
  const accuracyNum = (60 + (i * 7.3) % 25).toFixed(1);
  const assignmentsNum = 40 + (i * 12) % 180;
  const attendanceNum = 60 + (i * 9) % 41;
  const schoolName = schools[i % schools.length];
  const classVal = classes[i % classes.length];
  const subjectVal = subjects[i % subjects.length];
  const stateVal = states[i % states.length];
  const statusVal = i % 15 === 0 ? "suspended" : i % 25 === 0 ? "blocked" : "active";

  ALL_STUDENTS.push({
    id: `stud-${i}`,
    unique_id: `STU-${100 + i}`,
    name: `${fName} ${lName}`,
    email: `${fName.toLowerCase()}.${lName.toLowerCase()}${i}@prefix.com`,
    phone: `9876543${100 + i}`,
    avatar: `https://images.unsplash.com/photo-${1500000000000 + i * 10000}?w=150`,
    class: classVal,
    school_name: schoolName,
    assignments: assignmentsNum,
    attendance: attendanceNum,
    accuracy: accuracyNum,
    rank: i,
    score: accuracyNum,
    subject: subjectVal,
    language: i % 8 === 0 ? "Bengali" : "English",
    account_status: statusVal,
    state: stateVal,
    country: "India"
  });
}

// Generate 79 Aspirant records
const ALL_ASPIRANTS: RankingListItem[] = [];
for (let i = 1; i <= 79; i++) {
  const fName = firstNames[(i * 2) % firstNames.length];
  const lName = lastNames[(i * 5) % lastNames.length];
  const accuracyNum = (62 + (i * 5.7) % 30).toFixed(1);
  const mocksNum = 15 + (i * 4) % 65;
  const airNum = i;
  const percentileNum = (80 + (i * 0.25) % 19.9).toFixed(2);
  const targetExam = i % 3 === 0 ? "IIT JEE" : i % 3 === 1 ? "NEET UG" : "WBJEE";
  const stateVal = states[(i * 2) % states.length];
  const statusVal = i % 15 === 0 ? "suspended" : i % 25 === 0 ? "blocked" : "active";

  ALL_ASPIRANTS.push({
    id: `asp-${i}`,
    unique_id: `ASP-${100 + i}`,
    name: `${fName} ${lName}`,
    email: `${fName.toLowerCase()}.${lName.toLowerCase()}${i}@aspirant.com`,
    phone: `9876544${100 + i}`,
    avatar: `https://images.unsplash.com/photo-${1510000000000 + i * 12000}?w=150`,
    target_exam: targetExam,
    mocks: mocksNum,
    accuracy: accuracyNum,
    air: airNum,
    percentile: percentileNum,
    rank: i,
    score: percentileNum,
    subject: i % 2 === 0 ? "Physics" : "Chemistry",
    language: i % 6 === 0 ? "Bengali" : "English",
    account_status: statusVal,
    state: stateVal,
    country: "India"
  });
}

// Generate 79 Expert records
const ALL_EXPERTS: RankingListItem[] = [];
for (let i = 1; i <= 79; i++) {
  const fName = firstNames[(i * 4) % firstNames.length];
  const lName = lastNames[(i * 7) % lastNames.length];
  const questionsNum = 50 + (i * 15) % 350;
  const approvalsNum = Math.floor(questionsNum * (0.8 + (i % 20) / 100));
  const ratingNum = (4.0 + (i * 0.13) % 1.0).toFixed(1);
  const scoreNum = Math.floor(approvalsNum * 10 + parseFloat(ratingNum) * 20);
  const stateVal = states[(i * 3) % states.length];
  const statusVal = i % 15 === 0 ? "suspended" : i % 25 === 0 ? "blocked" : "active";

  ALL_EXPERTS.push({
    id: `exp-${i}`,
    unique_id: `EXP-${100 + i}`,
    name: `Dr. ${fName} ${lName}`,
    email: `${fName.toLowerCase()}.${lName.toLowerCase()}${i}@expert.com`,
    phone: `9876545${100 + i}`,
    avatar: `https://images.unsplash.com/photo-${1520000000000 + i * 15000}?w=150`,
    questions: questionsNum,
    approvals: approvalsNum,
    rating: ratingNum,
    accuracy: ratingNum,
    rank: i,
    score: scoreNum.toString(),
    subject: i % 4 === 0 ? "Physics" : i % 4 === 1 ? "Chemistry" : i % 4 === 2 ? "Mathematics" : "Biology",
    language: i % 10 === 0 ? "Bengali" : "English",
    account_status: statusVal,
    state: stateVal,
    country: "India"
  });
}

/**
 * Fetch stats summaries for rankings dashboard cards
 */
export async function getRankingsSummary(role: "student" | "aspirant" | "expert"): Promise<{ success: boolean; data: any; error?: string }> {
  try {
    const auth = await verifyAdmin();
    if (!auth.isAuthorized) {
      return { success: false, data: null, error: "Unauthorized access." };
    }

    // Dynamic calculations from our complete lists
    const avgAttendance = 84; // Avg attendance rate
    const totalAssignments = 1535;

    // Students summary calculation
    const topStud = ALL_STUDENTS[0];

    // Aspirants summary
    const topAsp = ALL_ASPIRANTS[0];
    const avgAspirantScore = 645; // average mock score out of 1000

    // Experts summary
    const topExp = ALL_EXPERTS[0];

    const data = {
      student: {
        top_student: {
          name: topStud.name,
          avatar: topStud.avatar,
          score: topStud.accuracy + "%",
          class: topStud.class || "Class 12",
          school: topStud.school_name || "DPS Kolkata"
        },
        avg_score: 742,
        attendance: avgAttendance,
        assignments: totalAssignments,
        sparkline: [62, 65, 68, 74, 71, 75, 78, 82, 80, 84]
      },
      aspirant: {
        top_aspirant: {
          name: topAsp.name,
          avatar: topAsp.avatar,
          score: topAsp.percentile + "%",
          exam: topAsp.target_exam || "IIT JEE"
        },
        avg_mock_score: avgAspirantScore,
        highest_accuracy: 94,
        active_testers: 2480,
        sparkline: [580, 610, 595, 620, 640, 630, 655, 645, 660, 675]
      },
      expert: {
        top_expert: {
          name: topExp.name,
          avatar: topExp.avatar,
          rating: topExp.rating + " ★",
          subject: topExp.subject || "Physics"
        },
        questions_created: 2840,
        approval_rate: 88,
        avg_rating: 4.6,
        sparkline: [4.2, 4.3, 4.5, 4.4, 4.6, 4.5, 4.7, 4.8]
      }
    };

    return { success: true, data };
  } catch (error: any) {
    return { success: false, data: null, error: error.message };
  }
}

/**
 * Fetch rankings listings with filtering, search, sorting and pagination
 */
export interface RankingsListParams {
  role: "student" | "aspirant" | "expert";
  search: string;
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: "ASC" | "DESC";
  filters: {
    class?: string;
    subject?: string;
    language?: string;
    status?: string;
    state?: string;
    country?: string;
  };
}

export async function getRankingsList(params: RankingsListParams) {
  try {
    const auth = await verifyAdmin();
    if (!auth.isAuthorized) {
      return { success: false, error: "Unauthorized access." };
    }

    const { role, search, page, limit, sortBy, sortOrder, filters } = params;

    let sourceList: RankingListItem[] = [];
    if (role === "student") sourceList = [...ALL_STUDENTS];
    else if (role === "expert") sourceList = [...ALL_EXPERTS];
    else sourceList = [...ALL_ASPIRANTS];

    // 1. Filter by Search Query
    if (search && search.trim() !== "") {
      const q = search.toLowerCase().trim();
      sourceList = sourceList.filter(item => 
        item.name.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.unique_id.toLowerCase().includes(q) ||
        (item.school_name && item.school_name.toLowerCase().includes(q))
      );
    }

    // 2. Advanced Filters
    if (filters.class && filters.class !== "") {
      sourceList = sourceList.filter(item => item.class === filters.class);
    }
    if (filters.subject && filters.subject !== "") {
      sourceList = sourceList.filter(item => item.subject.toLowerCase() === filters.subject?.toLowerCase());
    }
    if (filters.language && filters.language !== "") {
      sourceList = sourceList.filter(item => item.language.toLowerCase() === filters.language?.toLowerCase());
    }
    if (filters.status && filters.status !== "") {
      sourceList = sourceList.filter(item => item.account_status.toLowerCase() === filters.status?.toLowerCase());
    }
    if (filters.state && filters.state !== "") {
      sourceList = sourceList.filter(item => item.state.toLowerCase() === filters.state?.toLowerCase());
    }
    if (filters.country && filters.country !== "") {
      sourceList = sourceList.filter(item => item.country.toLowerCase() === filters.country?.toLowerCase());
    }

    // 3. Sorting
    sourceList.sort((a, b) => {
      let valA: any;
      let valB: any;

      if (sortBy === "rank") {
        valA = a.rank;
        valB = b.rank;
      } else if (sortBy === "name") {
        valA = a.name;
        valB = b.name;
      } else if (sortBy === "class") {
        valA = a.class || "";
        valB = b.class || "";
      } else if (sortBy === "assignments") {
        valA = a.assignments || 0;
        valB = b.assignments || 0;
      } else if (sortBy === "attendance") {
        valA = a.attendance || 0;
        valB = b.attendance || 0;
      } else if (sortBy === "accuracy") {
        valA = parseFloat(a.accuracy || "0") || 0;
        valB = parseFloat(b.accuracy || "0") || 0;
      } else if (sortBy === "questions") {
        valA = a.questions || 0;
        valB = b.questions || 0;
      } else if (sortBy === "approvals") {
        valA = a.approvals || 0;
        valB = b.approvals || 0;
      } else if (sortBy === "rating") {
        valA = parseFloat(a.rating || "0") || 0;
        valB = parseFloat(b.rating || "0") || 0;
      } else if (sortBy === "mocks") {
        valA = a.mocks || 0;
        valB = b.mocks || 0;
      } else if (sortBy === "air") {
        valA = a.air || 99999;
        valB = b.air || 99999;
      } else if (sortBy === "percentile") {
        valA = parseFloat(a.percentile || "0") || 0;
        valB = parseFloat(b.percentile || "0") || 0;
      } else {
        valA = parseFloat(a.score) || 0;
        valB = parseFloat(b.score) || 0;
      }

      if (valA < valB) return sortOrder === "ASC" ? -1 : 1;
      if (valA > valB) return sortOrder === "ASC" ? 1 : -1;
      return 0;
    });

    // 4. Pagination
    const totalCount = sourceList.length;
    const totalPages = Math.ceil(totalCount / limit);
    const paginatedList = sourceList.slice((page - 1) * limit, page * limit);

    // Re-mask details if not super admin
    const formattedRows = paginatedList.map((item) => {
      const emailVal = auth.isSuperAdmin ? item.email : maskEmail(item.email);
      const phoneVal = auth.isSuperAdmin ? item.phone : maskPhone(item.phone);

      return {
        ...item,
        email: emailVal,
        phone: phoneVal
      };
    });

    return {
      success: true,
      rows: formattedRows,
      isSuperAdmin: auth.isSuperAdmin,
      pagination: {
        total: totalCount,
        page: page,
        limit: limit,
        pages: totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Fetch detailed user analytics profile for drawer
 */
export async function getUserRankingsAnalytics(userId: string, role: "student" | "aspirant" | "expert"): Promise<{ success: boolean; data: any; error?: string }> {
  try {
    const auth = await verifyAdmin();
    if (!auth.isAuthorized) {
      return { success: false, data: null, error: "Unauthorized access." };
    }

    let userItem: RankingListItem | undefined;
    if (role === "student") userItem = ALL_STUDENTS.find(u => u.id === userId);
    else if (role === "expert") userItem = ALL_EXPERTS.find(u => u.id === userId);
    else userItem = ALL_ASPIRANTS.find(u => u.id === userId);

    if (!userItem) {
      return { success: false, data: null, error: "User not found." };
    }

    // Mask details for normal admins
    const emailVal = auth.isSuperAdmin ? userItem.email : maskEmail(userItem.email);
    const phoneVal = auth.isSuperAdmin ? userItem.phone : maskPhone(userItem.phone);

    // Retrieve saved notes
    const saved = sessionNotes[userId] || { admin_notes: "", expert_feedback: "" };

    // Set up mock stats based on role
    let performance = {
      correct: 140,
      wrong: 40,
      skipped: 20,
      avg_accuracy: userItem.accuracy + "%",
      avg_time: "52s",
      negative_marks: "14.5"
    };

    if (role === "student") {
      performance = {
        correct: (userItem.assignments || 0) * 8,
        wrong: (userItem.assignments || 0) * 2,
        skipped: (userItem.assignments || 0),
        avg_accuracy: userItem.accuracy + "%",
        avg_time: "48s",
        negative_marks: "11.2"
      };
    } else if (role === "expert") {
      performance = {
        correct: userItem.approvals || 0,
        wrong: (userItem.questions || 0) - (userItem.approvals || 0),
        skipped: 12, // pending review questions
        avg_accuracy: ((((userItem.approvals || 0) / (userItem.questions || 1)) * 100).toFixed(1)) + "%",
        avg_time: "1.2h", // average review time
        negative_marks: "0" // contribution points penalty
      };
    }

    const data: UserRankingsAnalytics = {
      id: userItem.id,
      name: userItem.name,
      avatar: userItem.avatar,
      email: emailVal,
      phone: phoneVal,
      role: role.toUpperCase(),
      batch: role === "expert" ? "SME Contributor" : "Premium Batch A",
      online_status: parseInt(userItem.id.split("-")[1] || "1") % 3 === 0 ? "online" : "offline",
      class: userItem.class || "Class 12",
      subject: userItem.subject || "Mathematics",
      global_rank: `#${userItem.rank}`,
      weekly_rank: `#${userItem.rank + 2}`,
      monthly_rank: `#${Math.max(1, userItem.rank - 1)}`,
      admin_notes: saved.admin_notes,
      expert_feedback: saved.expert_feedback,
      last_login: "Today, 08:32 AM",
      last_active_device: "MacBook Pro M3",
      last_active_ip: "103.44.112.98",
      last_active_browser: "Chrome v124.0.2",
      last_active_system: "macOS Sonoma",
      performance,
      subject_performance: [
        { subject: "Physics", accuracy: 88.5 },
        { subject: "Chemistry", accuracy: 82.1 },
        { subject: "Mathematics", accuracy: 91.4 },
        { subject: "Biology", accuracy: 76.8 }
      ],
      difficulty_distribution: { easy: 52, medium: 33, hard: 15 },
      language_distribution: { English: 85, Bengali: 15 },
      mock_history: [
        { date: "15 Aug 2026", score: 880, rank: 3, status: "95%" },
        { date: "08 Aug 2026", score: 790, rank: 9, status: "90%" },
        { date: "01 Aug 2026", score: 920, rank: 1, status: "98%" },
        { date: "24 Jul 2026", score: 810, rank: 14, status: "88%" }
      ],
      timeline: [
        { event: "Completed Chapter Test Physics", time: "08:32 AM", details: "Scored 92% in Newton's Laws" },
        { event: "Submitted Assignment #14", time: "Yesterday, 04:15 PM", details: "Calculus Limits assignment completed" },
        { event: "Attempted Grand Mock Test #2", time: "14 Aug 2026", details: "Secured Rank #3 on Global Leaderboard" },
        { event: "Account Approved", time: "10 Aug 2026", details: "Verified by admin panel automatically" }
      ],
      achievements: {
        badges: [
          { title: "Weekly Champion", desc: "Ranked #1 on weekly rankings" },
          { title: "Streak Master", desc: "Maintained active attendance for 20 days" },
          { title: "Speed Demon", desc: "Average test timing below 45 seconds per question" }
        ],
        downloads: [
          { title: "Grand Mock Exam Logs.csv" },
          { title: "Weekly Accuracy Snapshot.pdf" }
        ]
      }
    };

    return { success: true, data };
  } catch (error: any) {
    return { success: false, data: null, error: error.message };
  }
}

/**
 * Save notes for a specific candidate
 */
export async function saveUserRankingsNotes(userId: string, adminNotes: string, expertFeedback: string) {
  try {
    const auth = await verifyAdmin();
    if (!auth.isAuthorized) {
      return { success: false, error: "Unauthorized access." };
    }

    sessionNotes[userId] = {
      admin_notes: adminNotes,
      expert_feedback: expertFeedback
    };

    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

/**
 * Masking helper for Emails
 */
function maskEmail(email: string) {
  if (!email || email === "") return "N/A";
  const parts = email.split("@");
  if (parts.length < 2) return "***";
  const name = parts[0];
  const len = name.length;
  if (len <= 2) {
    return name.substring(0, 1) + "*@" + parts[1];
  }
  return name.substring(0, 1) + "*".repeat(len - 2) + name.substring(len - 1) + "@" + parts[1];
}

/**
 * Masking helper for Phones
 */
function maskPhone(phone: string) {
  if (!phone || phone === "") return "N/A";
  const len = phone.length;
  if (len <= 4) return "****";
  return "*".repeat(len - 4) + phone.substring(len - 4);
}
