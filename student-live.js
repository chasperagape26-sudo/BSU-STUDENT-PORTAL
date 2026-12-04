(() => {
  const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const attendanceRecordLimit = 100;
  const validAttendanceStatuses = ["present", "absent", "late"];
  const defaultPreferences = [
    {
      id: "email-notices",
      label: "Email announcements",
      detail: "Receive campus and university news by email.",
      defaultEnabled: true
    },
    {
      id: "academic-reminders",
      label: "Academic reminders",
      detail: "Enrollment, class, and academic deadline reminders.",
      defaultEnabled: true
    },
    {
      id: "payment-notices",
      label: "Account activity notices",
      detail: "Notifications for assessment and payment updates.",
      defaultEnabled: false
    }
  ];

  async function runQuery(query, label) {
    const { data, error } = await query;
    if (error) throw new Error(`${label}: ${error.message}`);
    return data;
  }

  function formatDateLabel(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    }).format(date);
  }

  function formatDateOnlyLabel(value) {
    if (!value) return "—";
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return String(value);
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    }).format(date);
  }

  function formatTimeLabel(value) {
    if (!value) return "—";
    const [hour, minute] = String(value).slice(0, 5).split(":").map(Number);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return String(value);
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function initialsFor(name) {
    const letters = String(name || "Student")
      .trim()
      .split(/\s+/)
      .map((part) => part[0] || "")
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return letters || "BS";
  }

  function firstNameFor(name) {
    return String(name || "Student").trim().split(/\s+/)[0] || "Student";
  }

  function formatYearLevel(yearLevel) {
    const labels = {
      1: "First Year",
      2: "Second Year",
      3: "Third Year",
      4: "Fourth Year",
      5: "Fifth Year"
    };
    if (!yearLevel) return "Year level not assigned";
    return labels[yearLevel] || `Year ${yearLevel}`;
  }

  function formatEnrollmentStatus(status) {
    const labels = {
      pending: "Pending review",
      enrolled: "Enrolled",
      rejected: "Rejected",
      withdrawn: "Withdrawn",
      completed: "Completed"
    };
    return labels[status] || "No active enrollment";
  }

  function formatGradeStatus(status) {
    const labels = {
      ongoing: "Ongoing",
      posted: "Posted",
      incomplete: "Incomplete",
      withdrawn: "Withdrawn"
    };
    return labels[status] || "Ongoing";
  }

  function formatRequirementStatus(status) {
    const labels = {
      pending: "Pending",
      submitted: "Submitted",
      complete: "Complete",
      rejected: "Rejected",
      waived: "Waived"
    };
    return labels[status] || "Pending";
  }

  function formatDocumentStatus(status) {
    const labels = {
      pending: "Pending",
      in_review: "In review",
      ready: "Ready for pickup",
      rejected: "Rejected",
      cancelled: "Cancelled"
    };
    return labels[status] || status || "Pending";
  }

  function formatPaymentStatus(status) {
    const labels = {
      pending: "Pending",
      posted: "Posted",
      failed: "Failed",
      refunded: "Refunded",
      voided: "Voided"
    };
    return labels[status] || status || "Pending";
  }

  function formatPaymentMethod(method) {
    const labels = {
      cash: "Cash",
      bank_transfer: "Bank transfer",
      online: "Online payment",
      scholarship: "Scholarship",
      adjustment: "Adjustment",
      other: "Other"
    };
    return labels[method] || method || "Payment";
  }

  function isStudentFacingAnnouncement(item, role, collegeId, programId) {
    if (item.target_role && item.target_role !== role) return false;
    if (item.target_college_id && item.target_college_id !== collegeId) return false;
    if (item.target_program_id && item.target_program_id !== programId) return false;
    return true;
  }

  async function load(client, profile, authUser = null) {
    if (!client || !profile?.id) {
      throw new Error("A verified Supabase session and profile are required.");
    }
    const userId = profile.id;
    let userEmail = authUser?.email || "";
    if (!userEmail) {
      const { data: userData, error } = await client.auth.getUser();
      if (error) throw new Error(`Could not load authenticated student details: ${error.message}`);
      userEmail = userData?.user?.email || "";
    }

    const [
      studentRecord,
      enrollments,
      studentRequirements,
      announcements,
      calendarEvents,
      services,
      documentTypes,
      documentRequests,
      notifications,
      notificationPreferences,
      activityEvents,
      attendanceRows
    ] = await Promise.all([
      runQuery(
        client.from("bsu_portal_student_records")
          .select("user_id,college_id,program_id,year_level,admission_year,phone,address,updated_at")
          .eq("user_id", userId)
          .maybeSingle(),
        "Could not load student record"
      ),
      runQuery(
        client.from("bsu_portal_enrollments")
          .select("id,student_user_id,term_id,status,submitted_at,reviewed_at")
          .eq("student_user_id", userId)
          .order("submitted_at", { ascending: false }),
        "Could not load enrollments"
      ),
      runQuery(
        client.from("bsu_portal_student_requirements")
          .select("id,student_user_id,requirement_type_id,term_id,status,due_at,student_note,verified_at,created_at")
          .eq("student_user_id", userId)
          .order("created_at", { ascending: true }),
        "Could not load student requirements"
      ),
      runQuery(
        client.from("bsu_portal_announcements")
          .select("id,category,title,summary,body,action_url,status,target_role,target_college_id,target_program_id,published_at,expires_at,created_at")
          .in("status", ["scheduled", "published"])
          .order("published_at", { ascending: false })
          .limit(30),
        "Could not load announcements"
      ),
      runQuery(
        client.from("bsu_portal_calendar_events")
          .select("id,category,title,description,location,starts_at,ends_at,status,target_role,target_college_id,target_program_id")
          .in("status", ["scheduled", "published"])
          .order("starts_at", { ascending: true })
          .limit(30),
        "Could not load calendar events"
      ),
      runQuery(
        client.from("bsu_portal_services")
          .select("id,name,description,contact,action_label,action_url,sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("name", { ascending: true }),
        "Could not load campus services"
      ),
      runQuery(
        client.from("bsu_portal_document_types")
          .select("id,code,name,description,estimated_processing_days")
          .eq("is_active", true)
          .order("name", { ascending: true }),
        "Could not load document types"
      ),
      runQuery(
        client.from("bsu_portal_document_requests")
          .select("id,requester_user_id,document_type_id,reference_code,status,student_note,processing_note,submitted_at,updated_at,processed_at")
          .eq("requester_user_id", userId)
          .order("submitted_at", { ascending: false }),
        "Could not load document requests"
      ),
      runQuery(
        client.from("bsu_portal_notifications")
          .select("id,recipient_user_id,category,title,detail,action_path,read_at,created_at")
          .eq("recipient_user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        "Could not load notifications"
      ),
      runQuery(
        client.from("bsu_portal_notification_preferences")
          .select("user_id,preference_key,enabled,updated_at")
          .eq("user_id", userId),
        "Could not load notification preferences"
      ),
      runQuery(
        client.from("bsu_portal_activity_events")
          .select("id,user_id,event_type,title,detail,occurred_at")
          .eq("user_id", userId)
          .order("occurred_at", { ascending: false })
          .limit(20),
        "Could not load activity history"
      ),
      runQuery(
        client.from("bsu_portal_attendance_records")
          .select("id,section_id,student_user_id,class_meeting_id,session_date,status,created_at")
          .eq("student_user_id", userId)
          .in("status", validAttendanceStatuses)
          .order("session_date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(attendanceRecordLimit),
        "Could not load attendance history"
      )
    ]);

    const enrollmentIds = enrollments.map((item) => item.id);
    const termIds = [...new Set([
      ...enrollments.map((item) => item.term_id),
      ...studentRequirements.map((item) => item.term_id)
    ].filter(Boolean))];
    const requirementTypeIds = [...new Set(studentRequirements.map((item) => item.requirement_type_id).filter(Boolean))];

    const [
      collegeRow,
      programRow,
      termRows,
      requirementTypeRows,
      enrollmentCourseRows,
      assessmentRows
    ] = await Promise.all([
      studentRecord?.college_id
        ? runQuery(client.from("bsu_portal_colleges").select("id,code,name").eq("id", studentRecord.college_id).maybeSingle(), "Could not load college")
        : Promise.resolve(null),
      studentRecord?.program_id
        ? runQuery(client.from("bsu_portal_programs").select("id,code,name,degree_level").eq("id", studentRecord.program_id).maybeSingle(), "Could not load program")
        : Promise.resolve(null),
      termIds.length
        ? runQuery(client.from("bsu_portal_academic_terms").select("id,academic_year_id,name,starts_on,ends_on,status").in("id", termIds), "Could not load academic terms")
        : Promise.resolve([]),
      requirementTypeIds.length
        ? runQuery(client.from("bsu_portal_requirement_types").select("id,code,name,description").in("id", requirementTypeIds), "Could not load requirement types")
        : Promise.resolve([]),
      enrollmentIds.length
        ? runQuery(client.from("bsu_portal_enrollment_courses").select("id,enrollment_id,section_id,status").in("enrollment_id", enrollmentIds), "Could not load enrolled courses")
        : Promise.resolve([]),
      enrollmentIds.length
        ? runQuery(client.from("bsu_portal_assessments").select("id,enrollment_id,due_at,status,student_note,created_at").in("enrollment_id", enrollmentIds).order("created_at", { ascending: false }), "Could not load assessments")
        : Promise.resolve([])
    ]);

    const yearIds = [...new Set(termRows.map((item) => item.academic_year_id).filter(Boolean))];
    const sectionIds = [...new Set(enrollmentCourseRows.map((item) => item.section_id).filter(Boolean))];
    const enrollmentCourseIds = enrollmentCourseRows.map((item) => item.id);
    const assessmentIds = assessmentRows.map((item) => item.id);

    const [
      academicYearRows,
      sectionRows,
      meetingRows,
      gradeRows,
      assessmentItemRows,
      paymentRows,
      sectionAssessmentRows,
      classAnnouncementRows
    ] = await Promise.all([
      yearIds.length
        ? runQuery(client.from("bsu_portal_academic_years").select("id,label,starts_on,ends_on,status").in("id", yearIds), "Could not load academic years")
        : Promise.resolve([]),
      sectionIds.length
        ? runQuery(client.from("bsu_portal_course_sections").select("id,term_id,course_id,instructor_user_id,section_code,room,capacity,status").in("id", sectionIds), "Could not load course sections")
        : Promise.resolve([]),
      sectionIds.length
        ? runQuery(client.from("bsu_portal_class_meetings").select("id,section_id,weekday,starts_at,ends_at,room").in("section_id", sectionIds).order("weekday").order("starts_at"), "Could not load class meetings")
        : Promise.resolve([]),
      enrollmentCourseIds.length
        ? runQuery(client.from("bsu_portal_grade_records").select("id,enrollment_course_id,final_grade,status,remarks,posted_at").in("enrollment_course_id", enrollmentCourseIds), "Could not load grade records")
        : Promise.resolve([]),
      assessmentIds.length
        ? runQuery(client.from("bsu_portal_assessment_items").select("id,assessment_id,category,description,amount").in("assessment_id", assessmentIds).order("created_at", { ascending: true }), "Could not load assessment items")
        : Promise.resolve([]),
      assessmentIds.length
        ? runQuery(client.from("bsu_portal_payment_transactions").select("id,assessment_id,reference_code,payment_method,amount,status,paid_at,created_at").in("assessment_id", assessmentIds).order("created_at", { ascending: false }), "Could not load payment transactions")
        : Promise.resolve([]),
      sectionIds.length
        ? runQuery(client.from("bsu_portal_section_assessments").select("id,section_id,title,category,max_points,due_at").in("section_id", sectionIds).order("due_at", { ascending: true }), "Could not load course assessments")
        : Promise.resolve([]),
      sectionIds.length
        ? runQuery(client.from("bsu_portal_class_announcements").select("id,section_id,title,body,status,published_at,created_at").in("section_id", sectionIds).eq("status", "published").order("published_at", { ascending: false }), "Could not load class announcements")
        : Promise.resolve([])
    ]);

    const courseIds = [...new Set(sectionRows.map((item) => item.course_id).filter(Boolean))];
    const sectionAssessmentIds = sectionAssessmentRows.map((item) => item.id);
    const [courseRows, scoreRows] = await Promise.all([
      courseIds.length
        ? runQuery(client.from("bsu_portal_courses").select("id,code,title,units").in("id", courseIds), "Could not load courses")
        : Promise.resolve([]),
      sectionAssessmentIds.length && enrollmentCourseIds.length
        ? runQuery(
          client.from("bsu_portal_assessment_scores")
            .select("id,assessment_id,enrollment_course_id,earned_points")
            .in("assessment_id", sectionAssessmentIds)
            .in("enrollment_course_id", enrollmentCourseIds),
          "Could not load assessment scores"
        )
        : Promise.resolve([])
    ]);

    const yearById = new Map(academicYearRows.map((item) => [item.id, item]));
    const termById = new Map(termRows.map((term) => [term.id, { ...term, year: yearById.get(term.academic_year_id) || null }]));
    const sectionById = new Map(sectionRows.map((item) => [item.id, item]));
    const courseById = new Map(courseRows.map((item) => [item.id, item]));
    const gradeByEnrollmentCourse = new Map(gradeRows.map((item) => [item.enrollment_course_id, item]));
    const reqTypeById = new Map(requirementTypeRows.map((item) => [item.id, item]));
    const docTypeById = new Map(documentTypes.map((item) => [item.id, item]));

    // Determine primary/current enrollment (active enrolled/pending in latest term)
    const sortedEnrollments = [...enrollments].sort((left, right) => {
      const leftTermStart = termById.get(left.term_id)?.starts_on || "";
      const rightTermStart = termById.get(right.term_id)?.starts_on || "";
      return rightTermStart.localeCompare(leftTermStart) || right.submitted_at.localeCompare(left.submitted_at);
    });
    const currentEnrollment = sortedEnrollments.find((item) => ["enrolled", "pending"].includes(item.status))
      || null;
    const currentTerm = currentEnrollment ? termById.get(currentEnrollment.term_id) || null : null;

    const meetingsBySection = new Map();
    meetingRows.forEach((meeting) => {
      if (!meetingsBySection.has(meeting.section_id)) meetingsBySection.set(meeting.section_id, []);
      meetingsBySection.get(meeting.section_id).push(meeting);
    });
    const meetingById = new Map(meetingRows.map((meeting) => [meeting.id, meeting]));

    const validAttendanceRows = attendanceRows.filter((item) => validAttendanceStatuses.includes(item.status));
    const attendanceHistory = validAttendanceRows.map((item) => {
      const section = sectionById.get(item.section_id);
      const course = courseById.get(section?.course_id);
      const meeting = meetingById.get(item.class_meeting_id);
      const room = meeting?.room || section?.room || "";
      const sessionParts = meeting
        ? [
          weekdayNames[meeting.weekday - 1],
          `${formatTimeLabel(meeting.starts_at)}–${formatTimeLabel(meeting.ends_at)}`,
          room
        ].filter(Boolean)
        : [];
      return {
        id: item.id,
        date: formatDateOnlyLabel(item.session_date),
        course: course ? [course.code, course.title].filter(Boolean).join(" · ") : "Course details unavailable",
        section: section?.section_code || "",
        session: sessionParts.join(" · ") || "Session details unavailable",
        status: item.status
      };
    });

    const courses = currentEnrollment
      ? enrollmentCourseRows
        .filter((ec) => ec.enrollment_id === currentEnrollment.id && ec.status === "registered")
        .map((ec) => {
          const section = sectionById.get(ec.section_id);
          const course = courseById.get(section?.course_id);
          const meetings = meetingsBySection.get(ec.section_id) || [];
          const primaryMeeting = meetings[0] || null;
          const days = [...new Set(meetings.map((m) => weekdayNames[m.weekday - 1]).filter(Boolean))];
          return {
            enrollmentCourseId: ec.id,
            sectionId: ec.section_id,
            sectionCode: section?.section_code || "",
            enrollmentCourseStatus: ec.status,
            code: course?.code || "Course",
            title: course?.title || "Untitled course",
            units: Number(course?.units || 0),
            instructor: section?.instructor_user_id ? "Assigned Instructor" : "TBA",
            room: primaryMeeting?.room || section?.room || "TBA",
            days,
            start: primaryMeeting ? formatTimeLabel(primaryMeeting.starts_at) : "TBA",
            end: primaryMeeting ? formatTimeLabel(primaryMeeting.ends_at) : "TBA",
            meetings: meetings.map((m) => ({
              day: weekdayNames[m.weekday - 1] || "TBA",
              weekday: m.weekday,
              start: formatTimeLabel(m.starts_at),
              end: formatTimeLabel(m.ends_at),
              room: m.room || section?.room || "TBA"
            }))
          };
        })
      : [];

    const upcomingClasses = courses
      .flatMap((course) => course.meetings.map((meeting) => ({
        weekday: meeting.weekday,
        day: meeting.day,
        date: currentTerm?.name || "Current term",
        time: meeting.start === "TBA" ? "TBA" : `${meeting.start}–${meeting.end}`,
        start: meeting.start,
        code: course.code,
        name: course.title,
        room: meeting.room,
        instructor: course.instructor
      })))
      .sort((a, b) => a.weekday - b.weekday)
      .slice(0, 4);

    const semesters = sortedEnrollments.map((enrollment) => {
      const term = termById.get(enrollment.term_id);
      const termCourses = enrollmentCourseRows.filter((ec) => ec.enrollment_id === enrollment.id && ec.status === "registered");
      const grades = termCourses.map((ec) => {
        const section = sectionById.get(ec.section_id);
        const course = courseById.get(section?.course_id);
        const gradeRecord = gradeByEnrollmentCourse.get(ec.id);
        return {
          code: course?.code || "Course",
          title: course?.title || "Untitled course",
          units: Number(course?.units || 0),
          grade: gradeRecord?.final_grade !== null && gradeRecord?.final_grade !== undefined
            ? Number(gradeRecord.final_grade).toFixed(2)
            : formatGradeStatus(gradeRecord?.status || "ongoing"),
          status: formatGradeStatus(gradeRecord?.status || "ongoing"),
          remarks: gradeRecord?.remarks || ""
        };
      });
      const units = grades.reduce((sum, item) => sum + item.units, 0);
      const isCompleted = enrollment.status === "completed" || term?.status === "completed";
      return {
        id: enrollment.id,
        label: term ? `${term.name}, AY ${term.year?.label || "—"}` : "Academic Term",
        status: isCompleted ? "Completed" : (enrollment.status === "enrolled" ? "In progress" : formatEnrollmentStatus(enrollment.status)),
        gwa: "—",
        units,
        grades
      };
    });

    const filteredRequirements = currentEnrollment
      ? studentRequirements.filter((req) => !req.term_id || req.term_id === currentEnrollment.term_id)
      : studentRequirements;
    const requirements = filteredRequirements.map((req) => {
      const type = reqTypeById.get(req.requirement_type_id);
      const formattedStatus = formatRequirementStatus(req.status);
      return {
        id: req.id,
        title: type?.name || "Requirement",
        status: formattedStatus,
        due: req.verified_at
          ? `Verified ${formatDateLabel(req.verified_at)}`
          : (req.due_at ? `Due ${formatDateLabel(req.due_at)}` : "No due date"),
        note: req.student_note || ""
      };
    });

    const currentAssessment = currentEnrollment
      ? assessmentRows.find((a) => a.enrollment_id === currentEnrollment.id) || null
      : null;
    const currentFees = currentAssessment
      ? assessmentItemRows
        .filter((item) => item.assessment_id === currentAssessment.id)
        .map((item) => ({
          item: item.description ? `${item.category}: ${item.description}` : item.category,
          amount: Number(item.amount || 0)
        }))
      : [];
    const currentPayments = currentAssessment
      ? paymentRows
        .filter((payment) => payment.assessment_id === currentAssessment.id)
        .map((payment) => ({
          reference: payment.reference_code,
          date: formatDateLabel(payment.paid_at || payment.created_at),
          method: formatPaymentMethod(payment.payment_method),
          amount: Number(payment.amount || 0),
          status: formatPaymentStatus(payment.status)
        }))
      : [];
    const totalAssessed = currentFees.reduce((sum, fee) => sum + fee.amount, 0);
    const totalPaid = currentAssessment
      ? paymentRows
        .filter((payment) => payment.assessment_id === currentAssessment.id && payment.status === "posted")
        .reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
      : 0;
    const outstandingBalance = Math.max(0, totalAssessed - totalPaid);

    const mergedAnnouncements = [
      ...announcements
        .filter((item) => isStudentFacingAnnouncement(item, profile.role, studentRecord?.college_id || null, studentRecord?.program_id || null))
        .map((item) => ({
          category: item.category,
          date: formatDateLabel(item.published_at || item.created_at),
          title: item.title,
          description: item.summary || item.body || "",
          url: item.action_url || "",
          isClassAnnouncement: false
        })),
      ...classAnnouncementRows.map((item) => {
        const section = sectionById.get(item.section_id);
        const course = courseById.get(section?.course_id);
        return {
          category: course?.code ? `${course.code} · Class notice` : "Class notice",
          date: formatDateLabel(item.published_at || item.created_at),
          title: item.title,
          description: item.body || "",
          url: "",
          isClassAnnouncement: true
        };
      })
    ];

    const activities = calendarEvents
      .filter((item) => isStudentFacingAnnouncement(item, profile.role, studentRecord?.college_id || null, studentRecord?.program_id || null))
      .map((item) => ({
        category: item.category,
        date: formatDateLabel(item.starts_at),
        title: item.title,
        detail: [item.location, `${formatDateLabel(item.starts_at)}`].filter(Boolean).join(" · "),
        status: item.status === "scheduled" ? "Upcoming" : "Published"
      }));

    const mappedDocumentRequests = documentRequests.map((req) => {
      const docType = docTypeById.get(req.document_type_id);
      return {
        id: req.id,
        reference: req.reference_code,
        document: docType?.name || "Requested document",
        submitted: formatDateLabel(req.submitted_at),
        status: formatDocumentStatus(req.status),
        rawStatus: req.status,
        eta: req.processing_note || (docType?.estimated_processing_days != null ? `Est. ${docType.estimated_processing_days} working days` : "Registrar processing")
      };
    });

    const mappedNotifications = notifications.map((item) => ({
      id: item.id,
      category: item.category,
      title: item.title,
      detail: item.detail,
      date: formatDateLabel(item.created_at),
      unread: !item.read_at
    }));

    const prefByKey = new Map(notificationPreferences.map((item) => [item.preference_key, item]));
    const preferences = defaultPreferences.map((pref) => {
      const row = prefByKey.get(pref.id);
      return {
        id: pref.id,
        label: pref.label,
        detail: pref.detail,
        enabled: row ? Boolean(row.enabled) : pref.defaultEnabled,
        hasRow: Boolean(row)
      };
    });

    const scoreByAssessmentAndCourse = new Map(
      scoreRows.map((score) => [`${score.assessment_id}:${score.enrollment_course_id}`, score])
    );
    const enrollmentCourseBySection = new Map(
      enrollmentCourseRows
        .filter((ec) => !currentEnrollment || ec.enrollment_id === currentEnrollment.id)
        .map((ec) => [ec.section_id, ec])
    );
    const rawAssessments = sectionAssessmentRows.map((item) => {
      const section = sectionById.get(item.section_id);
      const course = courseById.get(section?.course_id);
      const ec = enrollmentCourseBySection.get(item.section_id);
      const score = ec ? scoreByAssessmentAndCourse.get(`${item.id}:${ec.id}`) : null;
      return {
        courseCode: course?.code || "Course",
        title: item.title,
        category: item.category,
        maxPoints: item.max_points,
        earnedPoints: score ? score.earned_points : null,
        dueDate: item.due_at ? formatDateLabel(item.due_at) : "—"
      };
    });

    const completedCoursesCount = enrollmentCourseRows.filter((ec) => {
      const grade = gradeByEnrollmentCourse.get(ec.id);
      return grade?.status === "posted";
    }).length;
    const unitsEnrolled = courses.reduce((sum, item) => sum + item.units, 0);

    return {
      mode: "live",
      userId,
      hasStudentRecord: Boolean(studentRecord),
      hasEnrollment: Boolean(currentEnrollment),
      hasAssessment: Boolean(currentAssessment),
      student: {
        name: profile.full_name || "Portal Student",
        firstName: firstNameFor(profile.full_name),
        initials: initialsFor(profile.full_name),
        id: profile.university_id || "Pending ID",
        program: programRow?.name || "Program not assigned",
        college: collegeRow?.name || "College not assigned",
        yearLevel: formatYearLevel(studentRecord?.year_level),
        academicYear: currentTerm?.year?.label || "Not configured",
        semester: currentTerm?.name || "No active term",
        email: userEmail || "Not available",
        phone: studentRecord?.phone || "",
        address: studentRecord?.address || "",
        status: currentEnrollment ? formatEnrollmentStatus(currentEnrollment.status) : "No active enrollment",
        rawEnrollmentStatus: currentEnrollment?.status || "",
        previousGwa: "—"
      },
      dashboard: {
        unitsEnrolled,
        coursesCompleted: completedCoursesCount,
        gwa: "—",
        balance: outstandingBalance,
        upcomingClasses,
        activities: activityEvents.map((ev) => ({
          icon: "file",
          title: ev.title,
          description: ev.detail || ev.event_type,
          date: formatDateLabel(ev.occurred_at)
        })),
        requirements
      },
      courses,
      requirements,
      semesters,
      assessment: {
        total: totalAssessed,
        paid: totalPaid,
        balance: outstandingBalance,
        status: currentAssessment?.status || "",
        fees: currentFees,
        payments: currentPayments
      },
      announcements: mergedAnnouncements,
      activities,
      services: services.map((service) => ({
        name: service.name,
        description: service.description,
        contact: service.contact || "Benguet State University",
        action: service.action_label || (service.action_url ? "Open resource" : ""),
        actionUrl: service.action_url || ""
      })),
      documentTypes: documentTypes.map((dt) => ({
        id: dt.id,
        code: dt.code,
        name: dt.name,
        description: dt.description || "",
        days: dt.estimated_processing_days
      })),
      documentRequests: mappedDocumentRequests,
      notifications: mappedNotifications,
      rawAssessments,
      attendanceSummary: {
        total: validAttendanceRows.length,
        present: validAttendanceRows.filter((item) => item.status === "present").length,
        late: validAttendanceRows.filter((item) => item.status === "late").length,
        absent: validAttendanceRows.filter((item) => item.status === "absent").length,
        percentage: validAttendanceRows.length
          ? Math.round(validAttendanceRows.filter((item) => item.status === "present").length / validAttendanceRows.length * 1000) / 10
          : null,
        recordLimit: attendanceRecordLimit
      },
      attendanceHistory,
      settings: {
        preferences
      }
    };
  }

  async function updateContactDetails(client, userId, { phone, address }) {
    const { data: updatedRecord, error } = await client
      .from("bsu_portal_student_records")
      .update({
        phone: phone.trim() || null,
        address: address.trim() || null
      })
      .eq("user_id", userId)
      .select("user_id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!updatedRecord) throw new Error("No linked student record was updated.");
  }

  async function submitDocumentRequest(client, userId, { documentTypeId, studentNote }) {
    const { data: inserted, error } = await client
      .from("bsu_portal_document_requests")
      .insert({
        requester_user_id: userId,
        document_type_id: documentTypeId,
        student_note: studentNote.trim() || null
      })
      .select("id,reference_code,status,submitted_at,processing_note")
      .single();
    if (error) throw new Error(error.message);
    return inserted;
  }

  async function markNotificationRead(client, userId, notificationId) {
    const { error } = await client
      .from("bsu_portal_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", notificationId)
      .eq("recipient_user_id", userId);
    if (error) throw new Error(error.message);
  }

  async function markAllNotificationsRead(client, userId) {
    const { error } = await client
      .from("bsu_portal_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_user_id", userId)
      .is("read_at", null);
    if (error) throw new Error(error.message);
  }

  async function saveNotificationPreference(client, userId, preference) {
    if (preference.hasRow) {
      const { error } = await client
        .from("bsu_portal_notification_preferences")
        .update({ enabled: preference.enabled })
        .eq("user_id", userId)
        .eq("preference_key", preference.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await client
        .from("bsu_portal_notification_preferences")
        .insert({
          user_id: userId,
          preference_key: preference.id,
          enabled: preference.enabled
        });
      if (error) throw new Error(error.message);
      preference.hasRow = true;
    }
  }

  window.BSUPortalStudentLive = Object.freeze({
    load,
    updateContactDetails,
    submitDocumentRequest,
    markNotificationRead,
    markAllNotificationsRead,
    saveNotificationPreference,
    formatDateLabel,
    formatDocumentStatus
  });
})();
