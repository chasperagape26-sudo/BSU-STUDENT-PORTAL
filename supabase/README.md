# Supabase setup

The portal is a static HTML/JavaScript app with a small Vercel API route for runtime client configuration. The Supabase migrations define a production-oriented starting schema for authentication, student academic records, finance, and campus services. The fictional portal preview is stored separately in `public.bsu_portal_demo_datasets`; it is not inserted into official student, academic, or finance tables. A successful account sign-in remains separate from the fictional demo preview.

## 1. Configure the browser client

For local development and non-Vercel static hosting, `supabase-config.js` contains the Supabase project URL and its **publishable key** (or legacy `anon` key):

```js
window.BSU_SUPABASE_CONFIG = Object.freeze({
  url: "https://YOUR_PROJECT_REF.supabase.co",
  publishableKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY",
  signInFunction: "sign-in-with-university-id"
});
```

These two values are public client configuration and will be visible in the static site. Never put a `service_role` or `sb_secret_` key in this file, HTML, JavaScript, or GitHub Pages.
The client accepts standard `*.supabase.co` project URLs (or localhost during development). If your project uses a custom Supabase domain, explicitly review and adjust the host check in `getSupabaseClient()` before using it.

## 2. Apply the database migrations

Install the Supabase CLI, then from the repository root:

```powershell
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

The first migration, `20261202000000_profiles_and_registration.sql`, creates:

- `public.bsu_portal_profiles`: trusted role, account status, and administrator-verified university ID. The BSU-specific name avoids colliding with existing project tables.
- `public.bsu_portal_registration_requests`: user-submitted requests, kept pending until an administrator reviews them.
- Row-level security policies: users can read their own profile/request; only active administrators can review requests or change trusted profile fields.
- An Auth trigger that creates a pending profile only for accounts marked `portal_source: "bsu-student-portal"`, avoiding unrelated users in a shared Supabase project.

The additional migrations create these namespaced tables:

- `20261202010000_academic_records.sql`: colleges, programs, academic years/terms, courses, sections and class meetings, student records, enrollments, grades, and academic requirements.
- `20261202020000_financial_records.sql`: term assessments, itemized fees, and payment transactions.
- `20261202030000_campus_services_and_notifications.sql`: announcements, calendar events, service directory, document types/requests, notifications, notification preferences, and activity history.
- `20261202040000_public_demo_dataset.sql`: a read-only public dataset table containing only the fictional student preview.
- `20261202060000_role_dashboards.sql`: staff permission grants, teacher attendance and raw assessment tables, class announcements, and role-aware RLS/audit policies.
- `20261203000000_teacher_data_integrity_hardening.sql`: validates attendance dates against the assigned meeting weekday and academic term, rejects future attendance, and prevents lowering an assessment maximum below an already-recorded score.
- `20261203010000_teacher_integrity_timezone_and_locking.sql`: evaluates future attendance dates using Benguet local time and serializes score writes with assessment-maximum changes.

Each domain migration enables RLS, limits student reads to their own records, and reserves official academic/financial writes for administrators or trusted server-side code. Student self-service writes are limited to contact details, account preferences, notification read state, and document requests. Payment records must only be written by a trusted server or administrator; never trust a browser-submitted payment status.

No example college, course, grade, student, balance, or transaction is inserted. Populate authoritative records only after the university confirms the data source and an administrator verifies the accounts. Check the linked project's migration history and dry-run plan before applying pending migrations.

The role selected during registration is only a request. It cannot grant permissions. New accounts remain pending and cannot use university-ID sign-in until an administrator verifies the ID and activates the profile.

### Teacher and Faculty & Staff dashboards

Apply the role-dashboard migration before signing in with a teacher or faculty/staff account. Teachers receive access only to sections whose `instructor_user_id` is their authenticated profile. The migration adds attendance and raw assessment tables because the existing schema had neither; raw assessment scores are not converted into course totals or final grades. Database triggers also ensure an attendance meeting belongs to its section, its date falls on the scheduled weekday within the academic term and is not in the future in Benguet local time, and an assessment maximum cannot be lowered below an existing score. Score writes are serialized with assessment-maximum changes. The university's official grading rules must be confirmed before any grade calculation is introduced.

The login screen also offers an **Explore Teacher Dashboard Preview** with fictional sample classes, students, schedules, attendance, raw scores, announcements, and academic activities. It is read-only, does not authenticate a user, and does not read or write Supabase data.

Faculty/staff dashboard modules are hidden until an active account receives explicit permissions in `bsu_portal_staff_permissions`. Use a `NULL` `college_id` for institution-wide access, or the college UUID for a scoped grant. A trusted administrator can assign a grant in the SQL Editor:

```sql
insert into public.bsu_portal_staff_permissions
  (user_id, permission_code, college_id, assigned_by)
values
  ('STAFF_AUTH_USER_UUID', 'students.read', NULL, 'ADMIN_AUTH_USER_UUID');
