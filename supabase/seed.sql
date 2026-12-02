-- Fictional public demo dataset; generated from the former demo-data.js source.
-- This only seeds a portal profile for the existing demo Auth account; it does not create an Auth user or password.
do $bsu_profile_seed$
declare
  student_auth_id constant uuid := '85275a6a-2006-478d-b3b0-fd6327c03680';
begin
  if exists (select 1 from auth.users where id = student_auth_id) then
    insert into public.bsu_portal_profiles (id, full_name, university_id, role, status)
    values (student_auth_id, 'Alexandra Mae Santos', 'DEMO-2026-001', 'student', 'active')
    on conflict (id) do update
      set full_name = excluded.full_name,
          university_id = excluded.university_id,
          updated_at = now();
  else
    raise notice 'Skipping demo profile seed: Auth user % does not exist in this Supabase project.', student_auth_id;
  end if;
end
$bsu_profile_seed$;

-- A second fictional account; the Auth user is invited separately and its password is set through Supabase Auth.
do $bsu_second_profile_seed$
declare
  student_auth_id constant uuid := 'bfcc75fb-9ac3-43a5-93a4-f88c024db377';
begin
  if exists (select 1 from auth.users where id = student_auth_id) then
    insert into public.bsu_portal_profiles (id, full_name, university_id, role, status)
    values (student_auth_id, 'Mikaela Rose Dizon', 'DEMO-2026-002', 'student', 'active')
    on conflict (id) do update
      set full_name = excluded.full_name,
          university_id = excluded.university_id,
          role = excluded.role,
          status = excluded.status,
          updated_at = now();
  else
    raise notice 'Skipping second demo profile seed: Auth user % does not exist in this Supabase project.', student_auth_id;
  end if;
end
$bsu_second_profile_seed$;

