(() => {
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const permissionModules = {
    "Student management": "students.read",
    "Enrollment management": "enrollment.review",
    "Academic records": "academic_records.read",
    "Document requests": "documents.process",
    "Faculty directory": "faculty_directory.read",
    Announcements: "announcements.manage",
    "Activities & exams": "calendar.manage",
    "Assessment & payments": "finance.read",
    Reports: "reports.read"
  };
  const teacherPages = {
    Dashboard: { icon: "grid", category: "TEACHING SPACE", description: "Your assigned classes, student progress, and teaching tasks.", group: "primary" },
    "My classes": { icon: "book", category: "TEACHING SPACE", description: "Assigned subjects, sections, class rosters, and meeting details.", group: "primary" },
    "Class schedule": { icon: "calendar", category: "TEACHING SPACE", description: "A weekly timetable built from your assigned class meetings.", group: "primary" },
    Attendance: { icon: "check", category: "CLASS MANAGEMENT", description: "Record and correct attendance for your assigned class sessions.", group: "primary" },
    Grades: { icon: "chart", category: "CLASS MANAGEMENT", description: "Record raw assessment scores for students in your assigned classes.", group: "primary" },
    Students: { icon: "user", category: "CLASS MANAGEMENT", description: "Students enrolled in your assigned classes.", group: "primary" },
    "Activities & exams": { icon: "calendar", category: "CAMPUS", description: "Published academic activities and examination events.", group: "campus" },
    "Class announcements": { icon: "megaphone", category: "CAMPUS", description: "Create and publish announcements for your assigned sections.", group: "campus" },
    "Teacher profile": { icon: "user", category: "ACCOUNT", description: "Your verified teaching profile and department information.", group: "campus" },
    "Account settings": { icon: "settings", category: "ACCOUNT", description: "Account access, appearance, and security settings.", group: "settings" }
  };
  const staffPageTemplates = {
    Dashboard: { icon: "grid", category: "ADMINISTRATION", description: "Authorized request queues and administrative activity.", group: "primary" },
    "Student management": { icon: "user", category: "STUDENT RECORDS", description: "Search and filter student records within your assigned permissions.", group: "primary" },
    "Enrollment management": { icon: "book", category: "ACADEMIC SERVICES", description: "Review and process authorized enrollment applications.", group: "primary" },
    "Academic records": { icon: "file", category: "ACADEMIC SERVICES", description: "Review authorized academic history and posted grades.", group: "primary" },
    "Document requests": { icon: "file", category: "STUDENT SERVICES", description: "Process document requests within your assigned office scope.", group: "primary" },
    "Faculty directory": { icon: "user", category: "PEOPLE", description: "View faculty and staff profiles and recorded teaching assignments.", group: "primary" },
    Announcements: { icon: "megaphone", category: "CAMPUS", description: "Draft, publish, and archive authorized university announcements.", group: "campus" },
    "Activities & exams": { icon: "calendar", category: "CAMPUS", description: "Manage authorized academic calendar events.", group: "campus" },
    "Assessment & payments": { icon: "wallet", category: "FINANCE", description: "Read authorized assessment and transaction records.", group: "campus" },
    Reports: { icon: "chart", category: "REPORTS", description: "Summaries calculated from records visible to your account.", group: "campus" },
    "Staff profile": { icon: "user", category: "ACCOUNT", description: "Your verified staff profile and assigned access.", group: "campus" },
    "Account settings": { icon: "settings", category: "ACCOUNT", description: "Account access, appearance, and security settings.", group: "settings" }
  };

  let client = null;
  let profile = null;
  let activeRole = null;
  let demoMode = false;
  let teacherContext = null;
  let staffPermissions = [];
  let currentModule = "Dashboard";
  const selection = {
    attendanceSectionId: "",
    attendanceMeetingId: "",
    attendanceDate: "",
    gradeSectionId: "",
    gradeAssessmentId: "",
    studentSectionId: "",
    scheduleSectionId: ""
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function icon(name) {
    return `<svg class="icon" aria-hidden="true"><use href="#i-${escapeHTML(name)}"></use></svg>`;
  }

  function statusBadge(status) {
    const value = String(status || "unknown");
    const className = value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return `<span class="role-status role-status-${escapeHTML(className)}">${escapeHTML(value.replaceAll("_", " "))}</span>`;
  }

  function emptyState(title, message) {
    return `<div class="role-empty-state">${icon("file")}<strong>${escapeHTML(title)}</strong><p>${escapeHTML(message)}</p></div>`;
  }

  function table(headers, rows, label) {
    const body = rows.length
      ? rows.join("")
      : `<tr><td class="table-empty" colspan="${headers.length}">No records are available for this account or selection.</td></tr>`;
    return `<div class="table-wrap role-table-wrap"><table class="data-table role-data-table"><caption class="visually-hidden">${escapeHTML(label)}</caption><thead><tr>${headers.map((header) => `<th scope="col">${escapeHTML(header)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  function escapeAttr(value) {
    return escapeHTML(value);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  }

  function manilaDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return { year: Number(map.year), month: Number(map.month), day: Number(map.day) };
  }

  function manilaDateValue(date = new Date()) {
    const { year, month, day } = manilaDateParts(date);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function manilaWeekday(date = new Date()) {
    const { year, month, day } = manilaDateParts(date);
    return new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
  }

  function isoWeekdayForDateString(dateString) {
    const [year, month, day] = String(dateString || "").split("-").map(Number);
    if (!year || !month || !day) return 0;
    return new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
  }

  function formatTime(value) {
    if (!value) return "—";
    if (value.includes("T")) {
      const timestamp = new Date(value);
      return Number.isNaN(timestamp.getTime())
        ? String(value)
        : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(timestamp);
    }
    const [hour, minute] = value.slice(0, 5).split(":").map(Number);
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }

  function oneRelation(value) {
    return Array.isArray(value) ? value[0] || null : value || null;
  }

  async function rows(query, label) {
    const { data, error } = await query;
    if (error) throw new Error(`${label}: ${error.message}`);
    return data || [];
  }

  async function countRows(query, label) {
    const { count, error } = await query;
    if (error) throw new Error(`${label}: ${error.message}`);
    return count || 0;
  }

  function profileName(id) {
    return teacherContext?.profiles.get(id)?.full_name || "Student profile unavailable";
  }

  function studentId(id) {
    return teacherContext?.profiles.get(id)?.university_id || "—";
  }

  function pageMap() {
    if (activeRole === "teacher") return teacherPages;
    const pages = { Dashboard: staffPageTemplates.Dashboard };
    Object.entries(staffPageTemplates).forEach(([name, page]) => {
      if (name === "Dashboard" || name === "Staff profile" || name === "Account settings") return;
      if (name === "Faculty directory" && activeRole !== "admin"
        && !staffPermissions.some((grant) => grant.permission_code === "faculty_directory.read" && !grant.college_id)) return;
      if (hasPermission(permissionModules[name])) pages[name] = page;
    });
    pages["Staff profile"] = staffPageTemplates["Staff profile"];
    pages["Account settings"] = staffPageTemplates["Account settings"];
    return pages;
  }

  function hasPermission(code) {
    return activeRole === "admin"
      || staffPermissions.some((grant) => grant.permission_code === code);
  }

  function navigationGroups() {
    const pages = pageMap();
    return {
      primary: Object.keys(pages).filter((name) => pages[name].group === "primary"),
      campus: Object.keys(pages).filter((name) => pages[name].group === "campus"),
      settings: Object.keys(pages).filter((name) => pages[name].group === "settings")
    };
  }

  async function initialize(supabaseClient, authenticatedProfile) {
    client = supabaseClient;
    const { data: profileDetails, error: profileError } = await client
      .from("bsu_portal_profiles")
      .select("department_name,office_name")
      .eq("id", authenticatedProfile.id)
      .single();
    if (profileError) throw new Error(`Could not load role profile details: ${profileError.message}`);
    profile = { ...authenticatedProfile, ...profileDetails };
    activeRole = authenticatedProfile.role;
    demoMode = false;
    currentModule = "Dashboard";
    Object.keys(selection).forEach((key) => { selection[key] = ""; });
    if (activeRole === "teacher") {
      teacherContext = await loadTeacherContext();
      staffPermissions = [];
    } else if (activeRole === "faculty_staff" || activeRole === "admin") {
      teacherContext = null;
      staffPermissions = activeRole === "admin"
        ? []
        : await rows(
          client.from("bsu_portal_staff_permissions")
            .select("permission_code,college_id,assigned_by,created_at")
            .eq("user_id", profile.id)
            .order("permission_code"),
          "Could not load staff permissions"
        );
    } else {
      throw new Error("This role does not have a staff dashboard.");
    }
    return { pages: pageMap(), groups: navigationGroups(), role: activeRole };
  }

  async function loadTeacherContext() {
    const sectionRows = await rows(
      client.from("bsu_portal_course_sections")
        .select("id,term_id,course_id,section_code,room,capacity,status,instructor_user_id")
        .eq("instructor_user_id", profile.id)
        .neq("status", "cancelled")
        .order("section_code"),
      "Could not load assigned classes"
    );
    const sectionIds = sectionRows.map((section) => section.id);
    if (!sectionIds.length) {
      const events = await rows(
        client.from("bsu_portal_calendar_events")
          .select("id,category,title,description,location,starts_at,ends_at,status")
          .in("status", ["scheduled", "published"])
          .order("starts_at"),
        "Could not load academic activities"
      );
      return {
        sections: [], meetings: [], enrollments: [], enrollmentCourses: [],
        profiles: new Map(), studentRecords: new Map(), colleges: new Map(),
        programs: new Map(), gradeRecords: new Map(), attendance: [],
        assessments: [], scores: new Map(), announcements: [], events
      };
    }

    const [courseRows, termRows, meetingRows, enrollmentCourseRows, attendanceRows, assessmentRows, announcementRows, eventRows] = await Promise.all([
      rows(client.from("bsu_portal_courses").select("id,code,title,units").in("id", sectionRows.map((row) => row.course_id)), "Could not load course details"),
      rows(client.from("bsu_portal_academic_terms").select("id,name,academic_year_id,status").in("id", sectionRows.map((row) => row.term_id)), "Could not load academic terms"),
      rows(client.from("bsu_portal_class_meetings").select("id,section_id,weekday,starts_at,ends_at,room").in("section_id", sectionIds).order("weekday").order("starts_at"), "Could not load class meetings"),
      rows(client.from("bsu_portal_enrollment_courses").select("id,section_id,enrollment_id,status").in("section_id", sectionIds).eq("status", "registered"), "Could not load class rosters"),
      rows(client.from("bsu_portal_attendance_records").select("id,section_id,student_user_id,class_meeting_id,session_date,status,updated_at").in("section_id", sectionIds).order("session_date", { ascending: false }).limit(200), "Could not load attendance history"),
      rows(client.from("bsu_portal_section_assessments").select("id,section_id,title,category,max_points,due_at,created_at").in("section_id", sectionIds).order("created_at", { ascending: false }), "Could not load assessment definitions"),
      rows(client.from("bsu_portal_class_announcements").select("id,section_id,title,body,status,created_by,created_at,published_at").in("section_id", sectionIds).order("created_at", { ascending: false }), "Could not load class announcements"),
      rows(client.from("bsu_portal_calendar_events").select("id,category,title,description,location,starts_at,ends_at,status").in("status", ["scheduled", "published"]).order("starts_at"), "Could not load academic activities")
    ]);

    const enrollmentIds = enrollmentCourseRows.map((row) => row.enrollment_id);
    const assessmentIds = assessmentRows.map((row) => row.id);
    const [enrollmentRows, scoreRows, finalGradeRows] = await Promise.all([
      enrollmentIds.length
        ? rows(client.from("bsu_portal_enrollments").select("id,student_user_id,status,term_id,submitted_at").in("id", enrollmentIds), "Could not load enrollment status")
        : Promise.resolve([]),
      assessmentIds.length
        ? rows(client.from("bsu_portal_assessment_scores").select("id,assessment_id,enrollment_course_id,earned_points").in("assessment_id", assessmentIds), "Could not load assessment scores")
        : Promise.resolve([]),
      enrollmentCourseRows.length
        ? rows(client.from("bsu_portal_grade_records").select("id,enrollment_course_id,final_grade,status").in("enrollment_course_id", enrollmentCourseRows.map((row) => row.id)), "Could not load posted final-grade status")
        : Promise.resolve([])
    ]);

    const activeEnrollmentIds = new Set(enrollmentRows
      .filter((enrollment) => enrollment.status === "enrolled")
      .map((enrollment) => enrollment.id));
    const activeEnrollmentCourses = enrollmentCourseRows.filter((row) => activeEnrollmentIds.has(row.enrollment_id));
    const studentIds = [...new Set(enrollmentRows.map((row) => row.student_user_id))];
    const studentRecords = studentIds.length
      ? await rows(client.from("bsu_portal_student_records").select("user_id,college_id,program_id,year_level").in("user_id", studentIds), "Could not load student academic details")
      : [];
    const profileRows = studentIds.length
      ? await rows(client.from("bsu_portal_profiles").select("id,full_name,university_id,role").in("id", studentIds), "Could not load assigned student profiles")
      : [];
    const collegeIds = [...new Set(studentRecords.map((record) => record.college_id).filter(Boolean))];
    const programIds = [...new Set(studentRecords.map((record) => record.program_id).filter(Boolean))];
    const [collegeRows, programRows, yearRows] = await Promise.all([
      collegeIds.length ? rows(client.from("bsu_portal_colleges").select("id,name,code").in("id", collegeIds), "Could not load student colleges") : Promise.resolve([]),
      programIds.length ? rows(client.from("bsu_portal_programs").select("id,name,code").in("id", programIds), "Could not load student programs") : Promise.resolve([]),
      [...new Set(termRows.map((term) => term.academic_year_id))].length
        ? rows(client.from("bsu_portal_academic_years").select("id,label,status").in("id", [...new Set(termRows.map((term) => term.academic_year_id))]), "Could not load academic years")
        : Promise.resolve([])
    ]);

    const courseById = new Map(courseRows.map((item) => [item.id, item]));
    const termById = new Map(termRows.map((item) => [item.id, item]));
    const yearById = new Map(yearRows.map((item) => [item.id, item]));
    const sections = sectionRows.map((section) => ({
      ...section,
      course: courseById.get(section.course_id) || null,
      term: termById.get(section.term_id) || null,
      academicYear: yearById.get(termById.get(section.term_id)?.academic_year_id) || null
    }));
    const enrollments = enrollmentRows.filter((enrollment) => enrollment.status === "enrolled");
    const enrollmentById = new Map(enrollmentRows.map((item) => [item.id, item]));
    const enrollmentCourses = activeEnrollmentCourses.map((row) => ({
      ...row,
      enrollment: enrollmentById.get(row.enrollment_id)
    }));

    return {
      sections,
      meetings: meetingRows,
      enrollments,
      enrollmentCourses,
      profiles: new Map(profileRows.map((item) => [item.id, item])),
      studentRecords: new Map(studentRecords.map((item) => [item.user_id, item])),
      colleges: new Map(collegeRows.map((item) => [item.id, item])),
      programs: new Map(programRows.map((item) => [item.id, item])),
      gradeRecords: new Map(finalGradeRows.map((item) => [item.enrollment_course_id, item])),
      attendance: attendanceRows,
      assessments: assessmentRows,
      scores: new Map(scoreRows.map((item) => [`${item.assessment_id}:${item.enrollment_course_id}`, item])),
      announcements: announcementRows,
      events: eventRows
    };
  }

  async function initializeTeacherDemo() {
    client = null;
    profile = {
      id: "teacher-preview-profile",
      role: "teacher",
      full_name: "Jordan Reyes",
      university_id: "DEMO-TEACHER-001",
      status: "active",
      department_name: "Department of Information Technology"
    };
    activeRole = "teacher";
    demoMode = true;
    currentModule = "Dashboard";
    staffPermissions = [];
    Object.keys(selection).forEach((key) => { selection[key] = ""; });
    teacherContext = createTeacherDemoContext(profile.id);
    return { pages: pageMap(), groups: navigationGroups(), role: activeRole };
  }

  function createTeacherDemoContext(teacherId) {
    const academicYear = { id: "demo-year", label: "2026–2027", status: "active" };
    const term = { id: "demo-term", name: "First Semester", academic_year_id: academicYear.id, status: "in_progress" };
    const college = { id: "demo-college", name: "College of Information Sciences", code: "CIS" };
    const program = { id: "demo-program", name: "BS Information Technology", code: "BSIT" };
    const courses = [
      { id: "demo-course-311", code: "IT 311", title: "Advanced Database Management", units: 3 },
      { id: "demo-course-312", code: "IT 312", title: "Web Systems and Technologies", units: 3 },
      { id: "demo-course-313", code: "IT 313", title: "Information Assurance and Security", units: 3 }
    ];
    const sections = [
      { id: "demo-section-311", term_id: term.id, course_id: courses[0].id, section_code: "BSIT-3A", room: "CIS 204", capacity: 35, status: "open", instructor_user_id: teacherId },
      { id: "demo-section-312", term_id: term.id, course_id: courses[1].id, section_code: "BSIT-3A", room: "CIS Lab 2", capacity: 30, status: "open", instructor_user_id: teacherId },
      { id: "demo-section-313", term_id: term.id, course_id: courses[2].id, section_code: "BSIT-3B", room: "CIS 301", capacity: 32, status: "open", instructor_user_id: teacherId }
    ].map((section) => ({
      ...section,
      course: courses.find((course) => course.id === section.course_id),
      term,
      academicYear
    }));
    const students = [
      { id: "demo-student-001", full_name: "Alyssa Martin", university_id: "DEMO-STU-001", year_level: 3 },
      { id: "demo-student-002", full_name: "Noah Dela Cruz", university_id: "DEMO-STU-002", year_level: 3 },
      { id: "demo-student-003", full_name: "Mika Santos", university_id: "DEMO-STU-003", year_level: 3 },
      { id: "demo-student-004", full_name: "Ethan Flores", university_id: "DEMO-STU-004", year_level: 3 },
      { id: "demo-student-005", full_name: "Leah Ramos", university_id: "DEMO-STU-005", year_level: 3 },
      { id: "demo-student-006", full_name: "Caleb Garcia", university_id: "DEMO-STU-006", year_level: 2 }
    ];
    const enrollmentByStudent = new Map(students.map((student, index) => [student.id, {
      id: `demo-enrollment-${index + 1}`,
      student_user_id: student.id,
      term_id: term.id,
      status: "enrolled",
      submitted_at: demoDateOffset(-20 - index, 9)
    }]));
    const assignments = [
      ["demo-section-311", "demo-student-001"],
      ["demo-section-311", "demo-student-002"],
      ["demo-section-311", "demo-student-003"],
      ["demo-section-311", "demo-student-004"],
      ["demo-section-312", "demo-student-001"],
      ["demo-section-312", "demo-student-002"],
      ["demo-section-312", "demo-student-005"],
      ["demo-section-312", "demo-student-006"],
      ["demo-section-313", "demo-student-003"],
      ["demo-section-313", "demo-student-004"],
      ["demo-section-313", "demo-student-005"]
    ];
    const enrollmentCourses = assignments.map(([sectionId, studentId], index) => ({
      id: `demo-enrollment-course-${index + 1}`,
      section_id: sectionId,
      enrollment_id: enrollmentByStudent.get(studentId).id,
      status: "registered",
      enrollment: enrollmentByStudent.get(studentId)
    }));
    const meetings = [
      { id: "demo-meeting-311-mon", section_id: "demo-section-311", weekday: 1, starts_at: "08:00:00", ends_at: "09:30:00", room: "CIS 204" },
      { id: "demo-meeting-311-wed", section_id: "demo-section-311", weekday: 3, starts_at: "08:00:00", ends_at: "09:30:00", room: "CIS 204" },
      { id: "demo-meeting-312-tue", section_id: "demo-section-312", weekday: 2, starts_at: "10:00:00", ends_at: "11:30:00", room: "CIS Lab 2" },
      { id: "demo-meeting-312-thu", section_id: "demo-section-312", weekday: 4, starts_at: "10:00:00", ends_at: "11:30:00", room: "CIS Lab 2" },
      { id: "demo-meeting-313-wed", section_id: "demo-section-313", weekday: 3, starts_at: "13:00:00", ends_at: "14:30:00", room: "CIS 301" },
      { id: "demo-meeting-313-fri", section_id: "demo-section-313", weekday: 5, starts_at: "13:00:00", ends_at: "14:30:00", room: "CIS 301" }
    ];
    const todayWeekday = manilaWeekday();
    const todaysAttendance = meetings
      .filter((meeting) => meeting.weekday === todayWeekday)
      .flatMap((meeting) => enrollmentCourses
        .filter((row) => row.section_id === meeting.section_id)
        .slice(0, 2)
        .map((row, index) => ({
          id: `demo-attendance-${meeting.id}-${row.enrollment.student_user_id}`,
          section_id: meeting.section_id,
          student_user_id: row.enrollment.student_user_id,
          class_meeting_id: meeting.id,
          session_date: manilaDateValue(),
          status: index === 0 ? "present" : "late",
          updated_at: demoDateOffset(0, 12)
        })));
    const previousWeekDate = manilaDateValue(new Date(Date.now() - 7 * 86400000));
    const attendanceHistory = meetings.flatMap((meeting) => enrollmentCourses
      .filter((row) => row.section_id === meeting.section_id)
      .slice(0, 3)
      .map((row, index) => ({
        id: `demo-history-${meeting.id}-${row.enrollment.student_user_id}`,
        section_id: meeting.section_id,
        student_user_id: row.enrollment.student_user_id,
        class_meeting_id: meeting.id,
        session_date: previousWeekDate,
        status: ["present", "late", "absent"][index],
        updated_at: demoDateOffset(-7, 16)
      })));
    const attendance = [...todaysAttendance, ...attendanceHistory];
    const assessments = [
      { id: "demo-assessment-311-quiz", section_id: "demo-section-311", title: "Database Design Quiz", category: "Quiz", max_points: 20, due_at: demoDateOffset(2, 17), created_at: demoDateOffset(-7, 9) },
      { id: "demo-assessment-312-lab", section_id: "demo-section-312", title: "Responsive Interface Lab", category: "Laboratory", max_points: 30, due_at: demoDateOffset(4, 17), created_at: demoDateOffset(-5, 9) },
      { id: "demo-assessment-313-exam", section_id: "demo-section-313", title: "Security Principles Examination", category: "Examination", max_points: 50, due_at: demoDateOffset(8, 17), created_at: demoDateOffset(-3, 9) }
    ];
    const scores = new Map();
    const gradeRecords = new Map();
    enrollmentCourses.forEach((row, index) => {
      gradeRecords.set(row.id, { status: index % 3 === 0 ? "pending" : "posted" });
      const assessment = assessments.find((item) => item.section_id === row.section_id);
      if (assessment && index % 4 !== 0) {
        scores.set(`${assessment.id}:${row.id}`, {
          id: `demo-score-${index + 1}`,
          assessment_id: assessment.id,
          enrollment_course_id: row.id,
          earned_points: Math.min(assessment.max_points, 14 + (index % 7))
        });
      }
    });
    const announcements = [
      { id: "demo-announcement-1", section_id: "demo-section-311", title: "Database project consultation hours", body: "Bring your schema draft to the next lab consultation. Please include your relationship diagram and sample queries.", status: "published", created_by: teacherId, created_at: demoDateOffset(-1, 10), published_at: demoDateOffset(-1, 10) },
      { id: "demo-announcement-2", section_id: "demo-section-312", title: "Web systems lab materials", body: "The responsive layout exercise and accessibility checklist are ready for review before the next class.", status: "published", created_by: teacherId, created_at: demoDateOffset(-2, 14), published_at: demoDateOffset(-2, 14) },
      { id: "demo-announcement-3", section_id: "demo-section-313", title: "Review topics for the security examination", body: "Review the lecture notes on authentication, threat modeling, and secure application practices.", status: "draft", created_by: teacherId, created_at: demoDateOffset(-3, 11), published_at: null }
    ];
    const events = [
      { id: "demo-event-1", category: "Academic", title: "CIS student research forum", description: "Student project presentations and research discussions.", location: "CIS Auditorium", starts_at: demoDateOffset(3, 9), ends_at: demoDateOffset(3, 12), status: "published" },
      { id: "demo-event-2", category: "Examination", title: "Midterm examination period", description: "Sample academic calendar entry for the teacher dashboard preview.", location: "Assigned classrooms", starts_at: demoDateOffset(7, 8), ends_at: demoDateOffset(9, 17), status: "scheduled" },
      { id: "demo-event-3", category: "Faculty", title: "Department planning meeting", description: "Sample department activity for preview purposes.", location: "CIS Conference Room", starts_at: demoDateOffset(5, 14), ends_at: demoDateOffset(5, 15), status: "published" }
    ];
    return {
      sections,
      meetings,
      enrollments: [...enrollmentByStudent.values()],
      enrollmentCourses,
      profiles: new Map(students.map((student) => [student.id, { id: student.id, full_name: student.full_name, university_id: student.university_id, role: "student" }])),
      studentRecords: new Map(students.map((student) => [student.id, { user_id: student.id, college_id: college.id, program_id: program.id, year_level: student.year_level }])),
      colleges: new Map([[college.id, college]]),
      programs: new Map([[program.id, program]]),
      gradeRecords,
      attendance,
      assessments,
      scores,
      announcements,
      events
    };
  }

  function demoDateOffset(dayOffset, hour) {
    const date = new Date();
    date.setDate(date.getDate() + dayOffset);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  }

  function moduleButton(name) {
    return `<button class="nav-link" type="button" data-module="${escapeAttr(name)}">${icon(pageMap()[name]?.icon || "grid")}<span>${escapeHTML(name)}</span></button>`;
  }

  function getNavigationMarkup() {
    const groups = navigationGroups();
    const navs = document.querySelectorAll(".primary-nav");
    navs[0].innerHTML = groups.primary.map(moduleButton).join("");
    navs[1].innerHTML = groups.campus.map(moduleButton).join("");
    document.querySelector(".nav-caption").textContent = activeRole === "teacher" ? "TEACHING SPACE" : "ADMINISTRATION";
    document.querySelectorAll(".nav-caption-spaced")[0].textContent = activeRole === "teacher" ? "CLASS MANAGEMENT & CAMPUS" : "AUTHORIZED MODULES";
    const settings = document.querySelector(".settings-link");
    settings.outerHTML = groups.settings.map((name) => `<button class="nav-link settings-link" type="button" data-module="${escapeAttr(name)}">${icon(pageMap()[name]?.icon || "settings")}<span>${escapeHTML(name)}</span></button>`).join("");
    const mobileModules = [...groups.primary, ...groups.campus].slice(0, 5);
    document.querySelector(".mobile-bottom-nav").innerHTML = mobileModules.map((name) => `<button type="button" data-module="${escapeAttr(name)}">${icon(pageMap()[name]?.icon || "grid")}<span>${escapeHTML(name)}</span></button>`).join("");
  }

  function setupRoleShell() {
    getNavigationMarkup();
    const roleLabel = activeRole === "teacher" ? "TEACHER PORTAL" : "FACULTY & STAFF PORTAL";
    document.querySelector(".brand-subtitle").textContent = roleLabel;
    document.querySelector(".prototype-banner").innerHTML = demoMode
      ? `<span class="prototype-indicator"></span><span><strong>FICTIONAL TEACHER PREVIEW</strong> · Sample records · Read only · Not connected to BSU systems.</span><a href="https://bsu.edu.ph/" target="_blank" rel="noreferrer">Visit official BSU website ${icon("arrow-up-right")}</a>`
      : `<span class="prototype-indicator"></span><span><strong>AUTHORIZED ROLE VIEW</strong> · Data is loaded from Supabase and restricted by your account permissions.</span><a href="https://bsu.edu.ph/" target="_blank" rel="noreferrer">Visit official BSU website ${icon("arrow-up-right")}</a>`;
    document.querySelector(".notification-button").parentElement.hidden = true;
    document.querySelector("#profile-avatar").textContent = (profile.full_name || "Portal").split(/\s+/).map((part) => part[0] || "").join("").slice(0, 2).toUpperCase();
    document.querySelector("#profile-name").textContent = profile.full_name || "Portal account";
    document.querySelector("#profile-id").textContent = profile.university_id || "Verified account";
    document.querySelector("#profile-menu-name").textContent = profile.full_name || "Portal account";
    document.querySelector("#profile-menu-program").textContent = profile.department_name || profile.office_name || (activeRole === "teacher" ? "Teacher account" : "Faculty & Staff account");
    const roleSignOutButton = document.querySelector("#role-sign-out-button");
    const sidebarSignOutButton = document.querySelector("#role-sidebar-sign-out");
    if (roleSignOutButton) {
      const label = demoMode ? "Exit preview" : "Log out";
      roleSignOutButton.hidden = false;
      roleSignOutButton.dataset.action = demoMode ? "exit-demo-preview" : "sign-out";
      roleSignOutButton.setAttribute("aria-label", label);
      roleSignOutButton.title = label;
      roleSignOutButton.querySelector("span").textContent = label;
    }
    if (sidebarSignOutButton) {
      sidebarSignOutButton.hidden = false;
      sidebarSignOutButton.dataset.action = demoMode ? "exit-demo-preview" : "sign-out";
      sidebarSignOutButton.querySelector("span").textContent = demoMode ? "Exit preview" : "Log out";
    }
    const signOutButton = document.querySelector('#profile-popover [data-action="sign-out"], #profile-popover [data-action="exit-demo-preview"]');
    if (signOutButton) {
      signOutButton.dataset.action = demoMode ? "exit-demo-preview" : "sign-out";
      signOutButton.textContent = demoMode ? "Exit demo preview" : "Log out";
    }
  }

  function resetStudentShell() {
    if (!activeRole) return;
    activeRole = null;
    demoMode = false;
    teacherContext = null;
    staffPermissions = [];
    document.querySelector(".brand-subtitle").textContent = "STUDENT PORTAL · DEMO";
    document.querySelector(".prototype-banner").innerHTML = `<span class="prototype-indicator"></span><span><strong>DEMO DATA</strong> · Fictional student profile and records · Not connected to BSU systems</span><a href="https://bsu.edu.ph/" target="_blank" rel="noreferrer">Visit official BSU website ${icon("arrow-up-right")}</a>`;
    document.querySelector(".notification-button").parentElement.hidden = false;
    document.querySelector("#role-sign-out-button").hidden = true;
    document.querySelector("#role-sidebar-sign-out").hidden = true;
    const signOutButton = document.querySelector('#profile-popover [data-action="sign-out"], #profile-popover [data-action="exit-demo-preview"]');
    if (signOutButton) {
      signOutButton.dataset.action = "sign-out";
      signOutButton.textContent = "Log out";
    }
    document.querySelector("#profile-menu-program").textContent = `${data?.student?.program || "Student account"} · demo`;
    getNavigationMarkupForStudent();
  }

  function getNavigationMarkupForStudent() {
    document.querySelector(".nav-caption").textContent = "STUDENT SPACE";
    document.querySelectorAll(".nav-caption-spaced")[0].textContent = "CAMPUS";
    const studentGroups = [
      ["Dashboard", "grid"], ["Student profile", "user"], ["Enrollment", "book"],
      ["Academic records", "file"], ["Class schedule", "calendar"], ["Attendance", "check"], ["Grades", "chart"],
      ["Assessment & payments", "wallet"]
    ];
    const campusGroups = [
      ["Notifications", "bell"], ["Announcements", "megaphone"], ["Student services", "leaf"],
      ["Document requests", "file"]
    ];
    document.querySelectorAll(".primary-nav")[0].innerHTML = studentGroups.map(([name, glyph]) => `<button class="nav-link${name === "Dashboard" ? " is-active" : ""}" type="button" data-module="${name}"${name === "Dashboard" ? ' aria-current="page"' : ""}>${icon(glyph)}<span>${name}</span></button>`).join("");
    document.querySelectorAll(".primary-nav")[1].innerHTML = campusGroups.map(([name, glyph]) => `<button class="nav-link" type="button" data-module="${name}">${icon(glyph)}<span>${name}</span>${name === "Notifications" ? '<span class="nav-count" id="sidebar-notification-count">2</span>' : ""}</button>`).join("");
    document.querySelector(".settings-link").outerHTML = `<button class="nav-link settings-link" type="button" data-module="Account settings">${icon("settings")}<span>Account settings</span></button>`;
    document.querySelector(".mobile-bottom-nav").innerHTML = `<button type="button" data-module="Dashboard" aria-current="page">${icon("grid")}<span>Home</span></button><button type="button" data-module="Academic records">${icon("book")}<span>Academics</span></button><button type="button" data-module="Class schedule">${icon("calendar")}<span>Schedule</span></button><button type="button" data-module="Notifications">${icon("bell")}<span>Alerts</span></button><button type="button" data-module="Student profile">${icon("user")}<span>Profile</span></button>`;
  }

  async function render(moduleName) {
    currentModule = moduleName;
    if (activeRole === "teacher") {
      if (moduleName === "Dashboard") return renderTeacherDashboard();
      if (moduleName === "My classes") return renderTeacherClasses();
      if (moduleName === "Class schedule") return renderTeacherSchedule();
      if (moduleName === "Attendance") return renderTeacherAttendance();
      if (moduleName === "Grades") return renderTeacherGrades();
      if (moduleName === "Students") return renderTeacherStudents();
      if (moduleName === "Activities & exams") return renderTeacherActivities();
      if (moduleName === "Class announcements") return renderTeacherAnnouncements();
      if (moduleName === "Teacher profile") return renderTeacherProfile();
      if (moduleName === "Account settings") return renderAccountSettings();
    }
    if (activeRole === "faculty_staff" || activeRole === "admin") {
      if (moduleName === "Dashboard") return renderStaffDashboard();
      if (moduleName === "Student management") return renderStaffStudents();
      if (moduleName === "Enrollment management") return renderStaffEnrollments();
      if (moduleName === "Academic records") return renderStaffAcademicRecords();
      if (moduleName === "Document requests") return renderStaffDocuments();
      if (moduleName === "Faculty directory") return renderStaffDirectory();
      if (moduleName === "Announcements") return renderStaffAnnouncements();
      if (moduleName === "Activities & exams") return renderStaffCalendar();
      if (moduleName === "Assessment & payments") return renderStaffFinance();
      if (moduleName === "Reports") return renderStaffReports();
      if (moduleName === "Staff profile") return renderStaffProfile();
      if (moduleName === "Account settings") return renderAccountSettings();
    }
    return emptyState("Module unavailable", "This module is not assigned to the authenticated account.");
  }

  function teacherSections(sectionId = "") {
    return teacherContext.sections.filter((section) => !sectionId || section.id === sectionId);
  }

  function termLabel(section) {
    return `${section.academicYear?.label || "Academic year not configured"} · ${section.term?.name || "Term not configured"}`;
  }

  function sectionName(section) {
    return `${section.course?.code || "Course"} · ${section.section_code}`;
  }

  function classOptions(selected = "") {
    return teacherContext.sections.map((section) => `<option value="${escapeAttr(section.id)}"${section.id === selected ? " selected" : ""}>${escapeHTML(sectionName(section))}</option>`).join("");
  }

  function sectionStudents(sectionId) {
    const sectionEnrollmentIds = new Set(teacherContext.enrollmentCourses
      .filter((item) => item.section_id === sectionId)
      .map((item) => item.enrollment.id));
    const enrollmentCourseByStudent = new Map();
    teacherContext.enrollmentCourses.forEach((item) => {
      if (item.section_id === sectionId && sectionEnrollmentIds.has(item.enrollment.id)) {
        enrollmentCourseByStudent.set(item.enrollment.student_user_id, item);
      }
    });
    return [...enrollmentCourseByStudent.entries()].map(([studentUserId, enrollmentCourse]) => ({
      studentUserId,
      enrollmentCourse,
      profile: teacherContext.profiles.get(studentUserId) || null,
      record: teacherContext.studentRecords.get(studentUserId) || null
    })).sort((left, right) => (left.profile?.full_name || "").localeCompare(right.profile?.full_name || ""));
  }

  function sectionMeetings(sectionId) {
    return teacherContext.meetings
      .filter((meeting) => meeting.section_id === sectionId)
      .sort((left, right) => left.weekday - right.weekday || left.starts_at.localeCompare(right.starts_at));
  }

  function renderTeacherDashboard() {
    const todayWeekday = manilaWeekday();
    const todayMeetings = teacherContext.meetings.filter((meeting) => meeting.weekday === todayWeekday);
    const assignedStudents = new Set(teacherContext.enrollmentCourses.map((item) => item.enrollment.student_user_id));
    const pendingGrades = teacherContext.enrollmentCourses.filter((item) => {
      const grade = teacherContext.gradeRecords.get(item.id);
      return !grade || grade.status !== "posted";
    }).length;
    const todayDate = manilaDateValue();
    const todayAttendance = new Set(teacherContext.attendance
      .filter((item) => item.session_date === todayDate)
      .map((item) => `${item.section_id}:${item.student_user_id}:${item.class_meeting_id}`));
    const pendingAttendance = todayMeetings.reduce((total, meeting) => {
      const count = sectionStudents(meeting.section_id).length;
      const recorded = sectionStudents(meeting.section_id).filter((student) => todayAttendance.has(`${meeting.section_id}:${student.studentUserId}:${meeting.id}`)).length;
      return total + Math.max(0, count - recorded);
    }, 0);
    const activeSection = teacherContext.sections.find((section) => ["enrollment_open", "in_progress"].includes(section.term?.status))
      || teacherContext.sections.find((section) => section.term);
    const activeTerm = activeSection?.term;
    const year = activeSection?.academicYear;
    const department = profile.department_name || "Department not assigned";
    const metrics = [
      ["Assigned subjects", teacherContext.sections.length, "Across your assigned sections", "book"],
      ["Students in classes", assignedStudents.size, "Unique enrolled students", "user"],
      ["Classes scheduled today", todayMeetings.length, weekdays[todayWeekday - 1] + " teaching timetable", "calendar"],
      ["Pending grade submissions", pendingGrades, "Final-grade records not posted", "chart"],
      ["Attendance to complete", pendingAttendance, "Unmarked student sessions today", "check"]
    ];
    const meetings = todayMeetings.slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const activityItems = [
      ...teacherContext.assessments.slice(0, 3).map((item) => ({ title: item.title, detail: `${item.category} · ${sectionName(teacherContext.sections.find((section) => section.id === item.section_id))}`, date: formatDate(item.due_at || item.created_at) })),
      ...teacherContext.announcements.slice(0, 3).map((item) => ({ title: item.title, detail: `${item.status} · ${sectionName(teacherContext.sections.find((section) => section.id === item.section_id))}`, date: formatDate(item.created_at) }))
    ].slice(0, 5);
    return `<div class="role-dashboard">
      <section class="role-welcome-row">
        <div><span class="eyebrow"><span class="eyebrow-line"></span> ${escapeHTML(department.toUpperCase())} · TEACHING SPACE</span>
          <h1>Welcome, ${escapeHTML((profile.full_name || "Teacher").split(/\s+/)[0])}<span class="heading-period">.</span></h1>
          <p>${escapeHTML(profile.full_name || "Teacher")} · ${escapeHTML(department)}</p></div>
        <div class="term-pill"><span class="term-dot"></span><span><small>${escapeHTML(year?.label || "ACADEMIC YEAR NOT CONFIGURED")}</small><strong>${escapeHTML(activeTerm?.name || "Semester not configured")}</strong></span></div>
      </section>
      <section class="role-metrics-grid" aria-label="Teaching overview">
        ${metrics.map(([label, value, detail, glyph]) => `<article class="role-metric-card"><span class="role-metric-icon">${icon(glyph)}</span><span class="role-metric-label">${escapeHTML(label)}</span><strong>${value}</strong><small>${escapeHTML(detail)}</small></article>`).join("")}
      </section>
      <section class="role-dashboard-grid">
        <article class="role-panel role-panel-wide"><div class="role-panel-heading"><div><span class="eyebrow-small">TODAY'S TEACHING</span><h2>Class schedule</h2></div><button class="subtle-link" type="button" data-module="Class schedule">View week ${icon("chevron")}</button></div>
          ${meetings.length ? `<div class="role-class-list">${meetings.map((meeting) => {
            const section = teacherContext.sections.find((item) => item.id === meeting.section_id);
            return `<div class="role-class-row"><time>${escapeHTML(formatTime(meeting.starts_at))}<small>${escapeHTML(formatTime(meeting.ends_at))}</small></time><span><strong>${escapeHTML(section?.course?.code || "")} · ${escapeHTML(section?.course?.title || "")}</strong><small>Section ${escapeHTML(section?.section_code || "")} · ${escapeHTML(meeting.room || section?.room || "Room not assigned")}</small></span><button class="button button-secondary button-small" type="button" data-module="Attendance" data-select-section="${escapeAttr(section.id)}" data-select-meeting="${escapeAttr(meeting.id)}">Take attendance</button></div>`;
          }).join("")}</div>` : emptyState("No classes scheduled today", teacherContext.sections.length ? "Your assigned sections have no meeting registered for today." : "Ask the academic office to assign your teaching sections in Supabase.")}</article>
        <article class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">RECENT UPDATES</span><h2>Teaching activity</h2></div></div>
          ${activityItems.length ? `<div class="role-activity-list">${activityItems.map((item) => `<div class="role-activity-item"><span class="activity-marker activity-marker-green">${icon("file")}</span><span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.detail)}</small></span><time>${escapeHTML(item.date)}</time></div>`).join("")}</div>` : emptyState("No recent teaching activity", "New assessments and class announcements will appear here.")}</article>
      </section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">YOUR CLASSES</span><h2>Assigned subjects</h2></div><button class="subtle-link" type="button" data-module="My classes">Manage classes ${icon("chevron")}</button></div>
        ${renderTeacherClassTable(teacherContext.sections.slice(0, 5))}</section>
    </div>`;
  }

  function renderTeacherClassTable(sections) {
    const classRows = sections.map((section) => {
      const enrolled = sectionStudents(section.id).length;
      const schedule = sectionMeetings(section.id).map((meeting) => `${weekdays[meeting.weekday - 1]} ${formatTime(meeting.starts_at)}–${formatTime(meeting.ends_at)}`).join(", ") || "Schedule not entered";
      return `<tr><td data-label="Subject"><strong>${escapeHTML(section.course?.code || "—")}</strong><small>${escapeHTML(section.course?.title || "")}</small></td><td data-label="Section">${escapeHTML(section.section_code)}</td><td data-label="Students">${enrolled}</td><td data-label="Schedule">${escapeHTML(schedule)}</td><td data-label="Room">${escapeHTML(section.room || "—")}</td><td data-label="Details"><button class="button button-secondary button-small" type="button" data-module="Students" data-select-section="${escapeAttr(section.id)}">View roster</button></td></tr>`;
    });
    return table(["Subject", "Section", "Students", "Schedule", "Room", "Details"], classRows, "Assigned teaching sections");
  }

  function renderTeacherClasses() {
    if (!teacherContext.sections.length) return emptyState("No assigned classes", "Course sections appear here after an administrator assigns your profile as the instructor.");
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ASSIGNED TEACHING</span><h2>My classes</h2></div><span class="role-count">${teacherContext.sections.length} sections</span></div>${renderTeacherClassTable(teacherContext.sections)}</section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">SECTION DETAILS</span><h2>Academic term</h2></div></div><div class="role-class-detail-grid">${teacherContext.sections.map((section) => `<article class="role-detail-card"><strong>${escapeHTML(sectionName(section))}</strong><span>${escapeHTML(section.course?.title || "Course title unavailable")}</span><small>${escapeHTML(termLabel(section))}</small><small>${escapeHTML(section.capacity ? `${sectionStudents(section.id).length} / ${section.capacity} enrolled` : `${sectionStudents(section.id).length} enrolled`)}</small></article>`).join("")}</div></section></div>`;
  }

  function renderTeacherSchedule() {
    const filter = selection.scheduleSectionId;
    const sections = teacherSections(filter);
    const days = weekdays.map((day, index) => {
      const meetings = teacherContext.meetings.filter((meeting) => meeting.weekday === index + 1 && sections.some((section) => section.id === meeting.section_id));
      if (!meetings.length) return "";
      return `<section class="role-schedule-day"><h3>${day}</h3>${meetings.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((meeting) => {
        const section = teacherContext.sections.find((item) => item.id === meeting.section_id);
        return `<article class="role-schedule-item"><time>${escapeHTML(formatTime(meeting.starts_at))}<small>${escapeHTML(formatTime(meeting.ends_at))}</small></time><div><strong>${escapeHTML(section?.course?.code || "")} · ${escapeHTML(section?.course?.title || "")}</strong><span>${escapeHTML(section?.section_code || "")} · ${escapeHTML(meeting.room || section?.room || "Room not assigned")}</span></div></article>`;
      }).join("")}</section>`;
    }).filter(Boolean);
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-toolbar"><div><span class="eyebrow-small">WEEKLY TIMETABLE</span><h2>Class schedule</h2></div><label class="role-filter-label">Filter by class<select data-role-change="schedule-section"><option value="">All assigned classes</option>${classOptions(filter)}</select></label></div>
      ${days.length ? `<div class="role-week-grid">${days.join("")}</div>` : emptyState("No class meetings entered", teacherContext.sections.length ? "Class meeting times will appear here after they are saved in Supabase." : "No class schedule is available until a section is assigned.")}</section></div>`;
  }

  function attendanceDate() {
    return selection.attendanceDate || manilaDateValue();
  }

  function attendanceRecordMap(sectionId, meetingId, date) {
    return new Map(teacherContext.attendance
      .filter((item) => item.section_id === sectionId && item.class_meeting_id === meetingId && item.session_date === date)
      .map((item) => [item.student_user_id, item]));
  }

  function renderTeacherAttendance() {
    const todayWeekday = manilaWeekday();
    const todayMeeting = demoMode ? teacherContext.meetings.find((meeting) => meeting.weekday === todayWeekday) : null;
    const sectionId = selection.attendanceSectionId || todayMeeting?.section_id || teacherContext.sections[0]?.id || "";
    const meetings = sectionId ? sectionMeetings(sectionId) : [];
    const meetingId = selection.attendanceMeetingId || meetings.find((meeting) => meeting.weekday === todayWeekday)?.id || meetings[0]?.id || "";
    const date = attendanceDate();
    const manilaToday = manilaDateValue();
    const existing = attendanceRecordMap(sectionId, meetingId, date);
    const roster = sectionId ? sectionStudents(sectionId) : [];
    const rowsHTML = roster.map((student) => {
      const record = existing.get(student.studentUserId);
      const attendanceValue = demoMode
        ? statusBadge(record?.status || "not marked")
        : `<select name="attendance:${escapeAttr(student.studentUserId)}" aria-label="Attendance for ${escapeAttr(student.profile?.full_name || student.studentUserId)}"><option value="">Not marked</option><option value="present"${record?.status === "present" ? " selected" : ""}>Present</option><option value="absent"${record?.status === "absent" ? " selected" : ""}>Absent</option><option value="late"${record?.status === "late" ? " selected" : ""}>Late</option></select>`;
      return `<tr><td data-label="Student"><strong>${escapeHTML(student.profile?.full_name || "Student profile unavailable")}</strong><small>${escapeHTML(student.profile?.university_id || "ID not available")}</small></td><td data-label="Program">${escapeHTML(teacherContext.programs.get(student.record?.program_id)?.name || "—")}</td><td data-label="Attendance">${attendanceValue}</td></tr>`;
    });
    const historyRows = teacherContext.attendance.slice(0, 12).map((record) => `<tr><td data-label="Date">${escapeHTML(formatDate(record.session_date))}</td><td data-label="Class">${escapeHTML(sectionName(teacherContext.sections.find((item) => item.id === record.section_id) || {}))}</td><td data-label="Student">${escapeHTML(profileName(record.student_user_id))} · ${escapeHTML(studentId(record.student_user_id))}</td><td data-label="Status">${statusBadge(record.status)}</td><td data-label="Updated">${escapeHTML(formatDate(record.updated_at))}</td></tr>`);
    return `<div class="role-page-stack">
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ASSIGNED CLASSES ONLY</span><h2>Take attendance</h2></div></div>
        ${teacherContext.sections.length ? `<form class="role-form" id="teacher-attendance-form">
          <div class="role-form-grid"><label>Class section<select name="section_id" data-role-change="attendance-section" required>${classOptions(sectionId)}</select></label>
            <label>Class session<select name="class_meeting_id" data-role-change="attendance-meeting" required>${meetings.map((meeting) => `<option value="${escapeAttr(meeting.id)}"${meeting.id === meetingId ? " selected" : ""}>${escapeHTML(weekdays[meeting.weekday - 1])} · ${escapeHTML(formatTime(meeting.starts_at))}–${escapeHTML(formatTime(meeting.ends_at))} · ${escapeHTML(meeting.room || "Room not assigned")}</option>`).join("")}</select></label>
            <label>Session date (Asia/Manila)<input type="date" name="session_date" data-role-change="attendance-date" value="${escapeAttr(date)}" max="${escapeAttr(manilaToday)}" required></label></div>
          ${meetings.length ? `<p class="role-inline-note">${demoMode ? "Fictional sample attendance is shown for preview only. Changes are disabled." : "Only students enrolled in this assigned section are listed. Leave a student as “Not marked” to keep the record pending."}</p>
            ${table(["Student", "Program", "Attendance"], rowsHTML, "Attendance roster")}
            <button class="button button-primary" type="submit"${roster.length && !demoMode ? "" : " disabled"}>${demoMode ? "Preview is read-only" : "Save attendance"}</button>` : emptyState("No sessions configured", demoMode ? "This sample section has no class meetings." : "This section has no class-meeting record in Supabase.")}</form>` : emptyState("No assigned classes", "Attendance access is limited to sections assigned to your authenticated teacher profile.")}</section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">RECENT RECORDS</span><h2>Attendance history</h2></div></div>${table(["Date", "Class", "Student", "Status", "Updated"], historyRows, "Recent attendance records")}</section>
    </div>`;
  }

  function renderTeacherGrades() {
    const disabled = demoMode ? " disabled" : "";
    const readOnly = demoMode ? " readonly" : "";
    const sectionId = selection.gradeSectionId || teacherContext.sections[0]?.id || "";
    const assessments = teacherContext.assessments.filter((item) => item.section_id === sectionId);
    const assessmentId = selection.gradeAssessmentId || assessments[0]?.id || "";
    const assessment = assessments.find((item) => item.id === assessmentId);
    const roster = sectionId ? sectionStudents(sectionId) : [];
    const scoreRows = roster.map((student) => {
      const score = assessment && teacherContext.scores.get(`${assessment.id}:${student.enrollmentCourse.id}`);
      return `<tr><td data-label="Student"><strong>${escapeHTML(student.profile?.full_name || "Student profile unavailable")}</strong><small>${escapeHTML(student.profile?.university_id || "ID not available")}</small></td><td data-label="Program">${escapeHTML(teacherContext.programs.get(student.record?.program_id)?.name || "—")}</td><td data-label="Raw score"><input class="role-score-input" type="number" min="0" max="${escapeAttr(assessment?.max_points || 0)}" step="0.01" name="score:${escapeAttr(student.enrollmentCourse.id)}" value="${score ? escapeAttr(score.earned_points) : ""}" aria-label="Raw score for ${escapeAttr(student.profile?.full_name || student.studentUserId)}" placeholder="Not entered"${readOnly}></td><td data-label="Final grade">${statusBadge(teacherContext.gradeRecords.get(student.enrollmentCourse.id)?.status || "not submitted")}</td></tr>`;
    });
    return `<div class="role-page-stack">
      <section class="role-callout">${icon("chart")}<span><strong>Raw assessment scores only.</strong> The database has no official BSU grading formula or category weights. This gradebook does not calculate totals, averages, or final grades.${demoMode ? " Sample scores are fictional and read-only." : ""}</span></section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ASSESSMENT SETUP</span><h2>Create assessment</h2></div></div>
        ${teacherContext.sections.length ? `<form class="role-form role-form-inline" id="teacher-assessment-form">
          <label>Assigned class<select name="section_id" required${disabled}>${classOptions(sectionId)}</select></label>
          <label>Assessment title<input name="title" type="text" maxlength="200" required${disabled}></label>
          <label>Category<input name="category" type="text" maxlength="80" placeholder="e.g. Quiz, Laboratory" required${disabled}></label>
          <label>Maximum points<input name="max_points" type="number" min="0.01" step="0.01" required${disabled}></label>
          <label>Due date<input name="due_at" type="date"${disabled}></label>
          <button class="button button-primary" type="submit"${disabled}>${demoMode ? "Preview is read-only" : "Add assessment"}</button>
        </form>` : emptyState("No assigned classes", "Assessment entry is only available to the teacher assigned to a section.")}</section>
      <section class="role-panel"><div class="role-toolbar"><div><span class="eyebrow-small">ASSESSMENT GRADEBOOK</span><h2>Record raw scores</h2></div><div class="role-filter-row">
        <label class="role-filter-label">Class<select data-role-change="grade-section">${classOptions(sectionId)}</select></label>
        <label class="role-filter-label">Assessment<select data-role-change="grade-assessment"><option value="">Choose assessment</option>${assessments.map((item) => `<option value="${escapeAttr(item.id)}"${item.id === assessmentId ? " selected" : ""}>${escapeHTML(item.category)} · ${escapeHTML(item.title)}</option>`).join("")}</select></label></div></div>
        ${assessment ? `<p class="role-inline-note">${escapeHTML(assessment.category)} · Maximum ${escapeHTML(assessment.max_points)} points · No total or final grade is computed.</p>
          <form id="teacher-scores-form">${table(["Student", "Program", `Score (/${escapeHTML(assessment.max_points)})`, "Final-grade status"], scoreRows, "Raw assessment scores")}<button class="button button-primary" type="submit"${disabled}>${demoMode ? "Preview is read-only" : "Save raw scores"}</button></form>`
          : emptyState("Choose or create an assessment", "Raw scores are stored by assessment category. No official grade calculation is applied.")}</section>
    </div>`;
  }

  function renderTeacherStudents() {
    const sectionId = selection.studentSectionId || "";
    const rosterByStudent = new Map();
    const targetSections = sectionId
      ? teacherContext.sections.filter((section) => section.id === sectionId)
      : teacherContext.sections;
    targetSections.forEach((section) => {
      const label = sectionName(section);
      sectionStudents(section.id).forEach((student) => {
        const existing = rosterByStudent.get(student.studentUserId);
        if (existing) {
          if (!existing.assignedSections.includes(label)) existing.assignedSections.push(label);
        } else {
          rosterByStudent.set(student.studentUserId, { ...student, assignedSections: [label] });
        }
      });
    });
    const students = [...rosterByStudent.values()]
      .sort((left, right) => (left.profile?.full_name || "").localeCompare(right.profile?.full_name || ""));
    const studentRows = students.map((student) => {
      const record = student.record;
      const assignedClasses = student.assignedSections.join(", ");
      return `<tr class="searchable" data-searchable="${escapeAttr(`${student.profile?.full_name || ""} ${student.profile?.university_id || ""} ${teacherContext.programs.get(record?.program_id)?.name || ""} ${teacherContext.colleges.get(record?.college_id)?.name || ""} ${assignedClasses}`)}"><td data-label="Student"><strong>${escapeHTML(student.profile?.full_name || "Profile unavailable")}</strong><small>${escapeHTML(student.profile?.university_id || "ID not available")}</small></td><td data-label="Program">${escapeHTML(teacherContext.programs.get(record?.program_id)?.name || "—")}</td><td data-label="College">${escapeHTML(teacherContext.colleges.get(record?.college_id)?.name || "—")}</td><td data-label="Year">${record?.year_level ? `Year ${record.year_level}` : "—"}</td><td data-label="Enrollment">${statusBadge(student.enrollmentCourse.enrollment.status)}</td><td data-label="Assigned class">${escapeHTML(assignedClasses)}</td></tr>`;
    });
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-toolbar"><div><span class="eyebrow-small">ASSIGNED CLASS ROSTERS</span><h2>Students</h2></div><label class="role-filter-label">Class section<select data-role-change="student-section"><option value="">All my classes</option>${classOptions(sectionId)}</select></label></div>
      <p class="role-inline-note">Only students currently enrolled in one of your assigned sections are included. Contact details and unrelated records are not shown.</p>
      ${table(["Student", "Program", "College", "Year level", "Enrollment", "Assigned class"], studentRows, "Students in assigned classes")}</section></div>`;
  }

  function renderTeacherActivities() {
    const rowsHTML = teacherContext.events.map((event) => `<tr><td data-label="Activity"><strong>${escapeHTML(event.title)}</strong><small>${escapeHTML(event.category)}</small></td><td data-label="Starts">${escapeHTML(formatDate(event.starts_at))} · ${escapeHTML(formatTime(event.starts_at))}</td><td data-label="Ends">${escapeHTML(formatDate(event.ends_at))} · ${escapeHTML(formatTime(event.ends_at))}</td><td data-label="Location">${escapeHTML(event.location || "—")}</td><td data-label="Status">${statusBadge(event.status)}</td></tr>`);
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ACADEMIC CALENDAR</span><h2>Activities & exams</h2></div></div>${table(["Activity", "Starts", "Ends", "Location", "Status"], rowsHTML, "Published academic calendar events")}${teacherContext.events.length ? "" : '<p class="role-inline-note">No published activities or examinations are currently visible to this teacher account.</p>'}</section>`;
  }

  function renderTeacherAnnouncements() {
    const disabled = demoMode ? " disabled" : "";
    const announcementRows = teacherContext.announcements.map((announcement) => `<article class="role-announcement"><div><span class="eyebrow-small">${escapeHTML(sectionName(teacherContext.sections.find((section) => section.id === announcement.section_id) || {}))} · ${escapeHTML(announcement.status.toUpperCase())}</span><h3>${escapeHTML(announcement.title)}</h3><p>${escapeHTML(announcement.body)}</p></div><time>${escapeHTML(formatDate(announcement.created_at))}</time></article>`);
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">CLASS COMMUNICATION</span><h2>Post an announcement</h2></div></div>
      ${teacherContext.sections.length ? `<form class="role-form" id="teacher-announcement-form"><div class="role-form-grid"><label>Assigned class<select name="section_id" required${disabled}>${classOptions()}</select></label><label>Publication state<select name="status"${disabled}><option value="draft">Save draft</option><option value="published">Publish now</option></select></label><label class="role-form-full">Title<input name="title" maxlength="240" required${disabled}></label><label class="role-form-full">Message<textarea name="body" maxlength="5000" rows="4" required${disabled}></textarea></label></div><button class="button button-primary" type="submit"${disabled}>${demoMode ? "Preview is read-only" : "Save announcement"}</button><p class="role-inline-note">${demoMode ? "This teacher preview is fictional and cannot publish messages." : "Published messages are visible only to students enrolled in that class. Drafts are visible to you and authorized administrators."}</p></form>` : emptyState("No assigned classes", "Class announcements are available only for sections assigned to your account.")}</section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">YOUR CLASS POSTS</span><h2>Announcements</h2></div></div>${announcementRows.length ? `<div class="role-announcement-list">${announcementRows.join("")}</div>` : emptyState("No class announcements", "Create a draft or publish an update for one of your assigned sections.")}</section></div>`;
  }

  function renderTeacherProfile() {
    return `<div class="role-profile-grid"><article class="role-panel">${profileCard("Teacher profile", "Your verified portal identity.")}<dl class="role-definition-list"><dt>Name</dt><dd>${escapeHTML(profile.full_name || "—")}</dd><dt>University ID</dt><dd>${escapeHTML(profile.university_id || "—")}</dd><dt>Department</dt><dd>${escapeHTML(profile.department_name || "Not assigned")}</dd><dt>Role status</dt><dd>${statusBadge(profile.status)}</dd></dl></article>
      <article class="role-panel">${profileCard("Teaching assignments", "Class sections are assigned by an administrator.")}<p class="role-summary-number">${teacherContext.sections.length}</p><p>Assigned active sections</p><button class="button button-secondary" type="button" data-module="My classes">View my classes</button></article></div>`;
  }

  function profileCard(title, subtitle) {
    return `<div class="role-panel-heading"><div><span class="eyebrow-small">ACCOUNT PROFILE</span><h2>${escapeHTML(title)}</h2><p>${escapeHTML(subtitle)}</p></div></div>`;
  }

  function renderAccountSettings() {
    const grants = staffPermissions.map((grant) => `<li>${escapeHTML(grant.permission_code)}${grant.college_id ? " · scoped college" : " · global"}</li>`).join("");
    return `<div class="role-profile-grid"><article class="role-panel">${profileCard("Account settings", "Appearance and session controls are available across the portal.")}<p>Choose light or dark mode using the control in the top bar. Your preference is saved in this browser.</p><button class="button button-secondary" type="button" data-action="${demoMode ? "exit-demo-preview" : "sign-out"}">${demoMode ? "Exit demo preview" : "Sign out"}</button></article>
      <article class="role-panel">${profileCard("Access scope", demoMode ? "A fictional interface preview with no connection to university records." : "Sensitive records are enforced by Supabase row-level security.")}${activeRole === "teacher" ? `<p>${demoMode ? "Sample teaching assignments and student information are fictional. All preview data is read-only." : "Your class access is determined by sections where your authenticated profile is the assigned instructor. Attendance and assessment writes are restricted to those sections."}</p>` : grants ? `<ul class="role-permission-list">${grants}</ul>` : `<p>No administrative permissions are assigned. Ask an administrator to grant access to specific modules and, where appropriate, a college scope.</p>`}</article></div>`;
  }

  function hasTeacherContext() {
    return activeRole === "teacher" && teacherContext;
  }

  async function staffStudentRows() {
    return rows(
      client.from("bsu_portal_student_records").select("user_id,college_id,program_id,year_level,admission_year"),
      "Could not load authorized student records"
    );
  }

  async function staffProfiles(ids) {
    return ids.length
      ? rows(client.from("bsu_portal_profiles").select("id,full_name,university_id,role,status,department_name,office_name").in("id", ids), "Could not load authorized profiles")
      : [];
  }

  async function staffAcademicLookups(studentRecords) {
    const collegeIds = [...new Set(studentRecords.map((item) => item.college_id).filter(Boolean))];
    const programIds = [...new Set(studentRecords.map((item) => item.program_id).filter(Boolean))];
    const [colleges, programs] = await Promise.all([
      collegeIds.length ? rows(client.from("bsu_portal_colleges").select("id,name,code").in("id", collegeIds), "Could not load college names") : Promise.resolve([]),
      programIds.length ? rows(client.from("bsu_portal_programs").select("id,name,code").in("id", programIds), "Could not load program names") : Promise.resolve([])
    ]);
    return {
      colleges: new Map(colleges.map((item) => [item.id, item])),
      programs: new Map(programs.map((item) => [item.id, item]))
    };
  }

  async function renderStaffDashboard() {
    const permissions = staffPermissions.map((item) => item.permission_code);
    const statJobs = [];
    if (hasPermission("students.read")) statJobs.push(["Student records", client.from("bsu_portal_student_records").select("user_id", { count: "exact", head: true })]);
    if (hasPermission("enrollment.review")) statJobs.push(["Pending enrollment reviews", client.from("bsu_portal_enrollments").select("id", { count: "exact", head: true }).eq("status", "pending")]);
    if (hasPermission("documents.process")) statJobs.push(["Pending document requests", client.from("bsu_portal_document_requests").select("id", { count: "exact", head: true }).in("status", ["pending", "in_review"])]);
    if (hasPermission("academic_records.read")) statJobs.push(["Academic records", client.from("bsu_portal_grade_records").select("id", { count: "exact", head: true })]);
    if (hasPermission("finance.read")) statJobs.push(["Open assessments", client.from("bsu_portal_assessments").select("id", { count: "exact", head: true }).in("status", ["open", "partially_paid"])]);
    const [statistics, auditRows, activeTerms] = await Promise.all([
      Promise.all(statJobs.map(async ([label, query]) => [label, await countRows(query, `Could not load ${label.toLowerCase()}`)])),
      rows(client.from("bsu_portal_admin_audit_log").select("action,resource_table,occurred_at").order("occurred_at", { ascending: false }).limit(6), "Could not load administrative activity"),
      rows(client.from("bsu_portal_academic_terms").select("name,academic_year_id,status,starts_on").in("status", ["enrollment_open", "in_progress"]).order("starts_on", { ascending: false }).limit(1), "Could not load the active academic term")
    ]);
    const activeYear = activeTerms[0]
      ? await rows(client.from("bsu_portal_academic_years").select("label").eq("id", activeTerms[0].academic_year_id).limit(1), "Could not load the academic year for the active term")
      : await rows(client.from("bsu_portal_academic_years").select("label").eq("status", "active").order("starts_on", { ascending: false }).limit(1), "Could not load the active academic year");
    const yearLabel = activeYear[0]?.label || "Academic year not configured";
    const termLabelText = activeTerms[0]?.name || "Semester not configured";
    const statisticMarkup = statistics.length
      ? statistics.map(([label, value]) => `<article class="role-metric-card"><span class="role-metric-icon">${icon(label.includes("enrollment") ? "book" : label.includes("document") ? "file" : label.includes("assessment") ? "wallet" : "chart")}</span><span class="role-metric-label">${escapeHTML(label)}</span><strong>${value}</strong><small>Visible within your assigned access</small></article>`).join("")
      : `<article class="role-panel role-access-notice"><strong>No administrative permissions assigned</strong><p>Your role is verified, but no operational data is available until an administrator assigns permissions. No records are queried or exposed without a grant.</p><button class="button button-secondary" type="button" data-module="Staff profile">View profile</button></article>`;
    return `<div class="role-dashboard">
      <section class="role-welcome-row"><div><span class="eyebrow"><span class="eyebrow-line"></span> ${escapeHTML(profile.office_name || profile.department_name || "OFFICE NOT ASSIGNED")} · FACULTY &amp; STAFF</span><h1>Welcome, ${escapeHTML((profile.full_name || "Colleague").split(/\s+/)[0])}<span class="heading-period">.</span></h1><p>${escapeHTML(profile.full_name || "Staff account")} · ${escapeHTML(profile.office_name || profile.department_name || "Office not assigned")}</p></div>
        <div class="term-pill"><span class="term-dot"></span><span><small>${escapeHTML(yearLabel)}</small><strong>${escapeHTML(termLabelText)}</strong></span></div></section>
      ${statistics.length ? `<section class="role-metrics-grid" aria-label="Authorized administrative statistics">${statisticMarkup}</section>` : `<section class="role-metrics-grid">${statisticMarkup}</section>`}
      ${permissions.length ? `<section class="role-dashboard-grid"><article class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED MODULES</span><h2>Administrative workspace</h2></div></div><div class="role-shortcuts">${Object.keys(pageMap()).filter((name) => name !== "Dashboard" && name !== "Staff profile" && name !== "Account settings").map((name) => `<button class="role-shortcut" type="button" data-module="${escapeAttr(name)}">${icon(staffPageTemplates[name].icon)}<span><strong>${escapeHTML(name)}</strong><small>${escapeHTML(staffPageTemplates[name].description)}</small></span>${icon("chevron")}</button>`).join("") || "<p>No operational module access is assigned.</p>"}</div></article>
        <article class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUDIT TRAIL</span><h2>Recent administrative activity</h2></div></div>${auditRows.length ? `<div class="role-activity-list">${auditRows.map((item) => `<div class="role-activity-item"><span class="activity-marker activity-marker-green">${icon("check")}</span><span><strong>${escapeHTML(item.action)} · ${escapeHTML(item.resource_table.replace("bsu_portal_", ""))}</strong><small>Administrative record change</small></span><time>${escapeHTML(formatDate(item.occurred_at))}</time></div>`).join("")}</div>` : emptyState("No recorded activity", "Administrative changes are captured by the database audit triggers.")}</article></section>` : ""}
    </div>`;
  }

  async function renderStaffStudents() {
    const records = await staffStudentRows();
    const profiles = await staffProfiles(records.map((record) => record.user_id));
    const lookups = await staffAcademicLookups(records);
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const programOptions = [...lookups.programs.values()].map((item) => `<option value="${escapeAttr(item.id)}">${escapeHTML(item.name)}</option>`).join("");
    const collegeOptions = [...lookups.colleges.values()].map((item) => `<option value="${escapeAttr(item.id)}">${escapeHTML(item.name)}</option>`).join("");
    const rowsHTML = records.map((record) => {
      const student = profileById.get(record.user_id);
      return `<tr class="searchable" data-searchable="${escapeAttr(`${student?.full_name || ""} ${student?.university_id || ""} ${lookups.programs.get(record.program_id)?.name || ""} ${lookups.colleges.get(record.college_id)?.name || ""}`)}" data-college="${escapeAttr(record.college_id || "")}" data-program="${escapeAttr(record.program_id || "")}" data-year="${escapeAttr(record.year_level || "")}"><td data-label="Student"><strong>${escapeHTML(student?.full_name || "Profile unavailable")}</strong><small>${escapeHTML(student?.university_id || "ID not available")}</small></td><td data-label="Program">${escapeHTML(lookups.programs.get(record.program_id)?.name || "—")}</td><td data-label="College">${escapeHTML(lookups.colleges.get(record.college_id)?.name || "—")}</td><td data-label="Year level">${record.year_level ? `Year ${record.year_level}` : "—"}</td><td data-label="Status">${statusBadge(student?.status || "unknown")}</td></tr>`;
    });
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED STUDENT RECORDS</span><h2>Student management</h2></div><span class="role-count">${records.length} records</span></div>
      <div class="role-filter-row"><label class="role-filter-label">Program<select data-role-change="staff-program"><option value="">All authorized programs</option>${programOptions}</select></label><label class="role-filter-label">College<select data-role-change="staff-college"><option value="">All authorized colleges</option>${collegeOptions}</select></label><label class="role-filter-label">Year level<select data-role-change="staff-year"><option value="">All year levels</option>${[1,2,3,4,5,6,7,8,9,10,11,12].map((year) => `<option value="${year}">Year ${year}</option>`).join("")}</select></label><label class="role-filter-label">Search<input type="search" data-role-filter placeholder="Name, ID, or program"></label></div>
      <p class="role-inline-note">Results are restricted by your assigned permission and college scope. Only authorized academic profile fields are displayed.</p>${table(["Student", "Program", "College", "Year level", "Account status"], rowsHTML, "Authorized student records")}</section>`;
  }

  async function enrollmentRows() {
    return rows(client.from("bsu_portal_enrollments").select("id,student_user_id,term_id,status,submitted_at,reviewed_by,reviewed_at").order("submitted_at", { ascending: false }), "Could not load authorized enrollments");
  }

  async function termsForEnrollments(enrollments) {
    const termIds = [...new Set(enrollments.map((item) => item.term_id))];
    if (!termIds.length) return new Map();
    const terms = await rows(client.from("bsu_portal_academic_terms").select("id,name,academic_year_id,status").in("id", termIds), "Could not load enrollment terms");
    const yearIds = [...new Set(terms.map((item) => item.academic_year_id))];
    const years = yearIds.length ? await rows(client.from("bsu_portal_academic_years").select("id,label").in("id", yearIds), "Could not load academic years") : [];
    const yearById = new Map(years.map((item) => [item.id, item]));
    return new Map(terms.map((term) => [term.id, { ...term, year: yearById.get(term.academic_year_id) }]));
  }

  async function renderStaffEnrollments() {
    const enrollments = await enrollmentRows();
    const profiles = await staffProfiles([...new Set(enrollments.map((item) => item.student_user_id))]);
    const terms = await termsForEnrollments(enrollments);
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const enrollmentTableRows = enrollments.map((item) => {
      const student = profileById.get(item.student_user_id);
      const term = terms.get(item.term_id);
      return `<tr><td data-label="Student"><strong>${escapeHTML(student?.full_name || "Profile unavailable")}</strong><small>${escapeHTML(student?.university_id || "ID not available")}</small></td><td data-label="Term">${escapeHTML(term ? `${term.year?.label || "AY not configured"} · ${term.name}` : "Term unavailable")}</td><td data-label="Submitted">${escapeHTML(formatDate(item.submitted_at))}</td><td data-label="Status">${statusBadge(item.status)}</td><td data-label="Review">${item.status === "pending" ? `<form class="role-inline-action-form" data-role-form="enrollment-review"><input type="hidden" name="enrollment_id" value="${escapeAttr(item.id)}"><button class="button button-primary button-small" name="status" value="enrolled" type="submit">Approve</button><button class="button button-secondary button-small" name="status" value="rejected" type="submit">Reject</button></form>` : escapeHTML(item.reviewed_at ? formatDate(item.reviewed_at) : "—")}</td></tr>`;
    });
    return `<div class="role-page-stack"><section class="role-callout">${icon("file")}<span><strong>Review scope is limited.</strong> The existing enrollment schema contains a student, term, and status, but no submitted application answers or correction workflow. You can approve or reject pending records; returning an application for correction is not supported by the current schema.</span></section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ENROLLMENT WORKFLOW</span><h2>Enrollment management</h2></div><span class="role-count">${enrollments.filter((item) => item.status === "pending").length} pending</span></div>${table(["Student", "Term", "Submitted", "Status", "Review"], enrollmentTableRows, "Authorized enrollment applications")}</section></div>`;
  }

  async function renderStaffAcademicRecords() {
    const enrollments = await enrollmentRows();
    const profiles = await staffProfiles([...new Set(enrollments.map((item) => item.student_user_id))]);
    const terms = await termsForEnrollments(enrollments);
    const enrollmentIds = enrollments.map((item) => item.id);
    const enrollmentCourses = enrollmentIds.length
      ? await rows(client.from("bsu_portal_enrollment_courses").select("id,enrollment_id,section_id,status").in("enrollment_id", enrollmentIds), "Could not load authorized course records")
      : [];
    const sectionIds = [...new Set(enrollmentCourses.map((item) => item.section_id))];
    const [sections, grades] = await Promise.all([
      sectionIds.length ? rows(client.from("bsu_portal_course_sections").select("id,course_id,section_code").in("id", sectionIds), "Could not load course sections") : Promise.resolve([]),
      enrollmentCourses.length ? rows(client.from("bsu_portal_grade_records").select("enrollment_course_id,final_grade,status,posted_at").in("enrollment_course_id", enrollmentCourses.map((item) => item.id)), "Could not load authorized grades") : Promise.resolve([])
    ]);
    const courseIds = [...new Set(sections.map((item) => item.course_id))];
    const courses = courseIds.length ? await rows(client.from("bsu_portal_courses").select("id,code,title,units").in("id", courseIds), "Could not load course names") : [];
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const enrollmentById = new Map(enrollments.map((item) => [item.id, item]));
    const sectionById = new Map(sections.map((item) => [item.id, item]));
    const courseById = new Map(courses.map((item) => [item.id, item]));
    const gradeByCourse = new Map(grades.map((item) => [item.enrollment_course_id, item]));
    const academicRows = enrollmentCourses.map((item) => {
      const enrollment = enrollmentById.get(item.enrollment_id);
      const section = sectionById.get(item.section_id);
      const course = courseById.get(section?.course_id);
      const grade = gradeByCourse.get(item.id);
      return `<tr><td data-label="Student"><strong>${escapeHTML(profileById.get(enrollment?.student_user_id)?.full_name || "Profile unavailable")}</strong><small>${escapeHTML(profileById.get(enrollment?.student_user_id)?.university_id || "—")}</small></td><td data-label="Term">${escapeHTML(terms.get(enrollment?.term_id) ? `${terms.get(enrollment.term_id).year?.label || ""} ${terms.get(enrollment.term_id).name}` : "—")}</td><td data-label="Course">${escapeHTML(course?.code || "—")} · ${escapeHTML(course?.title || "")}</td><td data-label="Section">${escapeHTML(section?.section_code || "—")}</td><td data-label="Enrollment">${statusBadge(item.status)}</td><td data-label="Final grade">${grade?.final_grade ?? "—"}</td><td data-label="Grade status">${statusBadge(grade?.status || "not submitted")}</td></tr>`;
    });
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED ACADEMIC HISTORY</span><h2>Academic records</h2></div></div>
      <p class="role-inline-note">Only posted final grades stored in Supabase are shown. Assessment components and the official grade calculation remain separate; this view does not calculate or alter grades.</p>
      ${table(["Student", "Term", "Course", "Section", "Enrollment", "Final grade", "Grade status"], academicRows, "Authorized academic records")}</section>`;
  }

  async function renderStaffDocuments() {
    const requests = await rows(
      client.from("bsu_portal_document_requests").select("id,requester_user_id,document_type_id,reference_code,status,student_note,processing_note,submitted_at,processed_at").order("submitted_at", { ascending: false }),
      "Could not load authorized document requests"
    );
    const [profiles, types] = await Promise.all([
      staffProfiles([...new Set(requests.map((item) => item.requester_user_id))]),
      requests.length ? rows(client.from("bsu_portal_document_types").select("id,name,code,estimated_processing_days").in("id", [...new Set(requests.map((item) => item.document_type_id))]), "Could not load document types") : Promise.resolve([])
    ]);
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const typeById = new Map(types.map((item) => [item.id, item]));
    const requestRows = requests.map((item) => {
      const student = profileById.get(item.requester_user_id);
      const type = typeById.get(item.document_type_id);
      const actions = ["in_review", "ready", "rejected"].map((status) => `<button class="button ${status === "ready" ? "button-primary" : "button-secondary"} button-small" type="submit" name="status" value="${status}">${status.replace("_", " ")}</button>`).join("");
      const canProcess = ["pending", "in_review"].includes(item.status);
      return `<tr><td data-label="Request"><strong>${escapeHTML(type?.name || "Document")}</strong><small>${escapeHTML(item.reference_code)}</small></td><td data-label="Student">${escapeHTML(student?.full_name || "Profile unavailable")} · ${escapeHTML(student?.university_id || "—")}</td><td data-label="Submitted">${escapeHTML(formatDate(item.submitted_at))}</td><td data-label="Status">${statusBadge(item.status)}</td><td data-label="Notes">${escapeHTML(item.student_note || item.processing_note || "—")}</td><td data-label="Update">${canProcess ? `<form class="role-inline-action-form" data-role-form="document-status"><input type="hidden" name="request_id" value="${escapeAttr(item.id)}">${actions}</form>` : "—"}</td></tr>`;
    });
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED REGISTRAR / OFFICE QUEUE</span><h2>Document requests</h2></div><span class="role-count">${requests.filter((item) => ["pending", "in_review"].includes(item.status)).length} active</span></div>${table(["Request", "Student", "Submitted", "Status", "Notes", "Update"], requestRows, "Authorized document requests")}</section>`;
  }

  async function renderStaffDirectory() {
    const people = await rows(
      client.from("bsu_portal_profiles").select("id,full_name,university_id,role,status,department_name,office_name").in("role", ["teacher", "faculty_staff"]).eq("status", "active").order("full_name"),
      "Could not load the permitted staff directory"
    );
    const teacherIds = people.filter((item) => item.role === "teacher").map((item) => item.id);
    const assignments = teacherIds.length
      ? await rows(client.from("bsu_portal_course_sections").select("id,instructor_user_id,course_id,section_code,status").in("instructor_user_id", teacherIds), "Could not load faculty assignments")
      : [];
    const courseIds = [...new Set(assignments.map((item) => item.course_id))];
    const courses = courseIds.length ? await rows(client.from("bsu_portal_courses").select("id,code,title").in("id", courseIds), "Could not load faculty course assignments") : [];
    const courseById = new Map(courses.map((item) => [item.id, item]));
    const rowsHTML = people.map((person) => {
      const assigned = assignments.filter((item) => item.instructor_user_id === person.id)
        .map((item) => `${courseById.get(item.course_id)?.code || "Course"} · ${item.section_code}`).join(", ");
      return `<tr class="searchable" data-searchable="${escapeAttr(`${person.full_name} ${person.university_id} ${person.department_name} ${person.office_name} ${person.role}`)}"><td data-label="Name"><strong>${escapeHTML(person.full_name || "—")}</strong><small>${escapeHTML(person.university_id || "—")}</small></td><td data-label="Role">${person.role === "faculty_staff" ? "Faculty & Staff" : "Teacher"}</td><td data-label="Department / office">${escapeHTML(person.department_name || person.office_name || "Not assigned")}</td><td data-label="Recorded classes">${escapeHTML(assigned || "—")}</td></tr>`;
    });
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED DIRECTORY</span><h2>Faculty directory</h2></div></div><p class="role-inline-note">Directory access is read-only. Faculty assignments are managed by an administrator and are not changed here.</p>${table(["Name", "Role", "Department / office", "Recorded classes"], rowsHTML, "Authorized faculty and staff directory")}</section>`;
  }

  async function renderStaffAnnouncements() {
    const announcements = await rows(client.from("bsu_portal_announcements").select("id,category,title,summary,body,status,target_role,target_college_id,target_program_id,published_at,expires_at,created_by,created_at").order("created_at", { ascending: false }), "Could not load announcements in your permission scope");
    const announcementRows = announcements.map((item) => `<tr><td data-label="Announcement"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.category)}</small></td><td data-label="Audience">${escapeHTML(item.target_role || "All authorized roles")}</td><td data-label="Status">${statusBadge(item.status)}</td><td data-label="Published">${escapeHTML(formatDate(item.published_at))}</td><td data-label="Actions"><form class="role-inline-action-form" data-role-form="announcement-status"><input type="hidden" name="announcement_id" value="${escapeAttr(item.id)}"><input type="hidden" name="published_at" value="${escapeAttr(item.published_at || "")}"><button class="button button-secondary button-small" name="status" value="draft" type="submit">Draft</button><button class="button button-primary button-small" name="status" value="published" type="submit">Publish</button><button class="button button-secondary button-small" name="status" value="archived" type="submit">Archive</button></form></td></tr>`);
    const colleges = await rows(client.from("bsu_portal_colleges").select("id,name").eq("is_active", true).order("name"), "Could not load announcement audiences");
    const programs = await rows(client.from("bsu_portal_programs").select("id,name,college_id").eq("is_active", true).order("name"), "Could not load program audiences");
    const scopedColleges = colleges.filter((college) => hasPermissionForCollege("announcements.manage", college.id));
    const scopedPrograms = programs.filter((program) => hasPermissionForCollege("announcements.manage", program.college_id));
    const canCreateGlobal = hasPermissionForCollege("announcements.manage", null);
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">UNIVERSITY COMMUNICATIONS</span><h2>Create announcement</h2></div></div>
      <form class="role-form" id="staff-announcement-form"><div class="role-form-grid"><label>Category<input name="category" maxlength="80" required></label><label>Audience<select name="target_role"><option value="">All roles</option><option value="student">Students</option><option value="teacher">Teachers</option><option value="faculty_staff">Faculty &amp; Staff</option></select></label><label>College scope<select name="target_college_id"${canCreateGlobal ? "" : " required"}><option value="">${canCreateGlobal ? "Global audience" : "Select assigned college"}</option>${scopedColleges.map((item) => `<option value="${escapeAttr(item.id)}">${escapeHTML(item.name)}</option>`).join("")}</select></label><label>Program scope<select name="target_program_id"><option value="">All programs in scope</option>${scopedPrograms.map((item) => `<option value="${escapeAttr(item.id)}" data-college-id="${escapeAttr(item.college_id)}">${escapeHTML(item.name)}</option>`).join("")}</select></label><label class="role-form-full">Title<input name="title" maxlength="240" required></label><label class="role-form-full">Summary<textarea name="summary" maxlength="1000" rows="2" required></textarea></label><label class="role-form-full">Full message<textarea name="body" rows="4"></textarea></label><label>Publication state<select name="status"><option value="draft">Draft</option><option value="published">Publish now</option></select></label><label>Expires on<input name="expires_at" type="date"></label></div><button class="button button-primary" type="submit">Save announcement</button></form></section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">MANAGED ANNOUNCEMENTS</span><h2>Announcements</h2></div></div>${table(["Announcement", "Audience", "Status", "Published", "Actions"], announcementRows, "Announcements in assigned permission scope")}</section></div>`;
  }

  function hasPermissionForCollege(code, collegeId) {
    return activeRole === "admin" || staffPermissions.some((grant) => grant.permission_code === code && (!grant.college_id || grant.college_id === collegeId));
  }

  async function renderStaffCalendar() {
    const events = await rows(client.from("bsu_portal_calendar_events").select("id,category,title,description,location,starts_at,ends_at,status,target_role,target_college_id,created_by").order("starts_at", { ascending: false }).limit(100), "Could not load calendar events in your permission scope");
    const colleges = await rows(client.from("bsu_portal_colleges").select("id,name").eq("is_active", true).order("name"), "Could not load calendar audiences");
    const scopedColleges = colleges.filter((college) => hasPermissionForCollege("calendar.manage", college.id));
    const canCreateGlobal = hasPermissionForCollege("calendar.manage", null);
    const eventRows = events.map((item) => `<tr><td data-label="Event"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.category)}</small></td><td data-label="Date">${escapeHTML(formatDate(item.starts_at))}</td><td data-label="Time">${escapeHTML(formatTime(item.starts_at))}–${escapeHTML(formatTime(item.ends_at))}</td><td data-label="Audience">${escapeHTML(item.target_role || "All roles")}</td><td data-label="Status">${statusBadge(item.status)}</td><td data-label="Actions"><form class="role-inline-action-form" data-role-form="calendar-status"><input type="hidden" name="event_id" value="${escapeAttr(item.id)}"><button class="button button-primary button-small" name="status" value="published" type="submit">Publish</button><button class="button button-secondary button-small" name="status" value="cancelled" type="submit">Cancel</button></form></td></tr>`);
    return `<div class="role-page-stack"><section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">ACADEMIC CALENDAR</span><h2>Create an activity or examination</h2></div></div><form class="role-form" id="staff-calendar-form"><div class="role-form-grid"><label>Category<input name="category" maxlength="80" placeholder="Academic, Examination, Student affairs" required></label><label>Audience<select name="target_role"><option value="">All roles</option><option value="student">Students</option><option value="teacher">Teachers</option><option value="faculty_staff">Faculty &amp; Staff</option></select></label><label>College scope<select name="target_college_id"${canCreateGlobal ? "" : " required"}><option value="">${canCreateGlobal ? "Global audience" : "Select assigned college"}</option>${scopedColleges.map((item) => `<option value="${escapeAttr(item.id)}">${escapeHTML(item.name)}</option>`).join("")}</select></label><label class="role-form-full">Title<input name="title" maxlength="240" required></label><label class="role-form-full">Description<textarea name="description" rows="3"></textarea></label><label>Location<input name="location" maxlength="240"></label><label>Starts<input name="starts_at" type="datetime-local" required></label><label>Ends<input name="ends_at" type="datetime-local" required></label><label>Initial status<select name="status"><option value="draft">Draft</option><option value="scheduled">Schedule / publish</option></select></label></div><button class="button button-primary" type="submit">Save calendar event</button></form></section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">MANAGED EVENTS</span><h2>Activities & exams</h2></div></div>${table(["Event", "Date", "Time", "Audience", "Status", "Actions"], eventRows, "Calendar events in assigned permission scope")}</section></div>`;
  }

  async function renderStaffFinance() {
    const assessments = await rows(
      client.from("bsu_portal_assessments").select("id,enrollment_id,status,due_at,created_at").order("created_at", { ascending: false }),
      "Could not load authorized assessments"
    );
    const assessmentIds = assessments.map((item) => item.id);
    const enrollmentIds = [...new Set(assessments.map((item) => item.enrollment_id))];
    const [items, payments, enrollments] = await Promise.all([
      assessmentIds.length ? rows(client.from("bsu_portal_assessment_items").select("assessment_id,description,amount").in("assessment_id", assessmentIds), "Could not load authorized assessment items") : Promise.resolve([]),
      assessmentIds.length ? rows(client.from("bsu_portal_payment_transactions").select("assessment_id,reference_code,payment_method,amount,status,paid_at").in("assessment_id", assessmentIds).order("created_at", { ascending: false }), "Could not load authorized payment records") : Promise.resolve([]),
      enrollmentIds.length ? rows(client.from("bsu_portal_enrollments").select("id,student_user_id,term_id").in("id", enrollmentIds), "Could not load finance account owners") : Promise.resolve([])
    ]);
    const profiles = await staffProfiles([...new Set(enrollments.map((item) => item.student_user_id))]);
    const profileById = new Map(profiles.map((item) => [item.id, item]));
    const enrollmentById = new Map(enrollments.map((item) => [item.id, item]));
    const itemTotals = new Map();
    items.forEach((item) => itemTotals.set(item.assessment_id, (itemTotals.get(item.assessment_id) || 0) + Number(item.amount)));
    const paymentTotals = new Map();
    payments.filter((item) => item.status === "posted").forEach((item) => paymentTotals.set(item.assessment_id, (paymentTotals.get(item.assessment_id) || 0) + Number(item.amount)));
    const financeRows = assessments.map((assessment) => {
      const student = profileById.get(enrollmentById.get(assessment.enrollment_id)?.student_user_id);
      const total = itemTotals.get(assessment.id) || 0;
      const paid = paymentTotals.get(assessment.id) || 0;
      return `<tr><td data-label="Student">${escapeHTML(student?.full_name || "Profile unavailable")} · ${escapeHTML(student?.university_id || "—")}</td><td data-label="Assessment">${escapeHTML(assessment.id.slice(0, 8))}</td><td data-label="Total">${escapeHTML(total.toFixed(2))}</td><td data-label="Posted payments">${escapeHTML(paid.toFixed(2))}</td><td data-label="Outstanding">${escapeHTML(Math.max(0, total - paid).toFixed(2))}</td><td data-label="Status">${statusBadge(assessment.status)}</td><td data-label="Due">${escapeHTML(formatDate(assessment.due_at))}</td></tr>`;
    });
    const transactionRows = payments.map((payment) => `<tr><td data-label="Reference">${escapeHTML(payment.reference_code)}</td><td data-label="Student">${escapeHTML(profileById.get(enrollmentById.get(assessments.find((item) => item.id === payment.assessment_id)?.enrollment_id)?.student_user_id)?.university_id || "—")}</td><td data-label="Amount">${escapeHTML(Number(payment.amount).toFixed(2))}</td><td data-label="Method">${escapeHTML(payment.payment_method.replaceAll("_", " "))}</td><td data-label="Status">${statusBadge(payment.status)}</td><td data-label="Date">${escapeHTML(formatDate(payment.paid_at))}</td></tr>`);
    return `<div class="role-page-stack"><section class="role-callout">${icon("wallet")}<span><strong>Read-only finance view.</strong> This workspace never creates payment transactions or changes balances. Values are calculated only as assessment item totals minus posted transactions.</span></section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED ASSESSMENTS</span><h2>Assessment balances</h2></div></div>${table(["Student", "Assessment", "Assessment total", "Posted payments", "Outstanding", "Status", "Due"], financeRows, "Authorized financial assessment records")}</section>
      <section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">TRANSACTION HISTORY</span><h2>Payment records</h2></div></div>${table(["Reference", "Student ID", "Amount", "Method", "Status", "Date"], transactionRows, "Authorized payment transaction history")}</section></div>`;
  }

  async function renderStaffReports() {
    const reportCounts = [];
    if (hasPermission("students.read")) reportCounts.push(["Student records", countRows(client.from("bsu_portal_student_records").select("user_id", { count: "exact", head: true }), "Could not count student records")]);
    if (hasPermission("enrollment.review")) reportCounts.push(["Pending enrollments", countRows(client.from("bsu_portal_enrollments").select("id", { count: "exact", head: true }).eq("status", "pending"), "Could not count pending enrollments")]);
    if (hasPermission("documents.process")) reportCounts.push(["Open document requests", countRows(client.from("bsu_portal_document_requests").select("id", { count: "exact", head: true }).in("status", ["pending", "in_review"]), "Could not count document requests")]);
    if (hasPermission("academic_records.read")) reportCounts.push(["Grade records", countRows(client.from("bsu_portal_grade_records").select("id", { count: "exact", head: true }), "Could not count academic records")]);
    const results = await Promise.all(reportCounts.map(async ([label, result]) => [label, await result]));
    return `<section class="role-panel"><div class="role-panel-heading"><div><span class="eyebrow-small">AUTHORIZED REPORTS</span><h2>Reports</h2></div></div><p class="role-inline-note">Counts reflect only records allowed by Supabase RLS and your assigned permission scope. No official totals are estimated from hidden data.</p>
      ${results.length ? `<div class="role-report-grid">${results.map(([label, count]) => `<article class="role-detail-card"><small>${escapeHTML(label.toUpperCase())}</small><strong>${count}</strong><span>Visible records</span></article>`).join("")}</div>` : emptyState("No reporting permission", "An administrator must grant reports.read and the module-specific data permissions.")}</section>`;
  }

  function renderStaffProfile() {
    const grants = staffPermissions.map((grant) => `<tr><td data-label="Permission">${escapeHTML(grant.permission_code)}</td><td data-label="Scope">${escapeHTML(grant.college_id ? "College-scoped" : "Global")}</td><td data-label="Assigned">${escapeHTML(formatDate(grant.created_at))}</td></tr>`);
    return `<div class="role-profile-grid"><article class="role-panel">${profileCard("Staff profile", "Verified identity information used for access control.")}<dl class="role-definition-list"><dt>Name</dt><dd>${escapeHTML(profile.full_name || "—")}</dd><dt>University ID</dt><dd>${escapeHTML(profile.university_id || "—")}</dd><dt>Office</dt><dd>${escapeHTML(profile.office_name || "Not assigned")}</dd><dt>Department</dt><dd>${escapeHTML(profile.department_name || "Not assigned")}</dd><dt>Role status</dt><dd>${statusBadge(profile.status)}</dd></dl></article>
      <article class="role-panel">${profileCard("Assigned permissions", "Access is granted by an administrator and enforced by Supabase RLS.")}${grants.length ? table(["Permission", "Scope", "Assigned"], grants, "Staff permissions") : emptyState("No permissions assigned", "Your dashboard remains read-only until permissions are assigned.")}</article></div>`;
  }

  async function handleSubmit(event, toast, rerender) {
    if (activeRole === "student") return false;
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return false;
    if (demoMode) {
      event.preventDefault();
      toast("The teacher preview is read-only. No records were changed.");
      return true;
    }
    const formData = new FormData(form);
    try {
      if (form.id === "teacher-attendance-form") {
        event.preventDefault();
        const sectionId = String(formData.get("section_id"));
        const meetingId = String(formData.get("class_meeting_id"));
        const sessionDate = String(formData.get("session_date"));
        const selectedMeeting = teacherContext.meetings.find((item) => item.id === meetingId && item.section_id === sectionId);
        if (!selectedMeeting) throw new Error("Choose a valid class session for this section.");
        if (sessionDate > manilaDateValue()) {
          throw new Error("Attendance date cannot be in the future (Asia/Manila).");
        }
        if (isoWeekdayForDateString(sessionDate) !== selectedMeeting.weekday) {
          throw new Error(`Attendance date must fall on ${weekdays[selectedMeeting.weekday - 1]} to match the selected class session.`);
        }
        const attendanceRows = [...form.querySelectorAll("select[name^='attendance:']")]
          .filter((select) => select.value)
          .map((select) => ({
            section_id: sectionId,
            student_user_id: select.name.slice("attendance:".length),
            class_meeting_id: meetingId,
            session_date: sessionDate,
            status: select.value
          }));
        if (!attendanceRows.length) throw new Error("Mark at least one student before saving attendance.");
        const { error } = await client.from("bsu_portal_attendance_records").upsert(attendanceRows, {
          onConflict: "section_id,student_user_id,class_meeting_id,session_date"
        });
        if (error) throw error;
        teacherContext = await loadTeacherContext();
        toast("Attendance records saved for your assigned class.");
        await rerender();
        return true;
      }
      if (form.id === "teacher-assessment-form") {
        event.preventDefault();
        const values = Object.fromEntries(formData.entries());
        const payload = {
          section_id: values.section_id,
          title: values.title.trim(),
          category: values.category.trim(),
          max_points: Number(values.max_points),
          due_at: values.due_at ? new Date(`${values.due_at}T23:59:00+08:00`).toISOString() : null,
          created_by: profile.id
        };
        const { error } = await client.from("bsu_portal_section_assessments").insert(payload);
        if (error) throw error;
        teacherContext = await loadTeacherContext();
        selection.gradeSectionId = payload.section_id;
        selection.gradeAssessmentId = "";
        toast("Assessment created. No grade formula or total has been applied.");
        await rerender();
        return true;
      }
      if (form.id === "teacher-scores-form") {
        event.preventDefault();
        const assessmentId = selection.gradeAssessmentId || teacherContext.assessments.find((item) => item.section_id === selection.gradeSectionId)?.id;
        if (!assessmentId) throw new Error("Choose an assessment before entering scores.");
        const scores = [...form.querySelectorAll("input[name^='score:']")]
          .filter((input) => input.value !== "")
          .map((input) => ({
            assessment_id: assessmentId,
            enrollment_course_id: input.name.slice("score:".length),
            earned_points: Number(input.value)
          }));
        if (!scores.length) throw new Error("Enter at least one raw score before saving.");
        const { error } = await client.from("bsu_portal_assessment_scores").upsert(scores, { onConflict: "assessment_id,enrollment_course_id" });
        if (error) throw error;
        teacherContext = await loadTeacherContext();
        toast("Raw assessment scores saved. No totals or final grades were calculated.");
        await rerender();
        return true;
      }
      if (form.id === "teacher-announcement-form") {
        event.preventDefault();
        const values = Object.fromEntries(formData.entries());
        const isPublished = values.status === "published";
        const { error } = await client.from("bsu_portal_class_announcements").insert({
          section_id: values.section_id,
          title: values.title.trim(),
          body: values.body.trim(),
          status: values.status,
          created_by: profile.id,
          published_at: isPublished ? new Date().toISOString() : null
        });
        if (error) throw error;
        teacherContext = await loadTeacherContext();
        toast(isPublished ? "Class announcement published to enrolled students." : "Announcement saved as a draft.");
        await rerender();
        return true;
      }
      if (form.matches('[data-role-form="enrollment-review"]')) {
        event.preventDefault();
        const submitter = event.submitter;
        const status = submitter?.value;
        if (!["enrolled", "rejected"].includes(status)) throw new Error("Choose an enrollment review action.");
        const { error } = await client.from("bsu_portal_enrollments")
          .update({ status, reviewed_by: profile.id, reviewed_at: new Date().toISOString() })
          .eq("id", formData.get("enrollment_id"))
          .eq("status", "pending");
        if (error) throw error;
        toast(`Enrollment ${status === "enrolled" ? "approved" : "rejected"}.`);
        await rerender();
        return true;
      }
      if (form.matches('[data-role-form="document-status"]')) {
        event.preventDefault();
        const status = event.submitter?.value;
        if (!["in_review", "ready", "rejected"].includes(status)) throw new Error("Choose a supported document status.");
        const { error } = await client.from("bsu_portal_document_requests").update({
          status,
          processed_by: profile.id,
          processed_at: new Date().toISOString()
        }).eq("id", formData.get("request_id"));
        if (error) throw error;
        toast(`Document request updated to ${status.replace("_", " ")}.`);
        await rerender();
        return true;
      }
      if (form.id === "staff-announcement-form") {
        event.preventDefault();
        const values = Object.fromEntries(formData.entries());
        const selectedProgram = form.querySelector('[name="target_program_id"]')?.selectedOptions[0];
        const programCollegeId = selectedProgram?.dataset.collegeId || "";
        if (values.target_college_id && programCollegeId && values.target_college_id !== programCollegeId) {
          throw new Error("The selected program does not belong to the selected college.");
        }
        const targetCollegeId = values.target_college_id || programCollegeId || null;
        const publishedAt = values.status === "published" ? new Date().toISOString() : null;
        const { error } = await client.from("bsu_portal_announcements").insert({
          category: values.category.trim(),
          title: values.title.trim(),
          summary: values.summary.trim(),
          body: values.body.trim() || null,
          status: values.status,
          target_role: values.target_role || null,
          target_college_id: targetCollegeId,
          target_program_id: values.target_program_id || null,
          published_at: publishedAt,
          expires_at: values.expires_at ? new Date(`${values.expires_at}T23:59:00`).toISOString() : null,
          created_by: profile.id
        });
        if (error) throw error;
        toast(values.status === "published" ? "Announcement published." : "Announcement saved as a draft.");
        await rerender();
        return true;
      }
      if (form.matches('[data-role-form="announcement-status"]')) {
        event.preventDefault();
        const status = event.submitter?.value;
        if (!["draft", "published", "archived"].includes(status)) throw new Error("Choose a supported announcement status.");
        const existingPublishedAt = String(formData.get("published_at") || "").trim();
        const payload = status === "published"
          ? { status, published_at: existingPublishedAt || new Date().toISOString() }
          : { status };
        const { error } = await client.from("bsu_portal_announcements")
          .update(payload)
          .eq("id", formData.get("announcement_id"));
        if (error) throw error;
        toast(`Announcement ${status}.`);
        await rerender();
        return true;
      }
      if (form.id === "staff-calendar-form") {
        event.preventDefault();
        const values = Object.fromEntries(formData.entries());
        if (new Date(values.ends_at) <= new Date(values.starts_at)) throw new Error("The event end time must be after its start time.");
        const { error } = await client.from("bsu_portal_calendar_events").insert({
          category: values.category.trim(),
          title: values.title.trim(),
          description: values.description.trim() || null,
          location: values.location.trim() || null,
          starts_at: new Date(values.starts_at).toISOString(),
          ends_at: new Date(values.ends_at).toISOString(),
          status: values.status,
          target_role: values.target_role || null,
          target_college_id: values.target_college_id || null,
          created_by: profile.id
        });
        if (error) throw error;
        toast("Academic calendar event saved.");
        await rerender();
        return true;
      }
      if (form.matches('[data-role-form="calendar-status"]')) {
        event.preventDefault();
        const status = event.submitter?.value;
        if (!["published", "cancelled"].includes(status)) throw new Error("Choose a supported calendar status.");
        const { error } = await client.from("bsu_portal_calendar_events").update({ status }).eq("id", formData.get("event_id"));
        if (error) throw error;
        toast(`Calendar event ${status}.`);
        await rerender();
        return true;
      }
    } catch (error) {
      console.error("Role dashboard action failed.", error);
      toast(`Action failed: ${error.message}`);
      return true;
    }
    return false;
  }

  function handleClick(event) {
    if (!activeRole) return false;
    const sectionAction = event.target.closest("[data-select-section]");
    if (sectionAction) {
      const sectionId = sectionAction.dataset.selectSection;
      if (sectionAction.dataset.module === "Attendance") {
        selection.attendanceSectionId = sectionId;
        selection.attendanceMeetingId = sectionAction.dataset.selectMeeting || "";
      } else {
        selection.studentSectionId = sectionId;
      }
    }
    return false;
  }

  function applyRoleFilterInput(filter) {
    if (!filter) return false;
    const collegeRows = document.querySelectorAll("#module-content tr[data-college], .role-dashboard tr[data-college]");
    if (collegeRows.length) {
      applyStaffFilters();
      return true;
    }
    const query = filter.value.trim().toLocaleLowerCase();
    document.querySelectorAll("#module-content .searchable, .role-dashboard .searchable").forEach((row) => {
      row.hidden = Boolean(query && !(row.dataset.searchable || "").toLocaleLowerCase().includes(query));
    });
    return true;
  }

  function handleInput(event) {
    if (!activeRole) return false;
    const filter = event.target.closest("[data-role-filter]");
    return applyRoleFilterInput(filter);
  }

  function handleChange(event, rerender) {
    if (!activeRole) return false;
    const control = event.target.closest("[data-role-change]");
    if (!control) {
      const filter = event.target.closest("[data-role-filter]");
      return applyRoleFilterInput(filter);
    }
    const roleChange = control.dataset.roleChange;
    if (roleChange === "attendance-section") {
      selection.attendanceSectionId = control.value;
      selection.attendanceMeetingId = "";
      void rerender();
    } else if (roleChange === "attendance-meeting") {
      selection.attendanceMeetingId = control.value;
      void rerender();
    } else if (roleChange === "attendance-date") {
      selection.attendanceDate = control.value;
      void rerender();
    } else if (roleChange === "grade-section") {
      selection.gradeSectionId = control.value;
      selection.gradeAssessmentId = "";
      void rerender();
    } else if (roleChange === "grade-assessment") {
      selection.gradeAssessmentId = control.value;
      void rerender();
    } else if (roleChange === "student-section") {
      selection.studentSectionId = control.value;
      void rerender();
    } else if (roleChange === "schedule-section") {
      selection.scheduleSectionId = control.value;
      void rerender();
    } else if (roleChange === "staff-program" || roleChange === "staff-college" || roleChange === "staff-year") {
      applyStaffFilters();
    }
    return true;
  }

  function applyStaffFilters() {
    const program = document.querySelector('[data-role-change="staff-program"]')?.value || "";
    const college = document.querySelector('[data-role-change="staff-college"]')?.value || "";
    const year = document.querySelector('[data-role-change="staff-year"]')?.value || "";
    const query = document.querySelector("[data-role-filter]")?.value.trim().toLocaleLowerCase() || "";
    document.querySelectorAll("#module-content tr[data-college], .role-dashboard tr[data-college]").forEach((row) => {
      row.hidden = Boolean(
        (program && row.dataset.program !== program)
        || (college && row.dataset.college !== college)
        || (year && row.dataset.year !== year)
        || (query && !(row.dataset.searchable || "").toLocaleLowerCase().includes(query))
      );
    });
  }

  function showError(error) {
    console.error("Role dashboard could not render.", error);
    return `<section class="role-panel role-error-panel" role="alert"><strong>Dashboard data could not be loaded.</strong><p>${escapeHTML(error.message)}</p><p>Access remains controlled by Supabase RLS. Check the role-dashboard migration and assigned permissions before retrying.</p></section>`;
  }

  function currentRole() {
    return activeRole;
  }

  function clear() {
    client = null;
    profile = null;
    activeRole = null;
    demoMode = false;
    teacherContext = null;
    staffPermissions = [];
    currentModule = "Dashboard";
  }

  window.BSUPortalRoleDashboards = Object.freeze({
    initialize,
    initializeTeacherDemo,
    pageMap,
    navigationGroups,
    setupRoleShell,
    resetStudentShell,
    render,
    handleSubmit,
    handleClick,
    handleInput,
    handleChange,
    showError,
    currentRole,
    clear
  });
})();