```

Replace `NULL` with a verified college UUID for a scoped grant. Supported permission codes are `students.read`, `enrollment.review`, `academic_records.read`, `documents.process`, `faculty_directory.read`, `announcements.manage`, `calendar.manage`, `finance.read`, and `reports.read`. Assign only the permissions required for the employee's duties. The faculty directory currently requires an institution-wide grant because teaching sections do not carry a college relationship in the existing schema. Permission grants and authorized role-dashboard changes are recorded in the admin audit table.

The migration does not create teachers, staff, course assignments, students, enrollment applications, attendance, assessments, scores, or permission grants. Populate these only from verified university records. If no records are visible, confirm the active profile, teacher assignments or staff grant scope, and RLS before treating the module as operational. Enrollment approval/rejection is supported; returning an application for correction is unavailable because the current enrollment schema has no correction workflow or submitted application fields. Payment views are read-only.

## 3. Seed and load the fictional portal preview

`supabase/seed.sql` upserts fictional datasets for the Alexandra Mae Santos (`DEMO-2026-001`) and Mikaela Rose Dizon (`DEMO-2026-002`) demo accounts, plus their portal profiles. The second dataset is derived from the first with Mikaela's identity and distinct academic summary values. Profile seeds run only if their Auth UUIDs exist in the project; they never create Auth users or passwords. These datasets do not insert official student, academic, or finance records. Browser clients can read the active demo datasets but cannot write to them.

For a local Supabase database, the configured seed runs on reset:

```powershell
supabase start
supabase db reset
```

For the linked hosted project, first review pending hosted migrations with `supabase migration list --remote` and `supabase db push --remote --dry-run` before applying them with `supabase db push --remote`. Then run the contents of `supabase/seed.sql` in that project's Supabase SQL Editor. The migration `20261202050000_multiple_public_demo_datasets.sql` explicitly permits both demo dataset keys. The CLI's local seed configuration does not automatically seed a hosted database. Do not run `supabase db reset` against a hosted project.

After the demo migrations and seed are applied, the portal fetches the active payload using the browser's publishable key. Authenticated `DEMO-2026-001` and `DEMO-2026-002` profiles open their matching datasets; other accounts do not fall back to Alexandra's fictional record. The public demo entry loads `DEMO-2026-001`. The demo entry remains disabled and displays an unavailable status if Supabase is unconfigured, the migration is missing, or the default dataset is not seeded; it does not fall back to bundled student data.

## 4. Configure Auth and the Edge Function

In Supabase Authentication settings:

1. Enable the Email provider; it is the underlying Supabase credential for university-ID sign-in.
2. Set the site URL and redirect URLs for the deployed portal and your local development server.
3. Keep email confirmation enabled for self-registration and configure Supabase Auth rate limits before public launch.

The sign-in Edge Function is intentionally callable before a user has a JWT (`verify_jwt = false`). It checks exact `ALLOWED_ORIGINS`, validates JSON input, limits request bodies to 8 KiB, returns generic credential failures, and marks JSON responses `no-store`. The origin check is a browser CORS control, not authentication or rate limiting; non-browser clients can call the endpoint directly. The function does not provide distributed per-IP throttling. Configure effective Auth/platform rate controls before public use.

CAPTCHA is not wired into the current login form or Edge Function. Do not make CAPTCHA mandatory in Supabase Auth until a selected provider's client token is collected and forwarded to the Auth sign-in request; otherwise legitimate sign-ins will fail.

The sign-in screen's **Forgot password?** action sends a Supabase Auth recovery email. Add the portal origin to Auth's redirect URL allowlist and configure a production SMTP provider so recovery emails reliably reach account holders. The link returns to the portal, where the verified recovery session can set a new password; users then sign in with their university ID and new password. Reset requests use a generic response and do not reveal whether an email is registered.

The repository-root `.env` is ignored by Git and is for local Edge Function testing only. Add the project service-role key to `SUPABASE_SERVICE_ROLE_KEY` before starting the function:

```powershell
supabase functions serve sign-in-with-university-id --env-file .env
```

The browser does not load `.env`. On Vercel, `api/supabase-config.js` reads the URL and publishable key from Vercel environment variables; `supabase-config.js` remains the fallback for local and non-Vercel static hosting. Never copy the service-role key into browser configuration or expose it to browsers. For a deployed function, set secrets in Supabase Dashboard or with the Supabase CLI rather than committing `.env`.

Set exact allowed browser origins, then deploy the ID sign-in function:

```powershell
supabase secrets set ALLOWED_ORIGINS="https://chasperagape26-sudo.github.io,http://localhost:5500,http://127.0.0.1:5500"
supabase functions deploy sign-in-with-university-id
```

Update `ALLOWED_ORIGINS` if the site uses a custom domain or another local development port. The Edge Function uses Supabase's server-side `SUPABASE_URL`, `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`), and `SUPABASE_SERVICE_ROLE_KEY` environment values. The service-role key stays on Supabase and is never sent to the browser. The function resolves an active ID privately, does not return the account email, and sends credentials to Supabase Auth over HTTPS.

Run the page through an HTTP development server such as VS Code Live Server (`http://localhost:5500`); opening it as `file:///...` is not a supported sign-in origin.

## 5. Connect the portal deployment on Vercel