insert into public.bsu_portal_demo_datasets (dataset_key, payload, is_active, updated_at)
values ('student-portal', $bsu_demo${"student":{"name":"Alexandra Mae Santos","firstName":"Alexandra","initials":"AS","id":"DEMO-2026-001","program":"BS Information Technology","college":"College of Information Sciences","yearLevel":"Third Year","academicYear":"2026–2027","semester":"First Semester","email":"alexandra.santos@example.com","phone":"+63 917 555 0142","address":"La Trinidad, Benguet","status":"Fully enrolled","previousGwa":"1.82"},"dashboard":{"unitsEnrolled":18,"coursesCompleted":24,"gwa":"1.82","balance":7350,"upcomingClasses":[{"day":"Monday","date":"November 30","time":"8:00–9:30 AM","code":"IT 311","name":"Advanced Database Management","room":"CIS 204"},{"day":"Monday","date":"November 30","time":"10:00–11:30 AM","code":"IT 312","name":"Web Systems and Technologies","room":"CIS Lab 2"},{"day":"Tuesday","date":"December 1","time":"1:00–2:30 PM","code":"IT 313","name":"Information Assurance and Security","room":"CIS 301"}],"activities":[{"icon":"check","title":"Enrollment confirmed","description":"First Semester, AY 2026–2027","date":"Nov 24"},{"icon":"file","title":"Certificate of enrollment requested","description":"Request DEMO-DR-1042 · Processing","date":"Nov 22"},{"icon":"bell","title":"Read college orientation announcement","description":"College of Information Sciences","date":"Nov 20"}],"requirements":[{"title":"Student ID validation","status":"Complete","due":"Verified Nov 20"},{"title":"Medical clearance","status":"Complete","due":"Verified Nov 21"},{"title":"Library clearance","status":"Pending","due":"Due Dec 4"}]},"courses":[{"code":"IT 311","title":"Advanced Database Management","units":3,"instructor":"Prof. Mateo Villanueva","room":"CIS 204","days":["Monday","Wednesday"],"start":"8:00 AM","end":"9:30 AM"},{"code":"IT 312","title":"Web Systems and Technologies","units":3,"instructor":"Engr. Bianca Reyes","room":"CIS Lab 2","days":["Monday","Thursday"],"start":"10:00 AM","end":"11:30 AM"},{"code":"IT 313","title":"Information Assurance and Security","units":3,"instructor":"Prof. Daniel F. Ramos","room":"CIS 301","days":["Tuesday","Friday"],"start":"1:00 PM","end":"2:30 PM"},{"code":"IT 314","title":"Systems Analysis and Design","units":3,"instructor":"Prof. Lourdes B. Dizon","room":"CIS 205","days":["Tuesday","Thursday"],"start":"8:00 AM","end":"9:30 AM"},{"code":"IT 315","title":"Human-Computer Interaction","units":3,"instructor":"Engr. Carlo Mendoza","room":"CIS Lab 1","days":["Wednesday","Friday"],"start":"10:00 AM","end":"11:30 AM"},{"code":"GE 305","title":"Ethics in the Digital Age","units":3,"instructor":"Dr. Elena P. Flores","room":"CAS 108","days":["Monday","Wednesday"],"start":"2:00 PM","end":"3:30 PM"}],"requirements":[{"title":"Student ID validation","status":"Complete","due":"Nov 20, 2026"},{"title":"Medical clearance","status":"Complete","due":"Nov 21, 2026"},{"title":"Advising endorsement","status":"Complete","due":"Nov 22, 2026"},{"title":"Library clearance","status":"Pending","due":"Dec 4, 2026"}],"semesters":[{"id":"2026-first","label":"First Semester, AY 2026–2027","status":"In progress","gwa":"â€”","units":18,"grades":[{"code":"IT 311","title":"Advanced Database Management","units":3,"grade":"In progress","status":"Ongoing"},{"code":"IT 312","title":"Web Systems and Technologies","units":3,"grade":"In progress","status":"Ongoing"},{"code":"IT 313","title":"Information Assurance and Security","units":3,"grade":"In progress","status":"Ongoing"},{"code":"IT 314","title":"Systems Analysis and Design","units":3,"grade":"In progress","status":"Ongoing"},{"code":"IT 315","title":"Human-Computer Interaction","units":3,"grade":"In progress","status":"Ongoing"},{"code":"GE 305","title":"Ethics in the Digital Age","units":3,"grade":"In progress","status":"Ongoing"}]},{"id":"2026-second","label":"Second Semester, AY 2025–2026","status":"Completed","gwa":"1.82","units":21,"grades":[{"code":"IT 221","title":"Data Structures and Algorithms","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 222","title":"Networking Fundamentals","units":3,"grade":"1.50","status":"Passed"},{"code":"IT 223","title":"Object-Oriented Programming","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 224","title":"Operating Systems","units":3,"grade":"2.00","status":"Passed"},{"code":"MATH 210","title":"Discrete Mathematics","units":3,"grade":"2.00","status":"Passed"},{"code":"GE 208","title":"The Contemporary World","units":3,"grade":"1.75","status":"Passed"},{"code":"PE 4","title":"Team Sports","units":3,"grade":"1.75","status":"Passed"}]},{"id":"2025-first","label":"First Semester, AY 2025–2026","status":"Completed","gwa":"1.90","units":21,"grades":[{"code":"IT 211","title":"Database Management Systems","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 212","title":"Software Engineering","units":3,"grade":"2.00","status":"Passed"},{"code":"IT 213","title":"Computer Networks","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 214","title":"Information Management","units":3,"grade":"2.00","status":"Passed"},{"code":"STAT 201","title":"Probability and Statistics","units":3,"grade":"1.75","status":"Passed"},{"code":"GE 207","title":"Science, Technology and Society","units":3,"grade":"2.00","status":"Passed"},{"code":"PE 3","title":"Individual and Dual Sports","units":3,"grade":"1.75","status":"Passed"}]},{"id":"2024-second","label":"Second Semester, AY 2024–2025","status":"Completed","gwa":"1.88","units":15,"grades":[{"code":"IT 121","title":"Computer Programming 2","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 122","title":"Discrete Structures","units":3,"grade":"2.00","status":"Passed"},{"code":"IT 123","title":"Computer Architecture and Organization","units":3,"grade":"1.75","status":"Passed"},{"code":"GE 102","title":"Readings in Philippine History","units":3,"grade":"1.75","status":"Passed"},{"code":"PE 2","title":"Physical Activities Toward Health and Fitness","units":3,"grade":"1.50","status":"Passed"}]},{"id":"2024-first","label":"First Semester, AY 2024–2025","status":"Completed","gwa":"1.95","units":15,"grades":[{"code":"IT 101","title":"Introduction to Computing","units":3,"grade":"1.75","status":"Passed"},{"code":"IT 102","title":"Computer Programming 1","units":3,"grade":"2.00","status":"Passed"},{"code":"MATH 101","title":"College Algebra","units":3,"grade":"2.25","status":"Passed"},{"code":"GE 101","title":"Purposive Communication","units":3,"grade":"1.75","status":"Passed"},{"code":"PE 1","title":"Movement Competency Training","units":3,"grade":"2.00","status":"Passed"}]}],"assessment":{"total":16350,"paid":9000,"balance":7350,"fees":[{"item":"Tuition (18 units)","amount":9000},{"item":"Laboratory fees","amount":3200},{"item":"Registration and technology fee","amount":1400},{"item":"Library and learning resources","amount":650},{"item":"Medical and student services","amount":600},{"item":"Miscellaneous fees","amount":1500}],"payments":[{"reference":"DEMO-PAY-09241","date":"Nov 24, 2026","method":"Demo cashier payment","amount":6000,"status":"Posted"},{"reference":"DEMO-PAY-08716","date":"Nov 20, 2026","method":"Demo online payment","amount":3000,"status":"Posted"}]},"announcements":[{"category":"University news","date":"Nov 24, 2026","title":"BSU GAD conducts seminar on gender-based violence","description":"A campus seminar focused on awareness, prevention, and building a safer university community.","url":"https://bsu.edu.ph/bsu-gad-conducts-seminar-on-gender-based-violence/"},{"category":"University news","date":"Nov 20, 2026","title":"QSU–Cabarroguis visits BSU for academic program benchmarking","description":"The visiting delegation met with BSU faculty to discuss academic programs and institutional practices.","url":"https://bsu.edu.ph/qsu-cabarroguis-visits-bsu-for-academic-program-benchmarking/"},{"category":"University news","date":"Nov 18, 2026","title":"UPAO leads BSU brand book workshop","description":"The University Public Affairs Office led a workshop on the proposed Benguet State University Brand Book.","url":"https://bsu.edu.ph/upao-leads-bsu-brandbook-workshop/"},{"category":"Student affairs · demo","date":"Nov 17, 2026","title":"College student research forum registration","description":"Demonstration notice: student presenters may register for the college research forum by December 2.","url":""},{"category":"Academic · demo","date":"Nov 14, 2026","title":"Library extended study hours","description":"Demonstration notice: the main library will offer extended study hours during the examination period.","url":""}],"activities":[{"category":"Academic","date":"Dec 2, 2026","title":"College research forum","detail":"CIS Auditorium · 9:00 AM","status":"Upcoming"},{"category":"Student affairs","date":"Dec 4, 2026","title":"Library clearance deadline","detail":"Complete clearance through the library office","status":"Reminder"},{"category":"Academic","date":"Dec 7, 2026","title":"First semester midterm assessment week","detail":"Check course announcements for room assignments","status":"Upcoming"}],"services":[{"name":"Registrar\u0027s Office","description":"Enrollment verification, academic records, and official student documents.","contact":"registrar@bsu.edu.ph","action":"Request a document"},{"name":"University Library","description":"Library access, research support, learning resources, and clearance assistance.","contact":"Main Library · La Trinidad","action":"View library clearance"},{"name":"Guidance and Counseling","description":"Confidential student guidance, counseling, and wellbeing support.","contact":"Student Services Center","action":"Request an appointment"},{"name":"Medical and Dental Clinic","description":"Student health services, medical clearance, and clinic information.","contact":"University Health Services","action":"View health services"},{"name":"Scholarship and Financial Aid","description":"Information about scholarship opportunities and financial assistance.","contact":"Student Affairs Office","action":"Explore financial aid"},{"name":"Information and Communications Technology","description":"Student account access and campus technology support.","contact":"ICT Services · demo listing","action":"Request ICT support"}],"documentRequests":[{"reference":"DEMO-DR-1042","document":"Certificate of Enrollment","submitted":"Nov 22, 2026","status":"Processing","eta":"Estimated Dec 1"},{"reference":"DEMO-DR-0986","document":"Copy of Grades","submitted":"Oct 18, 2026","status":"Ready for pickup","eta":"Registrar\u0027s Office"}],"notifications":[{"id":"n1","category":"Enrollment","title":"Enrollment confirmed","detail":"First Semester, AY 2026–2027 · 18 units","date":"Nov 24, 2026","unread":true},{"id":"n2","category":"Documents","title":"Document request received","detail":"Certificate of Enrollment · DEMO-DR-1042","date":"Nov 22, 2026","unread":true},{"id":"n3","category":"Student affairs","title":"College research forum registration","detail":"Registration closes on December 2.","date":"Nov 20, 2026","unread":false},{"id":"n4","category":"Finance","title":"Payment posted","detail":"Demo payment of PHP 6,000.00 was recorded.","date":"Nov 20, 2026","unread":false}],"settings":{"preferences":[{"id":"email-notices","label":"Email announcements","detail":"Receive campus and university news by email.","enabled":true},{"id":"academic-reminders","label":"Academic reminders","detail":"Enrollment, class, and academic deadline reminders.","enabled":true},{"id":"payment-notices","label":"Account activity notices","detail":"Notifications for assessment and payment updates.","enabled":false}]}}$bsu_demo$::jsonb, true, now())
on conflict (dataset_key) do update
set payload = excluded.payload, is_active = true, updated_at = now();

insert into public.bsu_portal_demo_datasets (dataset_key, payload, is_active, updated_at)
select
  'student-portal-demo-2026-002',
  payload
    || jsonb_build_object(
      'student',
      payload->'student' || jsonb_build_object(
        'name', 'Mikaela Rose Dizon',
        'firstName', 'Mikaela',
        'initials', 'MD',
        'id', 'DEMO-2026-002',
        'email', 'mikaela.dizon@example.com',
        'phone', '+63 917 555 0184',
        'address', 'La Trinidad, Benguet',
        'previousGwa', '1.74'
      ),
      'dashboard',
      payload->'dashboard' || jsonb_build_object(
        'coursesCompleted', 28,
        'gwa', '1.74'
      ),
      'semesters',
      jsonb_set(payload->'semesters', '{1,gwa}', '"1.74"'::jsonb)
    ),
  true,
  now()
from public.bsu_portal_demo_datasets
where dataset_key = 'student-portal'
on conflict (dataset_key) do update
set payload = excluded.payload, is_active = true, updated_at = now();