The Vercel API route at `api/supabase-config.js` reads `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the Vercel project environment and returns only those browser-safe values. In Vercel, add both variables to the Development, Preview, and Production environments you use, then redeploy. The portal requests this route at startup and retains `supabase-config.js` as a fallback for non-Vercel static hosting.

Do not add `SUPABASE_SERVICE_ROLE_KEY` to Vercel or expose it through the API route. Keep it in Supabase Edge Function secrets. After Vercel provides the deployed origin, add that exact origin to the Supabase `ALLOWED_ORIGINS` secret before deploying the sign-in function; the function intentionally does not allow wildcard origins.

## 6. Create an administrator and approve accounts

Create the first administrator in Supabase Authentication (for example, invite the administrator's email). The Auth-user trigger runs only when the Auth user is inserted, and only creates a profile when `portal_source: "bsu-student-portal"` is present in user metadata at that time. If the Dashboard invitation cannot supply that metadata before insertion, adding it afterward will not rerun the trigger; an authorized administrator must create the matching profile through the SQL Editor using the exact Auth UUID. Then activate that user's profile as administrator using the SQL Editor:

```sql
update public.bsu_portal_profiles
set role = 'admin', status = 'active'
where id = 'AUTH_USER_UUID';
```

For an invited student/staff account, use the same metadata-at-creation rule. If the trigger created a pending profile, use the Auth UUID and verified university ID to set its profile:

```sql
update public.bsu_portal_profiles
set university_id = 'VERIFIED_UNIVERSITY_ID',
    role = 'student',
    status = 'active'
where id = 'AUTH_USER_UUID';
```

For a self-registration request, review the row in `bsu_portal_registration_requests`, verify the person's identity through an authorized process, then update both the profile and request. The requested ID and role are untrusted until this review:

```sql
update public.bsu_portal_profiles
set university_id = 'VERIFIED_UNIVERSITY_ID',
    role = 'student',
    status = 'active'
where id = 'AUTH_USER_UUID';

update public.bsu_portal_registration_requests
set status = 'approved',
    reviewed_by = 'ADMIN_AUTH_UUID',
    reviewed_at = now()
where user_id = 'AUTH_USER_UUID';
```

Use `teacher` or `faculty_staff` only after verifying the appropriate role. A denied request should remain inactive; set its request status to `denied`. University IDs are normalized to uppercase. A profile with a pending or suspended status cannot sign in.

### Prepare one dedicated test student

1. Prefer a non-production Supabase project. Use a controlled test email and a university-approved, unique test ID. Do not reuse either demo ID or another student's identity.
2. Use the portal's **Request an account** form when self-registration is enabled. It creates the Auth user with the metadata required by the trigger and leaves the resulting profile/request pending. Complete email confirmation if required. Alternatively, an authorized administrator can invite the account and provision its profile through the trusted administrative path above.
3. Have an authorized administrator verify the request and confirm the test ID is reserved for this purpose. Assign `role = 'student'`, the verified `university_id`, and `status = 'active'` only after review. Check for an existing profile using that university ID before assignment.
4. Create `bsu_portal_student_records` through a trusted administrator/backend process, setting `user_id` to the exact Auth/profile UUID. The table grants students select and contact-update access, not row insertion. Its other columns are optional, but any college/program references must point to existing, matching records.
5. A newly provisioned account with no student record or academic data can authenticate but will have limited live data. To test populated attendance, use valid, authorized enrollment/course/section/meeting records and have an authorized teacher create attendance through the existing workflow. No student, enrollment, or attendance test records are supplied by the seed.
6. Confirm the Edge Function is deployed, its server-only secrets are configured, and the local/deployed portal origin is explicitly allowlisted. Sign in with the approved university ID and the password established through registration/invitation. Verify the account remains a student and can read only its own records.
7. After testing, have an authorized administrator suspend or remove the test account and its test-only records according to the project's retention process.

## 7. Current boundaries

- Admin invitations and self-registration are supported; every new account is pending until approved.
- Account passwords are handled by Supabase Auth. The page does not store passwords. The SDK may persist Auth session tokens in browser storage.
- Password recovery is handled by Supabase Auth: users request a recovery email, choose a password from the verified recovery session, then return to university-ID sign-in.
- The role selector is checked against the administrator-assigned profile role; it does not grant a role.
- The student demo remains a separate fictional preview fetched from its dedicated public dataset. Academic modules do not read official academic or finance tables yet; the domain migrations provide database structure and access policies only.
- Teacher and staff dashboards read/write authoritative role data only after the role-dashboard and teacher-integrity migrations are applied and trusted assignments or permission grants exist. Applying migrations to a hosted project is a separate deployment step.
- Attendance and assessment scores have tables and RLS, but no real course data or test teacher account has been provisioned. Grades are stored as raw assessment scores only; no official calculation is configured.
- The database structure does not itself configure ID-to-email sign-in, deploy the Edge Function, provision accounts, or synchronize student information systems.
- Before using real student records, validate this starter schema and its RLS policies with the university's database/security administrators, then configure ID verification, data retention, rate limits, CAPTCHA, and any required official integrations.
