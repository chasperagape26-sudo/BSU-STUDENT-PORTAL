let data = null;
let authenticatedDemoDatasetKey = null;
const sidebar = document.querySelector("#sidebar");
const scrim = document.querySelector("#sidebar-scrim");
const menuButton = document.querySelector("#menu-button");
const closeButton = document.querySelector("#sidebar-close");
const toastRegion = document.querySelector("#toast-region");
const searchBox = document.querySelector(".search-box");
const searchInput = document.querySelector("#portal-search");
const scrollUpButton = document.querySelector("#scroll-page-up");
const scrollDownButton = document.querySelector("#scroll-page-down");
const notificationButton = document.querySelector("#notification-button");
const notificationPopover = document.querySelector("#notification-popover");
const profileButton = document.querySelector("#profile-button");
const profilePopover = document.querySelector("#profile-popover");
const themeButtons = document.querySelectorAll("[data-theme-toggle]");
const dashboardView = document.querySelector("#dashboard-view");
const moduleView = document.querySelector("#module-view");
const pageTitle = document.querySelector(".portal-label");
const welcomeScreen = document.querySelector("#welcome-screen");
const appShell = document.querySelector(".app-shell");
const loginForm = document.querySelector("#portal-login-form");
const loginIdInput = document.querySelector("#login-id");
const loginPasswordInput = document.querySelector("#login-password");
const authMessage = document.querySelector("#auth-message");
const passwordSetupState = document.querySelector("#password-setup-state");
const passwordSetupForm = document.querySelector("#password-setup-form");
const passwordSetupMessage = document.querySelector("#password-setup-message");
const passwordSetupDoneButton = document.querySelector("#password-setup-done");
const passwordVisibilityButton = document.querySelector("#password-visibility");
const authenticatedState = document.querySelector("#authenticated-state");
const authenticatedAccount = document.querySelector("#authenticated-account");
const loginProviderHeading = document.querySelector("#login-provider-heading");
const loginProviderNote = document.querySelector("#login-provider-note");
const loginHeadingDescription = document.querySelector("#login-heading-description");
const requestAccountButton = document.querySelector("#request-account-button");
const demoEntryButton = document.querySelector("#open-demo-portal");
const teacherDemoButton = document.querySelector("#open-teacher-demo");
const demoDataStatus = document.querySelector("#demo-data-status");
const loginDemoActions = document.querySelector(".login-demo-actions");
const accountRequestDialog = document.querySelector("#account-request-dialog");
const accountRequestForm = document.querySelector("#account-request-form");
const accountRequestMessage = document.querySelector("#account-request-message");
const passwordResetDialog = document.querySelector("#password-reset-dialog");
const passwordResetForm = document.querySelector("#password-reset-form");
const passwordResetMessage = document.querySelector("#password-reset-message");
const pageScrollControls = document.querySelector(".page-scroll-controls");
const skipLink = document.querySelector("#skip-link");
const themePreferenceKey = "bsu-student-portal-theme";
const systemThemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
let authCallbackType = new URLSearchParams(window.location.hash.slice(1)).get("type");
let supabaseClient = null;
let passwordFlowActive = false;
const demoDatasetByUniversityId = Object.freeze({
  "DEMO-2026-001": "student-portal",
  "DEMO-2026-002": "student-portal-demo-2026-002"
});
const demoUniversityIdByDatasetKey = Object.freeze({
  "student-portal": "DEMO-2026-001",
  "student-portal-demo-2026-002": "DEMO-2026-002"
});

const pages = {
  Dashboard: { icon: "grid", category: "STUDENT SPACE", description: "Your studies, university services, and campus updates in one place." },
  "Student profile": { icon: "user", category: "STUDENT SPACE", description: "Your student identity, contact details, and academic information." },
  Enrollment: { icon: "book", category: "ACADEMIC SERVICES", description: "Enrollment status, registered courses, and term requirements." },
  "Academic records": { icon: "file", category: "ACADEMIC SERVICES", description: "A term-by-term view of your course history and academic standing." },
  "Class schedule": { icon: "calendar", category: "ACADEMIC SERVICES", description: "Your weekly classes, instructors, times, and classroom locations." },
  Attendance: { icon: "check", category: "ACADEMIC SERVICES", description: "Review attendance recorded for your registered classes." },
  Grades: { icon: "chart", category: "ACADEMIC SERVICES", description: "Course results and academic performance by semester." },
  "Assessment & payments": { icon: "wallet", category: "STUDENT SERVICES", description: "Review assessed fees, recorded payments, and your account balance." },
  Announcements: { icon: "megaphone", category: "CAMPUS", description: "University news and campus notices relevant to your account." },
  Notifications: { icon: "bell", category: "CAMPUS", description: "Recent enrollment, document, finance, and student affairs updates." },
  "Student services": { icon: "leaf", category: "CAMPUS", description: "Common university service contacts and student support options." },
  "Document requests": { icon: "file", category: "STUDENT SERVICES", description: "Submit document requests and review their processing status." },
  "Account settings": { icon: "settings", category: "ACCOUNT", description: "Manage notification preferences and account security options." }
};

let activePages = pages;
let activePortalRole = "student";
let authenticatedStudentProfile = null;
let roleRenderSequence = 0;
let currentModule = "Dashboard";
let toastTimer;
let announcementCategory = "All";
let selectedScheduleDay = "Monday";

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

function icon(name, className = "icon") {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function money(amount) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 }).format(amount);
}

function isLiveStudentData() {
  return data?.mode === "live";
}

function statusBadge(status) {
  const tone = /complete|posted|passed|ready|enrolled/i.test(status) ? "success"
    : /pending|processing|in progress|ongoing|upcoming|reminder/i.test(status) ? "pending"
      : "neutral";
  return `<span class="status-badge status-${tone}">${escapeHTML(status)}</span>`;
}

function showToast(message) {
  toastRegion.replaceChildren();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastRegion.append(toast);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.remove(), 3800);
}

function syncThemeToggle(theme = document.documentElement.dataset.theme || "light") {
  const nextTheme = theme === "dark" ? "light" : "dark";
  themeButtons.forEach((button) => {
    button.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    button.setAttribute("title", `Switch to ${nextTheme} mode`);
    button.setAttribute("aria-pressed", String(theme === "dark"));
  });
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#101713" : "#123b2a";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  syncThemeToggle(theme);
}

function updateRoleSupportNote(role = loginForm.querySelector('input[name="account-type"]:checked')?.value) {
  const supportNote = document.querySelector("#role-support-note");
  supportNote.textContent = role === "student"
    ? "The preview contains fictional student modules only."
    : "Teacher and Faculty & Staff access requires an active verified Supabase profile and authorized permissions.";
}

function getSupabaseClient() {
  const config = window.BSU_SUPABASE_CONFIG;
  const sdk = window.supabase;
  if (!config || !config.url || !config.publishableKey || !sdk || typeof sdk.createClient !== "function") {
    return null;
  }

  try {
    const projectUrl = new URL(config.url);
    const isLocalProject = ["localhost", "127.0.0.1"].includes(projectUrl.hostname);
    const isSupabaseProject = projectUrl.hostname === "supabase.co" || projectUrl.hostname.endsWith(".supabase.co");
    if ((!isLocalProject && !isSupabaseProject) || (projectUrl.protocol !== "https:" && !isLocalProject)) {
      return null;
    }

    const key = config.publishableKey;
    const payloadPart = key.split(".")[1];
    if (key.startsWith("sb_secret_")) return null;
    if (payloadPart) {
      try {
        const encodedPayload = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
        const paddedPayload = encodedPayload.padEnd(Math.ceil(encodedPayload.length / 4) * 4, "=");
        const payload = JSON.parse(window.atob(paddedPayload));
        if (payload.role === "service_role") return null;
      } catch {
        // Publishable keys do not need to be JWTs.
      }
    }

    return sdk.createClient(config.url, key, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true
      }
    });
  } catch (error) {
    console.error("Supabase client configuration is invalid.", error);
    return null;
  }
}

function setAuthMessage(message) {
  authMessage.textContent = message;
  authMessage.hidden = false;
}

function setPasswordSetupMessage(message, isError = false) {
  passwordSetupMessage.textContent = message;
  passwordSetupMessage.classList.toggle("is-success", !isError);
  passwordSetupMessage.hidden = false;
}

function setPasswordResetMessage(message, isError = false) {
  passwordResetMessage.textContent = message;
  passwordResetMessage.classList.toggle("is-success", !isError);
  passwordResetMessage.hidden = false;
}

function setAccountRequestMessage(message, isError = false) {
  accountRequestMessage.textContent = message;
  accountRequestMessage.classList.toggle("is-success", !isError);
  accountRequestMessage.hidden = false;
}

function selectedRoleName() {
  const selectedRole = loginForm.querySelector('input[name="account-type"]:checked').value;
  return selectedRole === "faculty" ? "faculty_staff" : selectedRole;
}

async function loadAuthenticatedProfile(userId) {
  const { data: profile, error } = await supabaseClient
    .from("bsu_portal_profiles")
    .select("id, full_name, university_id, role, status")
    .eq("id", userId)
    .single();

  if (error || !profile) {
    throw new Error("The account profile could not be verified.");
  }
  if (profile.status !== "active") {
    throw new Error("This account is awaiting administrator approval or is inactive.");
  }
  return profile;
}

async function showAuthenticatedProfile(profile, authUser = null) {
  if (passwordFlowActive) {
    showPasswordSetupForm();
    return;
  }

  authenticatedDemoDatasetKey = demoDatasetByUniversityId[profile.university_id] || null;
  if (["teacher", "faculty_staff", "admin"].includes(profile.role)) {
    try {
      await openRoleDashboard(profile);
    } catch (error) {
      console.error("Unable to open the authorized role dashboard.", error);
      window.BSUPortalRoleDashboards?.clear();
      roleRenderSequence += 1;
      activePortalRole = "student";
      activePages = pages;
      currentModule = "Dashboard";
      authenticatedAccount.textContent = `${profile.full_name || "Portal account"} · ${profile.role}`;
      document.querySelector(".authenticated-data-note").textContent = `The role dashboard could not load. ${error.message}`;
      authenticatedState.hidden = false;
      appShell.hidden = true;
      welcomeScreen.hidden = false;
      pageScrollControls.hidden = true;
      loginForm.hidden = true;
      document.querySelector(".login-demo-notice").hidden = true;
      requestAccountButton.hidden = true;
      loginDemoActions.hidden = true;
      return;
    }
    return;
  }

  if (!authenticatedDemoDatasetKey) {
    authenticatedStudentProfile = profile;
    authenticatedAccount.textContent = `${profile.full_name || "Portal account"}${profile.university_id ? ` · ${profile.university_id}` : ""} · Student`;
    document.querySelector(".authenticated-data-note").textContent = "Loading your authorized student records...";
    authenticatedState.hidden = false;
    loginForm.hidden = true;
    document.querySelector(".login-demo-notice").hidden = true;
    requestAccountButton.hidden = true;
    loginDemoActions.hidden = true;
    try {
      await openLiveStudentPortal(profile, authUser);
    } catch (error) {
      console.error("Unable to load the authenticated student portal.", error);
      document.querySelector(".authenticated-data-note").textContent = `Your account is verified, but student records could not be loaded. ${error.message}`;
    }
    return;
  }

  const name = profile.full_name || "Portal account";
  const identifier = profile.university_id ? ` · ${profile.university_id}` : "";
  const role = profile.role === "faculty_staff" ? "Faculty & Staff" : profile.role;
  authenticatedAccount.textContent = `${name}${identifier} · ${role}`;
  document.querySelector(".authenticated-data-note").textContent = authenticatedDemoDatasetKey
    ? "This account opens its own fictional demo student record. It is not connected to official BSU systems."
    : "This authenticated student account has no linked live academic record in the current database.";
  passwordSetupState.hidden = true;
  authenticatedState.hidden = false;
  loginForm.hidden = true;
  document.querySelector(".login-demo-notice").hidden = true;
  requestAccountButton.hidden = true;
  loginDemoActions.hidden = !authenticatedDemoDatasetKey;
  demoEntryButton.querySelector("#demo-entry-label").textContent = authenticatedDemoDatasetKey
    ? "Open your student portal"
    : "Explore Student Demo";
  loginHeadingDescription.textContent = authenticatedDemoDatasetKey
    ? "Your demo student profile is ready."
    : "Your account is verified, but a student record has not been linked.";
  authMessage.hidden = true;
  if (authenticatedDemoDatasetKey) await openDemoPortal();
}

async function openLiveStudentPortal(profile, authUser) {
  const studentLive = window.BSUPortalStudentLive;
  if (!studentLive) throw new Error("The live student module is not loaded.");
  if (!supabaseClient) throw new Error("Supabase is not configured.");

  data = await studentLive.load(supabaseClient, profile, authUser);
  activePortalRole = "student";
  activePages = pages;
  currentModule = "Dashboard";
  authenticatedState.hidden = true;
  welcomeScreen.hidden = true;
  appShell.hidden = false;
  pageScrollControls.hidden = false;
  document.querySelector(".prototype-banner").innerHTML = `<span class="prototype-indicator"></span><span><strong>LIVE STUDENT RECORDS</strong> · Data is loaded from Supabase and restricted by your account permissions.</span><a href="https://bsu.edu.ph/" target="_blank" rel="noreferrer">Visit official BSU website ${icon("arrow-up-right")}</a>`;
  syncHeaderStudent();
  skipLink.href = "#main-content";
  window.history.replaceState({ moduleName: "Dashboard" }, "", `${window.location.pathname}${window.location.search}`);
  await renderModule("Dashboard", false);
  window.scrollTo({ top: 0, behavior: "auto" });
}

function showPasswordSetupForm() {
  passwordSetupState.hidden = false;
  passwordSetupForm.hidden = false;
  passwordSetupDoneButton.hidden = true;
  passwordSetupMessage.hidden = true;
  authenticatedState.hidden = true;
  loginForm.hidden = true;
  document.querySelector(".login-demo-notice").hidden = true;
  requestAccountButton.hidden = true;
  loginDemoActions.hidden = true;
  loginHeadingDescription.textContent = "Create a password to secure your portal account.";
}

async function openRoleDashboard(profile, teacherDemo = false) {
  const roleDashboards = window.BSUPortalRoleDashboards;
  if (!roleDashboards) throw new Error("The role dashboard module is not loaded.");
  const roleState = teacherDemo
    ? await roleDashboards.initializeTeacherDemo()
    : await roleDashboards.initialize(supabaseClient, profile);
  roleRenderSequence += 1;
  activePortalRole = roleState.role;
  activePages = roleState.pages;
  currentModule = "Dashboard";
  roleDashboards.setupRoleShell();
  authenticatedState.hidden = true;
  loginForm.hidden = true;
  document.querySelector(".login-demo-notice").hidden = true;
  requestAccountButton.hidden = true;
  loginDemoActions.hidden = true;
  welcomeScreen.hidden = true;
  appShell.hidden = false;
  pageScrollControls.hidden = false;
  skipLink.href = "#main-content";
  const requestedHash = window.location.hash;
  const initialModule = requestedHash
    ? Object.keys(activePages).find((name) => slugify(name) === requestedHash.slice(1)) || "Dashboard"
    : "Dashboard";
  window.history.replaceState({ moduleName: "Dashboard" }, "", `${window.location.pathname}${window.location.search}`);
  await renderModule(initialModule, false);
  window.scrollTo({ top: 0, behavior: "auto" });
}

async function openTeacherDashboardDemo() {
  try {
    await openRoleDashboard(null, true);
  } catch (error) {
    console.error("Unable to open the teacher dashboard preview.", error);
    showToast("The teacher dashboard preview could not be opened.");
  }
}

function exitRoleDashboardDemo() {
  roleRenderSequence += 1;
  window.BSUPortalRoleDashboards?.resetStudentShell();
  window.BSUPortalRoleDashboards?.clear();
  activePortalRole = "student";
  activePages = pages;
  currentModule = "Dashboard";
  showLoginForm();
  returnToWelcome();
}

function showLoginForm() {
  authenticatedDemoDatasetKey = null;
  passwordSetupState.hidden = true;
  authenticatedState.hidden = true;
  loginForm.hidden = false;
  document.querySelector(".login-demo-notice").hidden = false;
  requestAccountButton.hidden = false;
  loginDemoActions.hidden = false;
  demoEntryButton.querySelector("#demo-entry-label").textContent = "Explore Student Demo";
  loginHeadingDescription.textContent = "Choose your account type to continue.";
}

function clearAuthCallbackUrl() {
  if (!authCallbackType) return;
  authCallbackType = null;
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}${window.location.search}`
  );
}

function handleSupabaseAuthStateChange(event, session) {
  const isAuthCallback = ["invite", "recovery"].includes(authCallbackType);
  const hasCallbackSession = ["SIGNED_IN", "INITIAL_SESSION"].includes(event) && Boolean(session);

  if (event === "PASSWORD_RECOVERY" || (isAuthCallback && hasCallbackSession)) {
    passwordFlowActive = true;
    showPasswordSetupForm();
    clearAuthCallbackUrl();
  } else if (event === "INITIAL_SESSION" && isAuthCallback && !session) {
    clearAuthCallbackUrl();
    setAuthMessage("This account link could not be verified or has expired. Request a new reset link or contact the portal administrator.");
  }
}

async function restoreSupabaseSession() {
  if (!supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (!data.session) return;

    const { data: userData, error: userError } = await supabaseClient.auth.getUser();
    if (userError || !userData.user) throw userError || new Error("No authenticated user was returned.");
    const profile = await loadAuthenticatedProfile(userData.user.id);
    await showAuthenticatedProfile(profile, userData.user);
  } catch (error) {
    console.error("Unable to restore the Supabase session.", error);
    try {
      const { error: signOutError } = await supabaseClient.auth.signOut({ scope: "local" });
      if (signOutError) console.error("Unable to clear the invalid Supabase session.", signOutError);
    } catch (signOutError) {
      console.error("Unable to clear the invalid Supabase session.", signOutError);
    }
    setAuthMessage("Your saved session could not be verified. Please sign in again or contact the portal administrator.");
  }
}

async function handlePortalSignIn(event) {
  event.preventDefault();
  authMessage.hidden = true;

  if (!supabaseClient) {
    loginPasswordInput.value = "";
    setAuthMessage("Supabase is not configured in this copy of the portal. Do not enter your university password until the project URL, publishable key, migration, and sign-in function are set up.");
    return;
  }

  const submitButton = loginForm.querySelector(".login-submit");
  const originalButtonText = submitButton.textContent.trim();
  const universityId = loginIdInput.value.trim();
  const password = loginPasswordInput.value;
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.textContent = "Signing in...";
  let sessionEstablished = false;

  try {
    const functionName = window.BSU_SUPABASE_CONFIG.signInFunction || "sign-in-with-university-id";
    const { data, error } = await supabaseClient.functions.invoke(functionName, {
      body: { universityId, password }
    });
    loginPasswordInput.value = "";

    if (error || !data || !data.session) {
      throw new Error("Sign-in was unsuccessful.");
    }

    const { data: sessionData, error: sessionError } = await supabaseClient.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token
    });
    if (sessionError || !sessionData.user) {
      throw new Error("The sign-in session could not be established.");
    }
    sessionEstablished = true;

    const profile = await loadAuthenticatedProfile(sessionData.user.id);
    const requestedRole = selectedRoleName();
    const roleMatches = profile.role === requestedRole || (profile.role === "admin" && requestedRole === "faculty_staff");
    if (!roleMatches) {
      throw new Error("The selected account type does not match the role assigned to this account.");
    }

    await showAuthenticatedProfile(profile, sessionData.user);
  } catch (error) {
    console.error("Supabase sign-in failed.", error);
    if (sessionEstablished) {
      try {
        const { error: signOutError } = await supabaseClient.auth.signOut({ scope: "local" });
        if (signOutError) console.error("Unable to clear the rejected sign-in session.", signOutError);
      } catch (signOutError) {
        console.error("Unable to clear the rejected sign-in session.", signOutError);
      }
    }
    loginPasswordInput.value = "";
    setAuthMessage(error.message === "The selected account type does not match the role assigned to this account."
      ? error.message
      : "Sign-in could not be verified. Check your ID and password, confirm the account is active, or contact the portal administrator.");
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.innerHTML = `${escapeHTML(originalButtonText)} ${icon("chevron")}`;
  }
}

async function handleAccountRequest(event) {
  event.preventDefault();
  accountRequestMessage.hidden = true;

  if (!supabaseClient) {
    accountRequestForm.querySelector("#request-password").value = "";
    accountRequestForm.querySelector("#request-password-confirm").value = "";
    setAccountRequestMessage("Supabase is not configured. Complete the project setup before submitting account details.", true);
    return;
  }

  const formData = new FormData(accountRequestForm);
  const fullName = String(formData.get("full-name") || "").trim();
  const universityId = String(formData.get("university-id") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("new-password") || "");
  const passwordConfirmation = String(formData.get("confirm-password") || "");
  const requestedRole = String(formData.get("requested-role") || "student");
  const role = requestedRole === "faculty" ? "faculty_staff" : requestedRole;

  if (password !== passwordConfirmation) {
    setAccountRequestMessage("The passwords do not match.", true);
    accountRequestForm.querySelector("#request-password-confirm").focus();
    return;
  }

  const submitButton = document.querySelector("#submit-account-request");
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.textContent = "Submitting...";

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          portal_source: "bsu-student-portal",
          full_name: fullName,
          requested_university_id: universityId,
          requested_role: role
        }
      }
    });
    if (error) throw error;

    if (data.session) {
      const { error: signOutError } = await supabaseClient.auth.signOut({ scope: "local" });
      if (signOutError) console.error("Unable to clear the new pending account session.", signOutError);
    }

    accountRequestForm.reset();
    setAccountRequestMessage("If registration can proceed, follow the Supabase email confirmation instructions. No access is granted until an administrator verifies your university ID and activates the requested role.");
  } catch (error) {
    console.error("Supabase account request failed.", error);
    setAccountRequestMessage("The request could not be submitted. Check the form and Supabase setup, then try again.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = "Submit request";
  }
}

async function handlePortalSignOut() {
  if (supabaseClient) {
    try {
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;
    } catch (error) {
      console.error("Supabase sign-out failed.", error);
      showToast("Sign-out could not be completed. Please try again.");
      return;
    }
  }

  authenticatedDemoDatasetKey = null;
  authenticatedStudentProfile = null;
  data = null;
  passwordFlowActive = false;
  roleRenderSequence += 1;
  window.BSUPortalRoleDashboards?.resetStudentShell();
  window.BSUPortalRoleDashboards?.clear();
  activePortalRole = "student";
  activePages = pages;
  currentModule = "Dashboard";
  showLoginForm();
  returnToWelcome();
}

function initializeSupabaseAuth() {
  supabaseClient = getSupabaseClient();
  if (supabaseClient) {
    loginProviderHeading.textContent = "Supabase client settings found";
    loginProviderNote.textContent = "The fictional preview is loaded separately from Supabase. It does not expose official student records.";
    supabaseClient.auth.onAuthStateChange(handleSupabaseAuthStateChange);
  } else {
    loginProviderHeading.textContent = "Supabase is not configured";
    loginProviderNote.textContent = "Add the project URL and publishable key to load the demo preview. Do not enter credentials until sign-in is configured.";
  }
}

async function handlePasswordResetRequest(event) {
  event.preventDefault();
  passwordResetMessage.hidden = true;

  if (!supabaseClient) {
    setPasswordResetMessage("Password recovery is unavailable because Supabase is not configured.", true);
    return;
  }

  const submitButton = document.querySelector("#submit-password-reset");
  const email = String(new FormData(passwordResetForm).get("email") || "").trim();
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.textContent = "Sending...";

  try {
    const redirectTo = new URL(window.location.pathname, window.location.origin).toString();
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;

    passwordResetForm.reset();
    setPasswordResetMessage("If an account is registered with that email, a secure reset link will be sent. Check your inbox and spam folder.");
  } catch (error) {
    console.error("Supabase password recovery request failed.", error);
    setPasswordResetMessage("The reset request could not be sent. Check your connection and try again.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = "Send reset link";
  }
}

async function handlePasswordSetup(event) {
  event.preventDefault();
  passwordSetupMessage.hidden = true;

  if (!supabaseClient || !passwordFlowActive) {
    setPasswordSetupMessage("Open the secure password reset link from your email before setting a password.", true);
    return;
  }

  const formData = new FormData(passwordSetupForm);
  const password = String(formData.get("new-password") || "");
  const confirmation = String(formData.get("confirm-new-password") || "");
  if (password !== confirmation) {
    setPasswordSetupMessage("The passwords do not match.", true);
    passwordSetupForm.querySelector("#confirm-new-password").focus();
    return;
  }

  const submitButton = document.querySelector("#save-new-password");
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.textContent = "Saving...";

  try {
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) throw error;

    clearAuthCallbackUrl();
    passwordSetupForm.reset();
    passwordSetupForm.hidden = true;
    passwordSetupDoneButton.hidden = false;
    setPasswordSetupMessage("Your password has been updated. Return to sign in, then use your university ID and new password.");
  } catch (error) {
    console.error("Supabase password update failed.", error);
    setPasswordSetupMessage("Your password could not be updated. Check the password requirements and confirm the recovery link is still valid.", true);
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = "Save new password";
  }
}

async function finishPasswordSetup() {
  try {
    const { error } = await supabaseClient.auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch (error) {
    console.error("Unable to close the password recovery session.", error);
    setPasswordSetupMessage("Your password was updated, but this recovery session could not be closed. Try again or close this browser tab before signing in.", true);
    return;
  }

  passwordFlowActive = false;
  passwordSetupForm.reset();
  passwordSetupForm.hidden = false;
  passwordSetupDoneButton.hidden = true;
  showLoginForm();
  setAuthMessage("Your password has been updated. Sign in with your university ID and new password.");
  loginIdInput.focus();
}

async function loadVercelSupabaseConfig() {
  if (window.location.protocol === "file:") return;

  const response = await fetch("/api/supabase-config", {
    headers: { Accept: "application/json" }
  });
  if (response.status === 404) return;
  if (!response.ok) {
    throw new Error(`Vercel Supabase configuration returned HTTP ${response.status}.`);
  }

  const config = await response.json();
  if (!config || typeof config.url !== "string" || typeof config.publishableKey !== "string") {
    throw new Error("Vercel returned an invalid Supabase client configuration.");
  }

  window.BSU_SUPABASE_CONFIG = Object.freeze({
    ...window.BSU_SUPABASE_CONFIG,
    url: config.url,
    publishableKey: config.publishableKey,
    signInFunction: config.signInFunction || "sign-in-with-university-id"
  });
}

function validateDemoDataset(payload) {
  const requiredArrays = [
    "courses", "requirements", "semesters", "announcements", "activities",
    "services", "documentRequests", "notifications"
  ];
  const missingArrays = requiredArrays.filter((key) => !Array.isArray(payload?.[key]));
  if (!payload || typeof payload !== "object"
    || !payload.student || !payload.dashboard || !payload.assessment
    || !payload.settings || !Array.isArray(payload.settings.preferences)
    || missingArrays.length > 0) {
    throw new Error(`The demo dataset is missing required fields: ${missingArrays.join(", ") || "student, dashboard, assessment, or settings"}.`);
  }
  return payload;
}

async function loadDemoDataset(datasetKey = "student-portal") {
  if (!supabaseClient) {
    throw new Error("Supabase client configuration is missing.");
  }

  const { data: dataset, error } = await supabaseClient
    .from("bsu_portal_demo_datasets")
    .select("payload")
    .eq("dataset_key", datasetKey)
    .eq("is_active", true)
    .maybeSingle();

  if (error) throw error;
  if (!dataset) throw new Error("The public student demo dataset has not been seeded.");
  return validateDemoDataset(dataset.payload);
}

async function initializePortal() {
  syncThemeToggle();
  updateRoleSupportNote();
  demoDataStatus.textContent = "Loading the fictional preview from Supabase...";
  demoEntryButton.disabled = true;

  try {
    await loadVercelSupabaseConfig();
    initializeSupabaseAuth();
    data = await loadDemoDataset();
    if (activePortalRole === "student") {
      syncHeaderStudent();
      const initialModule = window.location.hash
        ? Object.keys(pages).find((name) => slugify(name) === window.location.hash.slice(1)) || "Dashboard"
        : "Dashboard";
      renderModule(initialModule, false);
    }
    demoEntryButton.disabled = false;
    demoDataStatus.textContent = "The fictional preview is live from Supabase. Its demo-only actions do not change university records.";
  } catch (error) {
    console.error("Unable to initialize the Supabase portal.", error);
    data = null;
    demoEntryButton.disabled = true;
    demoDataStatus.textContent = supabaseClient
      ? "The demo preview is unavailable. Apply its migration, seed the demo dataset, then reload."
      : "Supabase configuration is unavailable. Check the deployment URL and publishable key, then reload.";
    if (!supabaseClient) {
      loginProviderHeading.textContent = "Supabase configuration is unavailable";
      loginProviderNote.textContent = "Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel, then redeploy.";
    }
    showToast("Demo data could not be loaded from Supabase.");
  } finally {
    if (supabaseClient) void restoreSupabaseSession();
  }
}

async function openDemoPortal() {
  roleRenderSequence += 1;
  if (window.BSUPortalRoleDashboards?.currentRole()) {
    window.BSUPortalRoleDashboards.resetStudentShell();
    window.BSUPortalRoleDashboards.clear();
  }
  activePortalRole = "student";
  activePages = pages;
  currentModule = "Dashboard";
  const datasetKey = authenticatedDemoDatasetKey || "student-portal";
  const expectedStudentId = demoUniversityIdByDatasetKey[datasetKey];
  if (!data || data.student.id !== expectedStudentId) {
    try {
      data = await loadDemoDataset(datasetKey);
    } catch (error) {
      console.error("Unable to load the selected student demo dataset.", error);
      showToast("The selected student demo is unavailable. Check that its dataset has been seeded.");
      return;
    }
  }
  syncHeaderStudent();

  window.BSUPortalRoleDashboards?.resetStudentShell();
  loginIdInput.value = "";
  loginPasswordInput.value = "";
  authMessage.hidden = true;
  appShell.hidden = false;
  welcomeScreen.hidden = true;
  pageScrollControls.hidden = false;
  skipLink.href = "#main-content";
  window.history.replaceState({ moduleName: "Dashboard" }, "", `${window.location.pathname}${window.location.search}`);
  renderModule("Dashboard", false);
  window.scrollTo({ top: 0, behavior: "auto" });
  window.requestAnimationFrame(() => {
    const focusTarget = window.matchMedia("(max-width: 680px)").matches
      ? menuButton
      : document.querySelector('.nav-link[data-module="Dashboard"]');
    focusTarget.focus();
  });
}

function returnToWelcome() {
  closePopovers();
  appShell.hidden = true;
  welcomeScreen.hidden = false;
  pageScrollControls.hidden = true;
  skipLink.href = "#welcome-heading";
  window.history.replaceState({ moduleName: "Dashboard" }, "", `${window.location.pathname}${window.location.search}`);
  loginForm.reset();
  authMessage.hidden = true;
  loginPasswordInput.type = "password";
  passwordVisibilityButton.setAttribute("aria-label", "Show password");
  passwordVisibilityButton.setAttribute("title", "Show password");
  passwordVisibilityButton.setAttribute("aria-pressed", "false");
  passwordVisibilityButton.querySelector("use").setAttribute("href", "#i-eye");
  updateRoleSupportNote();
  window.scrollTo({ top: 0, behavior: "auto" });
  document.querySelector("#login-heading").focus();
}

function updatePageScrollControls() {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  scrollUpButton.disabled = window.scrollY <= 1;
  scrollDownButton.disabled = maxScroll - window.scrollY <= 1;
}

function scrollPageToEdge(edge) {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const top = edge === "top" ? 0 : maxScroll;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  window.scrollTo({ top, behavior });
  if (behavior === "auto") {
    scrollUpButton.disabled = top <= 1;
    scrollDownButton.disabled = maxScroll - top <= 1;
  }
}

function setSidebarOpen(isOpen) {
  const wasOpen = sidebar.classList.contains("is-open");
  sidebar.classList.toggle("is-open", isOpen);
  scrim.classList.toggle("is-visible", isOpen);
  menuButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen && !wasOpen) closeButton.focus();
  if (!isOpen && wasOpen) menuButton.focus();
}

function closePopovers(except) {
  if (except !== notificationPopover) {
    notificationPopover.hidden = true;
    notificationButton.setAttribute("aria-expanded", "false");
  }
  if (except !== profilePopover) {
    profilePopover.hidden = true;
    profileButton.setAttribute("aria-expanded", "false");
  }
}

function slugify(value) {
  return value.toLocaleLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function cardHeading(title, description, glyph = "file") {
  return `<div class="module-card-heading"><span class="module-card-icon">${icon(glyph)}</span><div><h2>${escapeHTML(title)}</h2><p>${escapeHTML(description)}</p></div></div>`;
}

function emptyTableRow(columnCount, message) {
  return `<tr><td colspan="${columnCount}" class="table-empty">${escapeHTML(message)}</td></tr>`;
}

function buildTable(headers, rows, label) {
  return `<div class="table-wrap"><table class="data-table"><caption class="visually-hidden">${escapeHTML(label)}</caption><thead><tr>${headers.map((header) => `<th scope="col">${escapeHTML(header)}</th>`).join("")}</tr></thead><tbody>${rows.join("") || emptyTableRow(headers.length, "No records for this selection.")}</tbody></table></div>`;
}

function studentPortraitSrc(student) {
  if (student?.portrait) return student.portrait;
  return student?.id === "DEMO-2026-001" ? "assets/alexandra-mae-santos-demo-portrait.png" : "";
}

function formatGwa(value) {
  return value === "â€”" ? "—" : (value ?? "—");
}

function parseTimeMinutes(value) {
  const match = String(value || "").trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!match) return Number.MAX_SAFE_INTEGER;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === "AM") hours %= 12;
  else if (meridiem === "PM") hours = (hours % 12) + 12;
  return hours * 60 + minutes;
}

function renderDashboard() {
  const student = data.student;
  const dashboard = data.dashboard;
  const live = isLiveStudentData();
  const news = data.announcements.slice(0, 3);
  const portraitSrc = live ? "" : studentPortraitSrc(student);
  const requirementItems = data.requirements.length ? data.requirements : dashboard.requirements;
  const totalRequirements = requirementItems.length;
  const pendingRequirements = requirementItems.filter((item) => !/complete|waived/i.test(item.status));
  const pendingCount = pendingRequirements.length;
  const nextStepTitle = pendingCount === 0
    ? "All requirements complete"
    : pendingCount === 1
      ? "One requirement to go"
      : `${pendingCount} requirements pending`;
  const nextStepDescription = pendingCount === 0
    ? (live ? "No outstanding requirements are recorded for your current enrollment." : "All listed enrollment requirements for this demo term are complete.")
    : pendingCount === 1
      ? `${pendingRequirements[0].title} is still ${pendingRequirements[0].status.toLowerCase()}${live ? " for your enrollment." : " for this demo enrollment."}`
      : `${pendingRequirements.map((item) => item.title).join(", ")} are still pending${live ? " for your enrollment." : " for this demo enrollment."}`;
  const nextStepFootnote = pendingCount === 0
    ? "All requirements verified"
    : (pendingRequirements[0]?.due ? `Next deadline · ${pendingRequirements[0].due}` : "Review enrollment requirements");
  const latestCompleted = data.semesters.find((semester) => semester.status === "Completed");
  const gwaTermDetail = latestCompleted?.label || "Previous completed term";
  const classRows = dashboard.upcomingClasses.map((item) => `
    <article class="upcoming-class searchable" data-searchable="${escapeHTML(`${item.code} ${item.name} ${item.day} ${item.date} ${item.room}`)}">
      <div class="class-time"><strong>${escapeHTML(item.time.split("–")[0])}</strong><span>${escapeHTML(item.day)}${live ? " · Weekly class" : ` · ${escapeHTML(item.date)}`}</span></div>
      <div class="class-info"><strong>${escapeHTML(item.code)} · ${escapeHTML(item.name)}</strong><span>${escapeHTML(item.room)} · ${escapeHTML(data.courses.find((course) => course.code === item.code)?.instructor || "")}</span></div>
      ${icon("chevron")}
    </article>`).join("");
  const announcementRows = news.map((item) => `
    <a class="news-feature searchable" data-searchable="${escapeHTML(`${item.category} ${item.title} ${item.description}`)}" href="${escapeHTML(item.url || "#")}" ${item.url ? 'target="_blank" rel="noreferrer"' : ""}>
      <span class="news-date-block"><strong>${escapeHTML(String(item.date || "—").split(" ")[1]?.replace(",", "") || "—")}</strong><span>${escapeHTML(String(item.date || "—").split(" ")[0].toUpperCase())}<br>${escapeHTML(String(item.date || "").split(" ")[2] || "")}</span></span>
      <span class="news-copy"><span class="news-category">${escapeHTML(item.category.toUpperCase())}</span><strong>${escapeHTML(item.title)}</strong><span class="news-excerpt">${escapeHTML(item.description)}</span></span>
      <span class="news-arrow">${icon("arrow-up-right")}</span>
    </a>`).join("");
  const activityRows = dashboard.activities.map((activity) => `
    <div class="activity-row searchable" data-searchable="${escapeHTML(`${activity.title} ${activity.description} ${activity.date}`)}"><span class="activity-marker activity-marker-green">${icon(activity.icon)}</span><span><strong>${escapeHTML(activity.title)}</strong><small>${escapeHTML(activity.description)}</small></span><time>${escapeHTML(activity.date)}</time></div>`).join("");
  const classRowsMarkup = classRows || `<div class="module-empty compact-empty"><strong>No registered classes</strong><p>${live ? "Your class schedule will appear here when courses are linked to your active enrollment." : "No demonstration classes are available."}</p></div>`;
  const activityRowsMarkup = activityRows || `<div class="module-empty compact-empty"><strong>No recent activity</strong><p>${live ? "Account activity will appear here when available." : "No recent demonstration activity."}</p></div>`;
  const requirementRows = dashboard.requirements.map((requirement) => `
    <div class="requirement-row searchable" data-searchable="${escapeHTML(`${requirement.title} ${requirement.status} ${requirement.due}`)}"><span class="requirement-check ${requirement.status === "Complete" ? "is-complete" : ""}">${requirement.status === "Complete" ? icon("check") : icon("clock")}</span><span><strong>${escapeHTML(requirement.title)}</strong><small>${escapeHTML(requirement.due)}</small></span>${statusBadge(requirement.status)}</div>`).join("");

  return `
    <section class="welcome-row" aria-labelledby="welcome-heading">
      <div><div class="eyebrow"><span class="eyebrow-line"></span> ${escapeHTML(student.college.toUpperCase())} · ${escapeHTML(student.yearLevel.toUpperCase())}</div>
        <h1 id="welcome-heading">Welcome back, ${escapeHTML(student.firstName)}<span class="heading-period">.</span></h1>
        <p class="welcome-summary">${escapeHTML(student.program)} · ${escapeHTML(student.yearLevel)} · Student ID ${escapeHTML(student.id)}</p></div>
      <div class="term-pill"><span class="term-dot"></span><span><small>${escapeHTML(student.academicYear.toUpperCase())}</small><strong>${escapeHTML(student.semester)} · ${escapeHTML(student.status)}</strong></span></div>
    </section>
    <section class="feature-grid" aria-label="Academic overview">
      <article class="status-feature searchable" data-searchable="academic status enrolled ${escapeHTML(student.status)}">
        <div class="feature-topline"><span class="feature-kicker">ACADEMIC SNAPSHOT</span><span class="sample-chip">${live ? "LIVE DATA" : "DEMO DATA"}</span></div>
        <div class="status-layout">${live ? "" : `<figure class="status-id-portrait">${portraitSrc ? `<img src="${escapeHTML(portraitSrc)}" width="146" height="205" alt="Fictional portrait of ${escapeHTML(student.name)}; not an official university ID.">` : `<div class="status-id-portrait-fallback" aria-hidden="true"><span>${escapeHTML(student.initials)}</span><small>BSU DEMO</small></div>`}<figcaption>DEMO DATA · NOT OFFICIAL</figcaption></figure>`}
          <div class="status-copy"><p class="status-label">ENROLLMENT STATUS</p><h2>${student.status === "Fully enrolled" ? "Enrolled" : escapeHTML(student.status)}<br>for this term<span class="gold-period">.</span></h2>
          <p class="status-description">${escapeHTML(student.program)} · ${escapeHTML(student.yearLevel)}. ${live ? "Your authorized academic record is ready to review." : "Your sample course registration and academic summary are ready to review."}</p>
          <div class="status-student-id"><span>STUDENT ID</span><strong>${escapeHTML(student.id)}</strong></div>
          <button class="button button-light" type="button" data-module="Enrollment">View enrollment ${icon("chevron")}</button></div>
          <div class="status-seal" aria-hidden="true"><span class="seal-ring">BSU <i>•</i> ${live ? "STUDENT" : "DEMO"} <i>•</i></span><span class="seal-core">${icon("leaf")}</span><span class="seal-year">${live ? escapeHTML(student.academicYear.slice(0, 4)) : "2026"}</span></div></div>
        <div class="feature-bottom"><span>${live ? "Authenticated student account" : "Fictional student account"}</span><span class="feature-bottom-right"><span class="small-status-dot"></span> ${live ? "Supabase record" : "Demonstration only"}</span></div>
      </article>
      <article class="next-step-card searchable" data-searchable="enrollment requirement ${escapeHTML(pendingRequirements.map((item) => item.title).join(" "))} pending">
        <div class="section-topline"><span class="feature-kicker">YOUR NEXT STEP</span><span class="step-index">${pendingCount || totalRequirements} <span>/ ${totalRequirements} ${pendingCount ? "requirements" : "complete"}</span></span></div>
        <div class="step-illustration" aria-hidden="true"><div class="step-orbit orbit-one"></div><div class="step-orbit orbit-two"></div><span class="step-book">${icon("book")}</span><span class="step-sparkle">✳</span></div>
        <h2>${escapeHTML(nextStepTitle)}</h2><p>${escapeHTML(nextStepDescription)}</p>
        <button class="text-link" type="button" data-module="Enrollment">Review requirements ${icon("arrow-up-right")}</button>
        <span class="card-footnote">${escapeHTML(nextStepFootnote)}</span>
      </article>
    </section>
    <section class="metrics-grid" aria-label="Student summary${live ? "" : ", demonstration data"}">
      <article class="metric-card searchable" data-searchable="units enrolled credits"><div class="metric-heading"><span>Units enrolled</span><span class="metric-icon">${icon("book")}</span></div><div class="metric-value">${dashboard.unitsEnrolled} <span>units</span></div><div class="metric-detail"><span class="metric-dash"></span>${escapeHTML(student.semester)}</div></article>
      <article class="metric-card searchable" data-searchable="completed courses academic progress"><div class="metric-heading"><span>Courses completed</span><span class="metric-icon">${icon("check")}</span></div><div class="metric-value">${dashboard.coursesCompleted} <span>courses</span></div><div class="metric-detail"><span class="metric-dash"></span>Previous completed terms</div></article>
      <article class="metric-card searchable" data-searchable="gwa grade average academic"><div class="metric-heading"><span>Previous term GWA</span><span class="metric-icon">${icon("chart")}</span></div><div class="metric-value">${escapeHTML(formatGwa(dashboard.gwa))} <span>GWA</span></div><div class="metric-detail"><span class="metric-dash"></span>${escapeHTML(gwaTermDetail)}</div></article>
      <article class="metric-card metric-card-accent searchable" data-searchable="payments balance assessment"><div class="metric-heading"><span>Account balance</span><span class="metric-icon">${icon("wallet")}</span></div><div class="metric-value">${money(dashboard.balance)} <span>PHP</span></div><div class="metric-detail"><span class="metric-dash"></span>${live ? "Current assessment balance" : "Demo assessment balance"}</div></article>
    </section>
    <section class="student-summary-strip searchable" data-searchable="student profile ${escapeHTML(student.id)} ${escapeHTML(student.program)}">
      <span class="summary-avatar">${escapeHTML(student.initials)}</span><span><strong>${escapeHTML(student.name)}</strong><small>${escapeHTML(student.id)} · ${escapeHTML(student.college)}</small></span>
      <span class="summary-program"><small>PROGRAM</small><strong>${escapeHTML(student.program)}</strong></span>
      <button class="text-link" type="button" data-module="Student profile">View profile ${icon("chevron")}</button>
    </section>
    <section class="dashboard-grid" aria-label="Campus updates and student services">
      <div class="dashboard-main-column">
        <section class="panel calendar-panel searchable" data-searchable="upcoming classes schedule ${dashboard.upcomingClasses.map((item) => `${item.code} ${item.name} ${item.day}`).join(" ")}">
          <div class="panel-header"><div><span class="eyebrow-small">YOUR NEXT CLASSES</span><h2>Coming up</h2></div><button class="subtle-link" type="button" data-module="Class schedule">Full schedule ${icon("chevron")}</button></div>
          <div class="class-list">${classRowsMarkup}</div>${live ? "" : `<div class="panel-bottom-note">${icon("clock")}<span>Times, instructors, and rooms are fictional demonstration details.</span></div>`}
        </section>
        <section class="panel announcements-panel searchable" data-searchable="announcements university news ${news.map((item) => item.title).join(" ")}">
          <div class="panel-header"><div><span class="eyebrow-small">FROM THE UNIVERSITY</span><h2>Latest announcements</h2></div><button class="subtle-link" type="button" data-module="Announcements">All announcements ${icon("chevron")}</button></div>
          ${announcementRows}
        </section>
        <section class="activity-panel searchable" data-searchable="recent student activities enrollment document">
          <div class="panel-header"><div><span class="eyebrow-small">YOUR ACCOUNT</span><h2>Recent activity</h2></div>${live ? "" : `<span class="sample-chip sample-chip-muted">DEMO DATA</span>`}</div>${activityRowsMarkup}
        </section>
      </div>
      <div class="dashboard-side-column">
        <section class="panel services-panel searchable" data-searchable="quick access student services documents records payments">
          <div class="panel-header"><div><span class="eyebrow-small">HERE WHEN YOU NEED IT</span><h2>Student services</h2></div></div>
          <div class="service-list">
            <button class="service-link" type="button" data-module="Document requests"><span class="service-icon service-icon-gold">${icon("file")}</span><span class="service-copy"><strong>Request a document</strong><small>Transcript, certificates, and more</small></span>${icon("chevron","icon service-chevron")}</button>
            <button class="service-link" type="button" data-module="Assessment & payments"><span class="service-icon service-icon-green">${icon("wallet")}</span><span class="service-copy"><strong>Assessment &amp; payments</strong><small>${live ? "Review account records" : "Review your sample account"}</small></span>${icon("chevron","icon service-chevron")}</button>
            <button class="service-link" type="button" data-module="Class schedule"><span class="service-icon service-icon-sage">${icon("calendar")}</span><span class="service-copy"><strong>Class schedule</strong><small>View your weekly timetable</small></span>${icon("chevron","icon service-chevron")}</button>
            <button class="service-link" type="button" data-module="Student services"><span class="service-icon service-icon-cream">${icon("leaf")}</span><span class="service-copy"><strong>Student support</strong><small>Explore campus resources</small></span>${icon("chevron","icon service-chevron")}</button>
          </div>${live ? "" : `<p class="service-disclaimer">Actions and records shown are demonstration-only.</p>`}
        </section>
        <section class="activity-panel searchable" data-searchable="pending requirements library clearance deadline">
          <div class="panel-header"><div><span class="eyebrow-small">KEEP ON TRACK</span><h2>Requirements</h2></div><button class="subtle-link" type="button" data-module="Enrollment">View all</button></div>
          <div class="requirements-list">${requirementRows}</div>
        </section>
        <section class="panel calendar-panel searchable" data-searchable="upcoming university activities campus events">
          <div class="panel-header"><div><span class="eyebrow-small">MARK YOUR CALENDAR</span><h2>Campus activities</h2></div></div>
          ${data.activities.slice(0,2).map((activity) => `<article class="activity-event searchable" data-searchable="${escapeHTML(`${activity.category} ${activity.title} ${activity.detail} ${activity.date}`)}"><span class="event-date"><strong>${escapeHTML(String(activity.date || "—").split(" ")[1]?.replace(",", "") || "—")}</strong><small>${escapeHTML(String(activity.date || "—").split(" ")[0].toUpperCase())}</small></span><span><span class="event-type">${escapeHTML(activity.category.toUpperCase())}${live ? "" : " · DEMO"}</span><strong>${escapeHTML(activity.title)}</strong><small>${escapeHTML(activity.detail)}</small></span></article>`).join("") || `<div class="module-empty compact-empty"><strong>No upcoming activities</strong><p>${live ? "Published academic activities will appear here when available." : "No demonstration activities are available."}</p></div>`}
        </section>
      </div>
    </section>`;
}

function renderStudentIdCard(student, size = "") {
  const portraitSrc = studentPortraitSrc(student);
  const portraitMarkup = portraitSrc
    ? `<img class="demo-id-photo" src="${escapeHTML(portraitSrc)}" width="146" height="205" alt="">`
    : `<div class="demo-id-photo demo-id-photo-fallback" aria-hidden="true"><span>${escapeHTML(student.initials)}</span><small>DEMO PREVIEW</small></div>`;
  return `<div class="demo-id-card ${size}" role="img" aria-label="Demo student ID card for ${escapeHTML(student.name)}. Not valid for identification.">
    <div class="demo-id-card-header"><span class="demo-id-mark">BSU</span><span><strong>BENGUET STATE UNIVERSITY</strong><small>STUDENT IDENTIFICATION · DEMONSTRATION</small></span></div>
    <div class="demo-id-card-content">${portraitMarkup}
      <div class="demo-id-details"><span class="demo-id-label">STUDENT ID</span><strong class="demo-id-number">${escapeHTML(student.id)}</strong>
        <strong class="demo-id-name">${escapeHTML(student.name)}</strong>
        <span class="demo-id-field"><small>PROGRAM</small><strong>${escapeHTML(student.program)}</strong></span>
        <span class="demo-id-field"><small>COLLEGE</small><strong>${escapeHTML(student.college)}</strong></span>
        <span class="demo-id-field-pair"><span class="demo-id-field"><small>YEAR LEVEL</small><strong>${escapeHTML(student.yearLevel)}</strong></span><span class="demo-id-field"><small>ACADEMIC YEAR</small><strong>${escapeHTML(student.academicYear)}</strong></span></span>
      </div>
    </div>
    <div class="demo-id-watermark" aria-hidden="true">DEMO — NOT VALID FOR IDENTIFICATION</div>
    <div class="demo-id-footer"><span>FICTIONAL STUDENT PROFILE</span><span>NOT UNIVERSITY-ISSUED</span></div>
  </div>`;
}

function renderProfile() {
  const student = data.student;
  const live = isLiveStudentData();
  return `<div class="module-cards">
    <article class="module-card profile-card module-card-wide">${cardHeading("Student identity", live ? "Your verified account and authorized student record." : "Your demonstration student record.", "user")}
      <div class="profile-identity"><span class="profile-large-avatar">${escapeHTML(student.initials)}</span><span><strong>${escapeHTML(student.name)}</strong><small>${escapeHTML(student.program)} · ${escapeHTML(student.yearLevel)}</small><span class="profile-id">${escapeHTML(student.id)}</span></span>${statusBadge(live ? (data.hasStudentRecord ? "Active account" : "Student record not linked") : "Active demo account")}</div>
      <div class="profile-fields"><div><small>COLLEGE</small><strong>${escapeHTML(student.college)}</strong></div><div><small>PROGRAM</small><strong>${escapeHTML(student.program)}</strong></div><div><small>YEAR LEVEL</small><strong>${escapeHTML(student.yearLevel)}</strong></div><div><small>ACADEMIC YEAR</small><strong>${escapeHTML(student.academicYear)}</strong></div><div><small>SEMESTER</small><strong>${escapeHTML(student.semester)}</strong></div><div><small>ENROLLMENT STATUS</small><strong>${escapeHTML(student.status)}</strong></div></div>
    </article>
    ${live ? "" : `<article class="module-card module-card-wide demo-id-section">${cardHeading("My Student ID", "A fictional student card for this portal demonstration.", "user")}
      <div class="demo-id-card-wrap">${renderStudentIdCard(student)}</div>
      <div class="demo-id-actions"><button class="button button-secondary" type="button" data-action="view-demo-id">View enlarged ID</button><button class="button button-primary" type="button" data-action="download-demo-id">Download Demo ID</button></div>
      <p class="demo-id-disclaimer">DEMO — NOT VALID FOR IDENTIFICATION. This fictional card is not university-issued and is not connected to any BSU identification system.</p>
    </article>`}
    <article class="module-card">${cardHeading("Contact information", live ? "Update the contact details on your student record." : "Edit sample contact details in this browser preview.", "file")}
      <form class="demo-form" id="contact-form"><label>Email address<input name="email" type="${live ? "text" : "email"}" value="${escapeHTML(student.email)}" ${live ? "readonly aria-describedby=\"contact-email-help\"" : "required"} autocomplete="email"></label>${live ? `<p class="form-help" id="contact-email-help">Email is managed by your authenticated account and is not stored in the student-record table.</p>` : ""}<label>Mobile number<input name="phone" type="tel" value="${escapeHTML(student.phone)}" ${live ? "" : "required "}autocomplete="tel"></label><label>Current address<input name="address" value="${escapeHTML(student.address)}" ${live ? "" : "required "}autocomplete="street-address"></label><button class="button button-primary" type="submit"${live && !data.hasStudentRecord ? " disabled" : ""}>${live ? "Save contact details" : "Save demo contact details"}</button><p class="form-help">${live ? data.hasStudentRecord ? "Changes are saved to your authenticated student record." : "Your account has no linked student record. Contact the portal administrator to request record linkage." : "Changes only update this demonstration session; no server or student record is modified."}</p></form>
    </article>
    ${live ? "" : `<dialog class="demo-id-dialog" id="student-id-dialog" aria-label="Enlarged demo student ID">${renderStudentIdCard(student, "demo-id-card-large")}<button class="button button-secondary demo-id-dialog-close" type="button" data-action="close-demo-id">Close preview</button></dialog>`}</div>`;
}

function renderEnrollment() {
  const live = isLiveStudentData();
  const courses = data.courses;
  const requirements = data.requirements.map((item) => `<div class="requirement-row"><span class="requirement-check ${item.status === "Complete" ? "is-complete" : ""}">${item.status === "Complete" ? icon("check") : icon("clock")}</span><span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.due)}</small></span>${statusBadge(item.status)}</div>`).join("");
  const rows = courses.map((course) => `<tr><td data-label="Course code">${escapeHTML(course.code)}</td><td data-label="Subject">${escapeHTML(course.title)}</td><td data-label="Units">${course.units}</td><td data-label="Schedule">${escapeHTML(course.days.join(", "))} · ${escapeHTML(course.start)}</td><td data-label="Status">${statusBadge(live ? (course.enrollmentCourseStatus === "enrolled" ? "Enrolled" : course.enrollmentCourseStatus) : "Enrolled")}</td></tr>`);
  return `<div class="module-stat-row"><article class="module-stat"><small>ENROLLMENT STATUS</small><strong>${escapeHTML(data.student.status)}</strong>${statusBadge(data.student.status)}</article><article class="module-stat"><small>REGISTERED SUBJECTS</small><strong>${courses.length} subjects</strong><span>${data.dashboard.unitsEnrolled} total units</span></article><article class="module-stat"><small>TERM</small><strong>${escapeHTML(data.student.semester)}</strong><span>AY ${escapeHTML(data.student.academicYear)}</span></article></div>
    ${live ? "" : `<section class="workflow-preview"><span class="eyebrow-small">ENROLLMENT PROGRESS · DEMO WORKFLOW</span><ol class="workflow-steps"><li class="step-done"><span>${icon("check")}</span><strong>Student information</strong></li><li class="step-done"><span>${icon("check")}</span><strong>Adviser approval</strong></li><li class="step-done"><span>${icon("check")}</span><strong>Course registration</strong></li><li class="step-current"><span>4</span><strong>Clearance review</strong></li></ol><p>Demonstration progress only; no enrollment submission is sent to the university.</p></section>`}
    <article class="module-card module-card-wide">${cardHeading("Registered subjects", `${escapeHTML(data.student.semester)} · ${data.dashboard.unitsEnrolled} units`, "book")}${buildTable(["Course code","Subject","Units","Schedule","Status"],rows,live ? "Registered courses" : "Demonstration enrolled courses")}</article>
    <article class="module-card module-card-wide">${cardHeading("Enrollment requirements", live ? "Requirements recorded for your current enrollment." : "Sample clearances for the current registration.", "check")}${requirements ? `<div class="requirements-list">${requirements}</div>` : `<div class="module-empty"><strong>No requirements recorded</strong><p>${live ? "Requirements will appear here when assigned to your enrollment." : "No demonstration requirements are available."}</p></div>`}</article>
    ${live ? "" : `<div class="module-card-footnote">All subjects, status indicators, dates, and enrollment progress on this page are fictional demo information.</div>`}`;
}

function renderAcademicRecords() {
  const completedSemesters = data.semesters.filter((semester) => semester.status === "Completed");
  if (!completedSemesters.length) {
    return `<div class="module-empty"><span class="empty-state-icon">${icon("file")}</span><strong>No completed academic terms</strong><p>${isLiveStudentData() ? "Finalized academic course records will appear here when posted." : "Completed semester course records will appear here once finalized."}</p></div>`;
  }
  const rowsFor = (semester) => semester.grades.map((course) => `<tr><td data-label="Course code">${escapeHTML(course.code)}</td><td data-label="Course title">${escapeHTML(course.title)}</td><td data-label="Units">${course.units}</td><td data-label="Grade">${escapeHTML(course.grade)}</td><td data-label="Result">${statusBadge(course.status)}</td></tr>`);
  const current = completedSemesters[0];
  return `<div class="module-toolbar"><label>Academic term<select id="records-semester">${completedSemesters.map((semester) => `<option value="${escapeHTML(semester.id)}">${escapeHTML(semester.label)}</option>`).join("")}</select></label><button class="button button-secondary" type="button" data-action="print">Print selected record ${icon("file")}</button></div>
    <div class="module-stat-row" id="records-summary">${semesterSummary(current)}</div><article class="module-card module-card-wide" id="records-table">${cardHeading("Semester course record", current.label, "file")}${buildTable(["Course code","Course title","Units earned","Grade","Result"],rowsFor(current),isLiveStudentData() ? "Completed academic records" : "Demonstration academic history")}</article>
    ${isLiveStudentData() ? "" : `<div class="module-card-footnote">Sample academic history; official transcripts and university records are not represented.</div>`}`;
}

function semesterSummary(semester) {
  return `<article class="module-stat"><small>TERM STATUS</small><strong>${escapeHTML(semester.status)}</strong></article><article class="module-stat"><small>UNITS EARNED</small><strong>${semester.units} units</strong></article><article class="module-stat"><small>TERM GWA</small><strong>${escapeHTML(formatGwa(semester.gwa))}</strong></article>`;
}

function renderAttendance() {
  if (!isLiveStudentData()) {
    return `<div class="module-empty attendance-empty" role="status"><span class="empty-state-icon">${icon("check")}</span><strong>Attendance is not included in the demo data</strong><p>No sample attendance records are shown for demo accounts.</p></div>`;
  }

  if (!data.attendanceSummary || !Array.isArray(data.attendanceHistory)) {
    return `<div class="module-empty attendance-empty" role="alert"><span class="empty-state-icon">${icon("file")}</span><strong>Attendance data is unavailable</strong><p>Attendance could not be loaded with your student records. Please try again later.</p></div>`;
  }

  const summary = data.attendanceSummary;
  const history = data.attendanceHistory;
  const validStatuses = new Set(["present", "absent", "late"]);
  const statusLabels = { present: "Present", absent: "Absent", late: "Late" };
  const statusClasses = {
    present: "role-status-present",
    absent: "role-status-absent",
    late: "role-status-late"
  };
  const percentage = Number.isFinite(summary.percentage) ? `${summary.percentage.toFixed(1)}%` : "—";
  const rows = history.map((record) => {
    const status = validStatuses.has(record.status) ? record.status : "";
    const badge = status
      ? `<span class="status-badge ${statusClasses[status]}">${statusLabels[status]}</span>`
      : `<span class="status-badge status-neutral">Unknown</span>`;
    const course = record.section ? `${record.course} · ${record.section}` : record.course;
    return `<tr><td data-label="Date">${escapeHTML(record.date)}</td><td data-label="Course / section">${escapeHTML(course)}</td><td data-label="Class session">${escapeHTML(record.session)}</td><td data-label="Status">${badge}</td></tr>`;
  });
  const recordLimit = Number.isFinite(summary.recordLimit) ? summary.recordLimit : 100;
  const validRecordCount = Number.isFinite(summary.total) ? summary.total : history.length;

  return `<section class="module-stat-row attendance-stat-grid" aria-label="Attendance summary">
      <article class="module-stat module-stat-highlight"><small>ATTENDANCE RATE</small><strong>${percentage}</strong><span>Present ÷ valid records</span></article>
      <article class="module-stat"><small>PRESENT</small><strong>${summary.present}</strong><span>Recorded as present</span></article>
      <article class="module-stat"><small>ABSENT</small><strong>${summary.absent}</strong><span>Recorded as absent</span></article>
      <article class="module-stat"><small>LATE</small><strong>${summary.late}</strong><span>Reported separately</span></article>
    </section>
    <p class="attendance-scope-note">Showing ${validRecordCount} valid attendance record${validRecordCount === 1 ? "" : "s"} from the latest up to ${recordLimit}. Rate is present ÷ valid records; late entries are reported separately.</p>
    <article class="module-card attendance-history-card">${cardHeading("Attendance history", "Sessions recorded for your authenticated student account.", "calendar")}
      ${history.length
        ? buildTable(["Date", "Course / section", "Class session", "Status"], rows, "Student attendance history")
        : `<div class="module-empty attendance-empty" role="status"><span class="empty-state-icon">${icon("calendar")}</span><strong>No attendance records yet</strong><p>Attendance history will appear here when it is recorded for your classes.</p></div>`}
    </article>`;
}

function renderGrades() {
  const live = isLiveStudentData();
  const rawRows = (data.rawAssessments || []).map((assessment) => `<tr><td data-label="Course">${escapeHTML(assessment.courseCode)}</td><td data-label="Assessment">${escapeHTML(assessment.title)}</td><td data-label="Category">${escapeHTML(assessment.category)}</td><td data-label="Score">${assessment.earnedPoints == null ? "Not posted" : escapeHTML(assessment.earnedPoints)}</td><td data-label="Maximum">${escapeHTML(assessment.maxPoints)}</td><td data-label="Due">${escapeHTML(assessment.dueDate)}</td></tr>`);
  const rawAssessmentTable = live
    ? `<article class="module-card module-card-wide">${cardHeading("Assessment scores", "Raw scores entered for your registered classes. No overall grade is calculated here.", "chart")}${buildTable(["Course","Assessment","Category","Score","Maximum","Due"],rawRows,"Live assessment scores")}</article>`
    : "";
  if (!data.semesters.length) {
    return `${live ? "" : `<div class="module-empty"><span class="empty-state-icon">${icon("chart")}</span><strong>No semester grades available</strong><p>Course grade records will appear here once a semester is available.</p></div>`}${rawAssessmentTable}`;
  }
  const options = data.semesters.map((semester) => `<option value="${escapeHTML(semester.id)}">${escapeHTML(semester.label)}</option>`).join("");
  const semester = data.semesters[0];
  return `<div class="module-toolbar"><label>Semester<select id="grades-semester">${options}</select></label><div class="grade-summary"><small>TERM GWA</small><strong id="grades-gwa">${escapeHTML(formatGwa(semester.gwa))}</strong><span id="grades-status">${escapeHTML(semester.status)}</span></div></div>
    <article class="module-card module-card-wide" id="grades-table">${cardHeading("Course grades", semester.label, "chart")}${buildGradesTable(semester)}</article>
    ${rawAssessmentTable}
    ${live ? "" : `<div class="module-card-footnote">Grades and grade statuses are fictional demonstration records. GWA is shown only for completed terms.</div>`}`;
}

function buildGradesTable(semester) {
  const rows = semester.grades.map((course) => `<tr><td data-label="Course code">${escapeHTML(course.code)}</td><td data-label="Subject">${escapeHTML(course.title)}</td><td data-label="Units">${course.units}</td><td data-label="Grade">${escapeHTML(course.grade)}</td><td data-label="Status">${statusBadge(course.status)}</td></tr>`);
  return buildTable(["Course code","Subject","Units","Grade","Status"],rows,isLiveStudentData() ? "Student semester grades" : "Demonstration semester grades");
}

function renderSchedule() {
  const days = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  const scheduleRows = data.courses.map((course) => {
    const meetings = course.meetings?.length
      ? course.meetings.map((meeting) => `${meeting.day} ${meeting.start}–${meeting.end} · ${meeting.room}`).join("; ")
      : `${course.days.join(", ")} · ${course.start}–${course.end} · ${course.room}`;
    return `<tr><td data-label="Course">${escapeHTML(course.code)} · ${escapeHTML(course.title)}</td><td data-label="Weekdays">${escapeHTML(course.days.join(", "))}</td><td data-label="Time">${escapeHTML(meetings)}</td><td data-label="Room">${escapeHTML(course.room)}</td><td data-label="Instructor">${escapeHTML(course.instructor)}</td></tr>`;
  });
  return `<div class="schedule-toolbar"><div class="schedule-day-tabs" role="tablist" aria-label="Choose a weekday">${days.map((day) => `<button type="button" role="tab" class="filter-chip ${day === selectedScheduleDay ? "is-selected" : ""}" aria-selected="${day === selectedScheduleDay}" data-schedule-day="${day}">${day}</button>`).join("")}</div><span class="panel-label">AY ${escapeHTML(data.student.academicYear)}${isLiveStudentData() ? "" : " · DEMO"}</span></div>
    <div id="schedule-day-content">${renderScheduleDay(selectedScheduleDay)}</div>
    <article class="module-card module-card-wide weekly-schedule-card">${cardHeading("Weekly course overview", "Registered courses and their scheduled weekdays.", "calendar")}${buildTable(["Course","Weekdays","Time","Room","Instructor"],scheduleRows,isLiveStudentData() ? "Weekly class schedule" : "Demonstration weekly timetable")}</article>`;
}

function renderScheduleDay(day) {
  const classes = data.courses.flatMap((course) => {
    const meetings = course.meetings?.length
      ? course.meetings.filter((meeting) => meeting.day === day).map((meeting) => ({ ...course, ...meeting }))
      : course.days.includes(day) ? [course] : [];
    return meetings;
  }).sort((a, b) => parseTimeMinutes(a.start) - parseTimeMinutes(b.start) || a.start.localeCompare(b.start));
  if (!classes.length) return `<div class="module-empty"><span class="empty-state-icon">${icon("calendar")}</span><strong>No classes scheduled</strong><p>${isLiveStudentData() ? `No registered classes are scheduled on ${escapeHTML(day)}.` : `There are no demonstration classes on ${escapeHTML(day)}.`}</p></div>`;
  return `<div class="daily-schedule">${classes.map((course) => `<article class="daily-class"><div class="daily-class-time"><strong>${escapeHTML(course.start)}</strong><span>${escapeHTML(course.end)}</span></div><span class="daily-class-rule"></span><div class="daily-class-info"><span class="news-category">${escapeHTML(course.code)} · ${course.units} UNITS</span><h2>${escapeHTML(course.title)}</h2><p>${escapeHTML(course.instructor)} · ${escapeHTML(course.room)}</p></div></article>`).join("")}</div>`;
}

function renderPayments() {
  const live = isLiveStudentData();
  const fees = data.assessment.fees.map((fee) => `<tr><td data-label="Fee">${escapeHTML(fee.item)}</td><td data-label="Amount">${money(fee.amount)}</td></tr>`);
  const payments = data.assessment.payments.map((payment) => `<tr><td data-label="Reference">${escapeHTML(payment.reference)}</td><td data-label="Date">${escapeHTML(payment.date)}</td><td data-label="Method">${escapeHTML(payment.method)}</td><td data-label="Amount">${money(payment.amount)}</td><td data-label="Status">${statusBadge(payment.status)}</td></tr>`);
  const paymentCount = data.assessment.payments.length;
  return `<div class="module-stat-row"><article class="module-stat"><small>ASSESSED FEES</small><strong>${money(data.assessment.total)}</strong><span>${escapeHTML(data.student.semester)}${live ? "" : " · demo"}</span></article><article class="module-stat"><small>PAYMENTS POSTED</small><strong>${money(data.assessment.paid)}</strong><span>${paymentCount} transaction${paymentCount === 1 ? "" : "s"}</span></article><article class="module-stat module-stat-highlight"><small>OUTSTANDING BALANCE</small><strong>${money(data.assessment.balance)}</strong>${statusBadge(data.assessment.balance > 0 ? "Pending" : "Paid")}</article></div>
    <div class="module-toolbar"><span class="form-help">${live ? "Assessment and payment records are read-only." : "Demonstration assessment · no payment action is connected."}</span><button class="button button-secondary" type="button" data-action="print">Print statement ${icon("file")}</button></div>
    <article class="module-card module-card-wide">${cardHeading("Tuition and fee breakdown", `${escapeHTML(data.student.semester)} · ${escapeHTML(data.student.academicYear)}`, "wallet")}${buildTable(["Assessment item","Amount"],fees,live ? "Assessment fee breakdown" : "Demonstration fee breakdown")}<div class="assessment-total"><span>Total assessed</span><strong>${money(data.assessment.total)}</strong></div></article>
    <article class="module-card module-card-wide">${cardHeading("Payment history", live ? "Transactions recorded for your account." : "Sample transactions with fictional references.", "check")}${buildTable(["Reference","Date","Method","Amount","Status"],payments,live ? "Payment history" : "Demonstration payment history")}</article>`;
}

function renderAnnouncements() {
  const live = isLiveStudentData();
  const categories = ["All", ...new Set(data.announcements.map((item) => item.category))];
  const cards = data.announcements.map((item) => `<article class="announcement-card searchable" data-announcement-category="${escapeHTML(item.category)}" data-searchable="${escapeHTML(`${item.category} ${item.title} ${item.description} ${item.date}`)}">
    <div class="announcement-card-top"><span class="announcement-category">${escapeHTML(item.category)}</span><time>${escapeHTML(item.date)}</time></div><h2>${escapeHTML(item.title)}</h2><p>${escapeHTML(item.description)}</p>
    ${item.url ? `<a class="text-link announcement-link" href="${escapeHTML(item.url)}" target="_blank" rel="noreferrer">Read more ${icon("arrow-up-right")}</a>` : live ? "" : `<span class="demo-notice-label">DEMONSTRATION NOTICE · NOT AN OFFICIAL UNIVERSITY ANNOUNCEMENT</span>`}</article>`).join("");
  return `<div class="announcement-filters" role="group" aria-label="Filter announcements">${categories.map((category) => `<button class="filter-chip ${category === announcementCategory ? "is-selected" : ""}" type="button" data-announcement-filter="${escapeHTML(category)}" aria-pressed="${category === announcementCategory}">${escapeHTML(category)}</button>`).join("")}</div><div class="announcement-list">${cards || `<div class="module-empty"><strong>No announcements</strong><p>${live ? "Published announcements for your account will appear here." : "No demonstration announcements are available."}</p></div>`}</div>${live ? "" : `<p class="module-card-footnote">Public BSU stories link to bsu.edu.ph. Notices marked demonstration are fictional and not official announcements.</p>`}`;
}

function renderNotifications() {
  const live = isLiveStudentData();
  const list = data.notifications.map((item) => `<article class="notification-card searchable ${item.unread ? "is-unread" : ""}" data-notification-id="${escapeHTML(item.id)}" data-searchable="${escapeHTML(`${item.category} ${item.title} ${item.detail}`)}"><span class="notification-state-dot ${item.unread ? "is-unread" : ""}" aria-label="${item.unread ? "Unread" : "Read"}"></span><div class="notification-card-content"><div class="notification-card-top"><span class="news-category">${escapeHTML(item.category.toUpperCase())}${live ? "" : " · DEMO"}</span><time>${escapeHTML(item.date)}</time></div><h2>${escapeHTML(item.title)}</h2><p>${escapeHTML(item.detail)}</p></div>${item.unread ? `<button class="button button-secondary notification-read-button" type="button" data-action="mark-read" data-notification-id="${escapeHTML(item.id)}">Mark read</button>` : `<span class="read-label">Read</span>`}</article>`).join("");
  return `<div class="module-toolbar"><span class="form-help">${data.notifications.filter((item) => item.unread).length} unread${live ? "" : " · fictional account notifications"}</span>${data.notifications.some((item) => item.unread) ? `<button class="button button-secondary" type="button" data-action="mark-all-read">Mark all as read</button>` : ""}</div><div class="notification-list">${list || `<div class="module-empty"><strong>No notifications</strong><p>${live ? "Notifications sent to your account will appear here." : "No demonstration notifications are available."}</p></div>`}</div>`;
}

function renderServices() {
  const live = isLiveStudentData();
  return `<div class="service-directory">${data.services.map((service, index) => `<article class="module-card service-directory-card">${cardHeading(service.name, service.description, ["file","book","user","check","wallet","settings"][index % 6])}<p class="service-contact">${escapeHTML(service.contact)}</p>${live ? (service.actionUrl ? `<a class="button button-secondary" href="${escapeHTML(service.actionUrl)}" target="_blank" rel="noreferrer">${escapeHTML(service.action || "Open resource")} ${icon("chevron")}</a>` : "") : `<button class="button button-secondary" type="button" data-service-action="${escapeHTML(service.action)}">${escapeHTML(service.action)} ${icon("chevron")}</button>`}</article>`).join("") || `<div class="module-empty"><strong>No services available</strong><p>${live ? "Published student services will appear here when available." : "No demonstration services are available."}</p></div>`}</div>${live ? "" : `<p class="module-card-footnote">Service names and contact routes are provided as demonstration content; confirm current services with BSU.</p>`}`;
}

function renderDocumentRequests() {
  const live = isLiveStudentData();
  const requestRows = data.documentRequests.map((request) => `<tr><td data-label="Reference">${escapeHTML(request.reference)}</td><td data-label="Document">${escapeHTML(request.document)}</td><td data-label="Submitted">${escapeHTML(request.submitted)}</td><td data-label="Status">${statusBadge(request.status)}</td><td data-label="Next step">${escapeHTML(request.eta)}</td></tr>`);
  const documentOptions = live
    ? data.documentTypes.map((type) => `<option value="${escapeHTML(type.id)}">${escapeHTML(type.name)}</option>`).join("")
    : ["Certificate of Enrollment", "Copy of Grades", "Transcript of Records", "Certificate of Good Moral Character"].map((name) => `<option>${name}</option>`).join("");
  return `<div class="document-layout"><article class="module-card">${cardHeading("New document request", live ? "Submit a request to the authorized student-services office." : "Submit a local demonstration request.", "file")}${live && !data.documentTypes.length ? `<div class="module-empty"><strong>No request types are available</strong><p>Contact the Registrar to confirm which documents can currently be requested.</p></div>` : `<form class="demo-form" id="document-request-form"><label>Document type<select name="document" required><option value="">Choose a document</option>${documentOptions}</select></label><label>Purpose of request<textarea name="purpose" rows="3" ${live ? "" : "required "}minlength="8" placeholder="Briefly describe why you need this document"></textarea></label>${live ? "" : `<label class="checkbox-label"><input type="checkbox" name="acknowledge" required><span>I understand this is a demonstration; it will not be sent to the Registrar.</span></label>`}<button class="button button-primary" type="submit">${live ? "Submit request" : "Create demo request"}</button><p class="form-help">${live ? "Your request will be saved to your authenticated account and processed by authorized staff." : "The new request is held in page memory only and disappears when the page reloads."}</p></form>`}</article>
    <article class="module-card">${cardHeading("Request guidance", live ? "Check current instructions with the responsible office." : "Typical information to check before requesting a document.", "clock")}<div class="info-list"><p><strong>Processing time</strong><span>${live ? "Shown when provided by the document type." : "Illustrative estimates only; confirm with the Registrar."}</span></p><p><strong>Claiming documents</strong><span>Bring your valid university ID when collecting in person.</span></p><p><strong>Request status</strong><span>${live ? "The latest processing status appears in your request history." : "Statuses below are sample records with fictional references."}</span></p></div></article></div>
    <article class="module-card module-card-wide request-history" id="request-history">${cardHeading("Request history", live ? `Requests submitted by ${data.student.name}.` : `Sample document requests for ${data.student.name}.`, "file")}${buildTable(["Reference","Document","Submitted","Status","Next step"],requestRows,live ? "Student document requests" : "Demonstration document requests")}</article>`;
}

function renderSettings() {
  const live = isLiveStudentData();
  const preferences = data.settings.preferences.map((preference) => `<div class="preference-row"><span><strong>${escapeHTML(preference.label)}</strong><small>${escapeHTML(preference.detail)}</small></span><button class="toggle-button ${preference.enabled ? "is-on" : ""}" type="button" role="switch" aria-checked="${preference.enabled}" aria-label="${escapeHTML(preference.label)}" data-setting-toggle="${escapeHTML(preference.id)}"><span></span></button></div>`).join("");
  return `<div class="module-cards"><article class="module-card">${cardHeading("Notification preferences", live ? "Save preferences for your authenticated account." : "Change sample preferences in this browser session.", "bell")}<div class="preferences-list">${preferences}</div><p class="form-help">${live ? "Preferences are stored in Supabase for this account." : "These switches are not connected to email or university notification services."}</p></article>
    <article class="module-card">${cardHeading("Profile settings", live ? "Your authenticated identity and contact information." : "Demonstration identity and contact details.", "user")}<div class="settings-summary"><p><small>STUDENT</small><strong>${escapeHTML(data.student.name)}</strong></p><p><small>STUDENT ID</small><strong>${escapeHTML(data.student.id)}</strong></p><p><small>EMAIL</small><strong>${escapeHTML(data.student.email)}</strong></p><p><small>ACCOUNT MODE</small><strong>${live ? "Authenticated · Supabase" : "Local demo · no authentication"}</strong></p></div><button class="button button-secondary" type="button" data-module="Student profile">Edit profile details ${icon("chevron")}</button></article>
    <article class="module-card">${cardHeading("Password and security", "Account credentials are managed by Supabase Auth.", "settings")}<div class="module-empty settings-security-state"><span class="empty-state-icon">${icon("check")}</span><strong>Secure account settings</strong><p>Password management and recovery use the authenticated university portal.</p></div><button class="button button-secondary" type="button" data-action="security-info">View security information</button></article></div>`;
}

function renderModuleContent(moduleName) {
  switch (moduleName) {
    case "Student profile": return renderProfile();
    case "Enrollment": return renderEnrollment();
    case "Academic records": return renderAcademicRecords();
    case "Class schedule": return renderSchedule();
    case "Attendance": return renderAttendance();
    case "Grades": return renderGrades();
    case "Assessment & payments": return renderPayments();
    case "Announcements": return renderAnnouncements();
    case "Notifications": return renderNotifications();
    case "Student services": return renderServices();
    case "Document requests": return renderDocumentRequests();
    case "Account settings": return renderSettings();
    default: return "";
  }
}

function updateNotificationUI() {
  if (!data || activePortalRole !== "student") return;
  const unread = data.notifications.filter((item) => item.unread).length;
  const counter = document.querySelector("#sidebar-notification-count");
  counter.textContent = unread ? String(unread) : "";
  counter.hidden = unread === 0;
  document.querySelector(".notification-dot").hidden = unread === 0;
  document.querySelector("#notification-popover-list").innerHTML = data.notifications.slice(0, 3).map((item) => `
    <button class="notification-popover-item ${item.unread ? "is-unread" : ""}" type="button" data-module="Notifications">
      <span class="priority-dot ${item.unread ? "priority-gold" : ""}"></span><span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.detail)}</small><time>${escapeHTML(item.date)}</time></span>
    </button>`).join("");
  const notificationPageLink = document.querySelector(".mobile-bottom-nav [data-module='Notifications']");
  if (notificationPageLink) {
    notificationPageLink.dataset.unread = unread ? String(unread) : "";
    notificationPageLink.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
  }
}

function syncHeaderStudent() {
  if (!data || activePortalRole !== "student") return;
  document.querySelector("#profile-avatar").textContent = data.student.initials;
  document.querySelector("#profile-name").textContent = data.student.name;
  document.querySelector("#profile-id").textContent = data.student.id;
  document.querySelector("#profile-menu-name").textContent = data.student.name;
  document.querySelector("#profile-menu-program").textContent = `${data.student.program} · ${isLiveStudentData() ? "authenticated account" : "demo account"}`;
  const popoverSubtitle = document.querySelector("#notification-popover-subtitle");
  if (popoverSubtitle) popoverSubtitle.textContent = `${isLiveStudentData() ? "ACCOUNT NOTIFICATIONS" : "DEMO DATA"} · ${data.student.name}`;
  updateNotificationUI();
}

async function renderModule(moduleName, updateHistory = true) {
  const page = activePages[moduleName];
  if (!page) return;
  currentModule = moduleName;

  if (activePortalRole !== "student") {
    const renderSequence = ++roleRenderSequence;
    const roleDashboards = window.BSUPortalRoleDashboards;
    const roleTitle = activePortalRole === "teacher" ? "Teacher portal" : "Faculty & Staff portal";
    const target = moduleName === "Dashboard" ? dashboardView : moduleView;
    dashboardView.hidden = moduleName !== "Dashboard";
    moduleView.hidden = moduleName === "Dashboard";
    pageTitle.innerHTML = `${roleTitle} <span class="context-divider">/</span> ${moduleName === "Dashboard" ? "Overview" : escapeHTML(moduleName)}`;
    if (moduleName !== "Dashboard") {
      moduleView.innerHTML = `<div class="module-heading"><div class="eyebrow"><span class="eyebrow-line"></span> ${escapeHTML(page.category)}</div><h1>${escapeHTML(moduleName)}<span class="heading-period">.</span></h1><p>${escapeHTML(page.description)}</p></div><div id="module-content"><div class="role-panel" role="status">Loading authorized records...</div></div>`;
    } else {
      dashboardView.innerHTML = `<div class="role-panel" role="status">Loading your authorized dashboard...</div>`;
    }

    try {
      const content = await roleDashboards.render(moduleName);
      if (renderSequence !== roleRenderSequence) return;
      if (moduleName === "Dashboard") {
        target.innerHTML = content;
      } else {
        moduleView.querySelector("#module-content").innerHTML = content;
      }
    } catch (error) {
      const errorContent = roleDashboards.showError(error);
      if (renderSequence !== roleRenderSequence) return;
      if (moduleName === "Dashboard") target.innerHTML = errorContent;
      else moduleView.querySelector("#module-content").innerHTML = errorContent;
    }
  } else {
    if (!data) {
      showToast("The Supabase demo dataset is not loaded.");
      return;
    }
    if (moduleName === "Dashboard") {
      dashboardView.innerHTML = renderDashboard();
      dashboardView.hidden = false;
      moduleView.hidden = true;
      pageTitle.innerHTML = `Student portal <span class="context-divider">/</span> Overview`;
    } else {
      dashboardView.hidden = true;
      moduleView.hidden = false;
      pageTitle.innerHTML = `Student portal <span class="context-divider">/</span> ${escapeHTML(moduleName)}`;
      moduleView.innerHTML = `<div class="module-heading"><div class="eyebrow"><span class="eyebrow-line"></span> ${escapeHTML(page.category)}</div><h1>${escapeHTML(moduleName)}<span class="heading-period">.</span></h1><p>${escapeHTML(page.description)}</p></div>
        ${isLiveStudentData() ? `<div class="module-demo-banner live-data-banner" role="note"><span class="demo-dot"></span><span><strong>LIVE ACCOUNT DATA</strong> · Records are loaded from Supabase using your authenticated account.</span></div>` : `<div class="module-demo-banner" role="note"><span class="demo-dot"></span><span><strong>DEMO DATA</strong> · Fictional student information and transactions. No university system is connected.</span></div>`}
        <div id="module-content">${renderModuleContent(moduleName)}</div>`;
    }
  }

  document.querySelectorAll("[data-module]").forEach((control) => {
    const isCurrent = control.dataset.module === moduleName;
    if (control.classList.contains("nav-link") || control.closest(".mobile-bottom-nav")) {
      control.classList.toggle("is-active", isCurrent);
      if (isCurrent) control.setAttribute("aria-current", "page");
      else control.removeAttribute("aria-current");
    }
  });

  closePopovers();
  setSidebarOpen(false);
  searchBox.classList.remove("is-search-open");
  searchInput.value = "";
  announcementCategory = "All";
  applySearch("");
  if (updateHistory) {
    const hash = moduleName === "Dashboard" ? "" : `#${slugify(moduleName)}`;
    window.history.pushState({ moduleName }, "", `${window.location.pathname}${window.location.search}${hash}`);
  }
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  window.requestAnimationFrame(updatePageScrollControls);
}

function applySearch(rawQuery) {
  const query = rawQuery.trim().toLocaleLowerCase();
  const activeView = dashboardView.hidden ? moduleView : dashboardView;
  const filtered = [...activeView.querySelectorAll(".searchable, .module-card, .data-table tbody tr, .preference-row")];
  let visibleCount = 0;
  filtered.forEach((item) => {
    const matchesText = `${item.dataset.searchable || ""} ${item.textContent}`.toLocaleLowerCase().includes(query);
    const matchesCategory = !item.dataset.announcementCategory || announcementCategory === "All" || item.dataset.announcementCategory === announcementCategory;
    const matches = matchesText && matchesCategory;
    item.classList.toggle("is-filtered-out", !matches);
    if (matches) visibleCount += 1;
  });
  if (!filtered.length && !dashboardView.hidden && query) {
    const searchableSections = [...activeView.children].filter((item) => item.matches(".searchable"));
    searchableSections.forEach((item) => {
      const matches = `${item.dataset.searchable || ""} ${item.textContent}`.toLocaleLowerCase().includes(query);
      item.classList.toggle("is-filtered-out", !matches);
      if (matches) visibleCount += 1;
    });
  }
  let emptyMessage = activeView.querySelector(".no-results");
  if (query && filtered.length && visibleCount === 0) {
    if (!emptyMessage) {
      emptyMessage = document.createElement("p");
      emptyMessage.className = "no-results";
      emptyMessage.setAttribute("role", "status");
      emptyMessage.textContent = "No matching content. Try another search.";
      activeView.append(emptyMessage);
    }
  } else if (emptyMessage) {
    emptyMessage.remove();
  }
}

function refreshSemester(select, target, type) {
  const semester = data.semesters.find((item) => item.id === select.value);
  if (!semester) return;
  if (type === "grades") {
    document.querySelector("#grades-gwa").textContent = formatGwa(semester.gwa);
    document.querySelector("#grades-status").textContent = semester.status;
    document.querySelector("#grades-table").innerHTML = `${cardHeading("Course grades", semester.label, "chart")}${buildGradesTable(semester)}`;
  } else {
    document.querySelector("#records-summary").innerHTML = semesterSummary(semester);
    const rows = semester.grades.map((course) => `<tr><td data-label="Course code">${escapeHTML(course.code)}</td><td data-label="Course title">${escapeHTML(course.title)}</td><td data-label="Units earned">${course.units}</td><td data-label="Grade">${escapeHTML(course.grade)}</td><td data-label="Result">${statusBadge(course.status)}</td></tr>`);
    target.innerHTML = `${cardHeading("Semester course record", semester.label, "file")}${buildTable(["Course code","Course title","Units earned","Grade","Result"],rows,isLiveStudentData() ? "Completed academic records" : "Demonstration academic history")}`;
  }
  applySearch(searchInput.value);
}

async function refreshLiveStudentPortal() {
  const studentLive = window.BSUPortalStudentLive;
  if (!studentLive || !supabaseClient || !authenticatedStudentProfile) {
    throw new Error("The authenticated student session is unavailable.");
  }
  const { data: authData, error } = await supabaseClient.auth.getUser();
  if (error) throw new Error(`Could not verify the student session: ${error.message}`);
  if (!authData?.user) throw new Error("The student session has expired. Sign in again.");
  data = await studentLive.load(supabaseClient, authenticatedStudentProfile, authData.user);
  syncHeaderStudent();
  await renderModule(currentModule, false);
}

async function handleDocumentRequest(form) {
  if (!form.reportValidity()) return;
  const formData = new FormData(form);
  const docType = String(formData.get("document") || "");
  const studentNote = String(formData.get("purpose") || "");
  if (isLiveStudentData()) {
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const request = await window.BSUPortalStudentLive.submitDocumentRequest(supabaseClient, data.userId, {
        documentTypeId: docType,
        studentNote
      });
      form.reset();
      await refreshLiveStudentPortal();
      showToast(`Document request submitted${request.reference_code ? ` · ${request.reference_code}` : ""}.`);
    } catch (error) {
      console.error("Unable to submit the student document request.", error);
      showToast(`Could not submit the document request. ${error.message}`);
    } finally {
      submitButton.disabled = false;
    }
    return;
  }
  const request = {
    reference: `DEMO-DR-${1043 + Math.max(0, data.documentRequests.length - 2)}`,
    document: docType,
    submitted: new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" }).format(new Date()),
    status: "Submitted · demo",
    eta: "Demo request only"
  };
  data.documentRequests.unshift(request);
  form.reset();
  const history = document.querySelector("#request-history");
  const rows = data.documentRequests.map((item) => `<tr><td data-label="Reference">${escapeHTML(item.reference)}</td><td data-label="Document">${escapeHTML(item.document)}</td><td data-label="Submitted">${escapeHTML(item.submitted)}</td><td data-label="Status">${statusBadge(item.status)}</td><td data-label="Next step">${escapeHTML(item.eta)}</td></tr>`);
  history.innerHTML = `${cardHeading("Request history", `Sample document requests for ${data.student.name}.`, "file")}${buildTable(["Reference","Document","Submitted","Status","Next step"],rows,"Demonstration document requests")}`;
  showToast(`${request.document} added as ${request.reference}. This request exists only in this demo session.`);
}

async function handleContactForm(form) {
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  if (isLiveStudentData()) {
    if (!data.hasStudentRecord) {
      showToast("Your account does not have a linked student record to update.");
      return;
    }
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      await window.BSUPortalStudentLive.updateContactDetails(supabaseClient, data.userId, {
        phone: String(values.get("phone") || ""),
        address: String(values.get("address") || "")
      });
      await refreshLiveStudentPortal();
      showToast("Contact details saved to your student record.");
    } catch (error) {
      console.error("Unable to update student contact details.", error);
      showToast(`Could not save contact details. ${error.message}`);
    } finally {
      submitButton.disabled = false;
    }
    return;
  }
  data.student.email = String(values.get("email"));
  data.student.phone = String(values.get("phone"));
  data.student.address = String(values.get("address"));
  showToast("Demo contact details updated in this page session only.");
}

async function downloadDemoStudentId() {
  const student = data.student;
  const portraitSrc = studentPortraitSrc(student);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1000;
    canvas.height = 640;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");

    context.fillStyle = "#f7f9f7";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#123b2a";
    context.fillRect(0, 0, canvas.width, 128);
    context.fillStyle = "#d4a843";
    context.fillRect(0, 128, canvas.width, 7);
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(76, 64, 36, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#14532d";
    context.font = "bold 28px Arial";
    context.textAlign = "center";
    context.fillText("BSU", 76, 74);
    context.textAlign = "left";
    context.fillStyle = "#ffffff";
    context.font = "bold 30px Arial";
    context.fillText("BENGUET STATE UNIVERSITY", 132, 58);
    context.fillStyle = "#e7d59f";
    context.font = "16px Arial";
    context.fillText("STUDENT IDENTIFICATION · DEMONSTRATION", 132, 88);

    if (portraitSrc) {
      const image = new Image();
      image.src = portraitSrc;
      await image.decode();
      context.drawImage(image, 48, 174, 245, 344);
    } else {
      context.fillStyle = "#123b2a";
      context.fillRect(48, 174, 245, 344);
      context.strokeStyle = "#d4a843";
      context.lineWidth = 4;
      context.strokeRect(48, 174, 245, 344);
      context.fillStyle = "#f0d998";
      context.font = "bold 64px Arial";
      context.textAlign = "center";
      context.fillText(student.initials || "BSU", 170, 354);
      context.font = "bold 14px Arial";
      context.fillText("DEMO PREVIEW", 170, 392);
      context.textAlign = "left";
    }

    const drawField = (label, value, y, valueSize = 23) => {
      context.fillStyle = "#78847b";
      context.font = "bold 14px Arial";
      context.fillText(label, 336, y);
      context.fillStyle = "#123b2a";
      context.font = `bold ${valueSize}px Arial`;
      context.fillText(value, 336, y + 31, 610);
    };
    drawField("STUDENT ID", student.id, 188, 28);
    drawField("NAME", student.name, 265);
    drawField("PROGRAM", student.program, 342);
    drawField("COLLEGE", student.college, 419, 21);
    drawField("YEAR LEVEL", student.yearLevel, 496);
    drawField("ACADEMIC YEAR", student.academicYear, 573);

    context.save();
    context.translate(510, 366);
    context.rotate(-0.2);
    context.fillStyle = "rgba(143, 50, 37, 0.2)";
    context.font = "bold 48px Arial";
    context.textAlign = "center";
    context.fillText("DEMO — NOT VALID", 0, 0);
    context.fillText("FOR IDENTIFICATION", 0, 54);
    context.restore();

    context.fillStyle = "#123b2a";
    context.fillRect(0, 610, canvas.width, 30);
    context.fillStyle = "#f0d998";
    context.font = "bold 14px Arial";
    context.fillText("FICTIONAL STUDENT PROFILE · NOT UNIVERSITY-ISSUED", 28, 631);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The browser could not create the PNG image.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${student.name.replace(/\s+/g, "-")}-${student.id}.png`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Demo student ID image downloaded. It is not valid for identification.");
  } catch (error) {
    console.error("Unable to download the demo student ID image.", error);
    showToast("Could not create the demo ID image. Please try again in a supported browser.");
  }
}

function handleClick(event) {
  if (activePortalRole !== "student") window.BSUPortalRoleDashboards?.handleClick(event);
  const moduleControl = event.target.closest("[data-module]");
  if (moduleControl) {
    event.preventDefault();
    if (activePages[moduleControl.dataset.module]) renderModule(moduleControl.dataset.module);
    return;
  }

  const dayTab = event.target.closest("[data-schedule-day]");
  if (dayTab) {
    selectedScheduleDay = dayTab.dataset.scheduleDay;
    document.querySelectorAll("[data-schedule-day]").forEach((button) => {
      const active = button.dataset.scheduleDay === selectedScheduleDay;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-selected", String(active));
    });
    document.querySelector("#schedule-day-content").innerHTML = renderScheduleDay(selectedScheduleDay);
    return;
  }

  const categoryButton = event.target.closest("[data-announcement-filter]");
  if (categoryButton) {
    announcementCategory = categoryButton.dataset.announcementFilter;
    document.querySelectorAll("[data-announcement-filter]").forEach((button) => {
      const active = button.dataset.announcementFilter === announcementCategory;
      button.classList.toggle("is-selected", active);
      button.setAttribute("aria-pressed", String(active));
    });
    applySearch(searchInput.value);
    return;
  }

  const settingButton = event.target.closest("[data-setting-toggle]");
  if (settingButton) {
    const preference = data.settings.preferences.find((item) => item.id === settingButton.dataset.settingToggle);
    if (!preference) return;
    const previousValue = preference.enabled;
    preference.enabled = !preference.enabled;
    settingButton.classList.toggle("is-on", preference.enabled);
    settingButton.setAttribute("aria-checked", String(preference.enabled));
    if (isLiveStudentData()) {
      settingButton.disabled = true;
      void window.BSUPortalStudentLive.saveNotificationPreference(supabaseClient, data.userId, preference)
        .then(() => showToast(`${preference.label} ${preference.enabled ? "enabled" : "disabled"}.`))
        .catch((error) => {
          preference.enabled = previousValue;
          settingButton.classList.toggle("is-on", previousValue);
          settingButton.setAttribute("aria-checked", String(previousValue));
          console.error("Unable to save notification preference.", error);
          showToast(`Could not save the notification preference. ${error.message}`);
        })
        .finally(() => { settingButton.disabled = false; });
    } else {
      showToast(`${preference.label} ${preference.enabled ? "enabled" : "disabled"} for this demo session only.`);
    }
    return;
  }

  const readButton = event.target.closest("[data-action='mark-read']");
  if (readButton) {
    const notification = data.notifications.find((item) => item.id === readButton.dataset.notificationId);
    if (!notification) return;
    if (isLiveStudentData()) {
      readButton.disabled = true;
      void window.BSUPortalStudentLive.markNotificationRead(supabaseClient, data.userId, notification.id)
        .then(() => {
          notification.unread = false;
          renderModule("Notifications", false);
          updateNotificationUI();
        })
        .catch((error) => {
          readButton.disabled = false;
          console.error("Unable to mark the notification as read.", error);
          showToast(`Could not update the notification. ${error.message}`);
        });
    } else {
      notification.unread = false;
      renderModule("Notifications", false);
      updateNotificationUI();
    }
    return;
  }

  const action = event.target.closest("[data-action]");
  if (action) {
    if (action.dataset.action === "mark-all-read") {
      if (isLiveStudentData()) {
        action.disabled = true;
        void window.BSUPortalStudentLive.markAllNotificationsRead(supabaseClient, data.userId)
          .then(() => {
            data.notifications.forEach((notification) => { notification.unread = false; });
            updateNotificationUI();
            if (currentModule === "Notifications") renderModule("Notifications", false);
            showToast("All notifications marked as read.");
          })
          .catch((error) => {
            action.disabled = false;
            console.error("Unable to mark all notifications as read.", error);
            showToast(`Could not update notifications. ${error.message}`);
          });
      } else {
        data.notifications.forEach((notification) => { notification.unread = false; });
        updateNotificationUI();
        if (currentModule === "Notifications") renderModule("Notifications", false);
        showToast("All demonstration notifications marked as read.");
      }
    } else if (action.dataset.action === "print") {
      window.print();
    } else if (action.dataset.action === "security-info") {
      showToast("For account security, use the official BSU portal. No password is collected or changed in this demo.");
    } else if (action.dataset.action === "view-demo-id") {
      document.querySelector("#student-id-dialog")?.showModal();
    } else if (action.dataset.action === "close-demo-id") {
      document.querySelector("#student-id-dialog")?.close();
    } else if (action.dataset.action === "download-demo-id") {
      downloadDemoStudentId();
    } else if (action.dataset.action === "sign-out") {
      void handlePortalSignOut();
    } else if (action.dataset.action === "exit-demo-preview") {
      exitRoleDashboardDemo();
    }
    return;
  }

  const serviceAction = event.target.closest("[data-service-action]");
  if (serviceAction) showToast(`${serviceAction.dataset.serviceAction}: demonstration action only. Confirm the service workflow with Benguet State University.`);
}

menuButton.addEventListener("click", () => setSidebarOpen(!sidebar.classList.contains("is-open")));
closeButton.addEventListener("click", () => setSidebarOpen(false));
scrim.addEventListener("click", () => setSidebarOpen(false));
themeButtons.forEach((button) => button.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.themePreference = "saved";
  applyTheme(theme);
  try {
    window.localStorage.setItem(themePreferenceKey, theme);
  } catch (error) {
    console.error("Unable to save the portal theme preference.", error);
    showToast("Theme changed, but this browser could not save your preference.");
  }
}));
systemThemeQuery.addEventListener("change", (event) => {
  if (document.documentElement.dataset.themePreference === "system") {
    applyTheme(event.matches ? "dark" : "light");
  }
});

loginForm.addEventListener("submit", handlePortalSignIn);
document.querySelector("#open-demo-portal").addEventListener("click", openDemoPortal);
teacherDemoButton.addEventListener("click", openTeacherDashboardDemo);
document.querySelector("#supabase-sign-out").addEventListener("click", handlePortalSignOut);
document.querySelector("#forgot-password-button").addEventListener("click", () => {
  passwordResetForm.reset();
  passwordResetMessage.hidden = true;
  passwordResetMessage.classList.remove("is-success");
  passwordResetDialog.showModal();
  document.querySelector("#password-reset-email").focus();
});
document.querySelector("#close-password-reset").addEventListener("click", () => passwordResetDialog.close());
document.querySelector("#cancel-password-reset").addEventListener("click", () => passwordResetDialog.close());
passwordResetForm.addEventListener("submit", handlePasswordResetRequest);
passwordSetupForm.addEventListener("submit", handlePasswordSetup);
passwordSetupDoneButton.addEventListener("click", finishPasswordSetup);
document.querySelector("#request-account-button").addEventListener("click", () => {
  accountRequestMessage.hidden = true;
  accountRequestDialog.showModal();
  document.querySelector("#request-full-name").focus();
});
document.querySelector("#close-account-request").addEventListener("click", () => accountRequestDialog.close());
document.querySelector("#cancel-account-request").addEventListener("click", () => accountRequestDialog.close());
accountRequestDialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    accountRequestDialog.close();
  }
});
accountRequestForm.addEventListener("submit", handleAccountRequest);
loginForm.querySelectorAll('input[name="account-type"]').forEach((input) => {
  input.addEventListener("change", () => updateRoleSupportNote(input.value));
});
passwordVisibilityButton.addEventListener("click", () => {
  const isVisible = loginPasswordInput.type === "text";
  loginPasswordInput.type = isVisible ? "password" : "text";
  passwordVisibilityButton.setAttribute("aria-label", isVisible ? "Show password" : "Hide password");
  passwordVisibilityButton.setAttribute("title", isVisible ? "Show password" : "Hide password");
  passwordVisibilityButton.setAttribute("aria-pressed", String(!isVisible));
  passwordVisibilityButton.querySelector("use").setAttribute("href", isVisible ? "#i-eye" : "#i-eye-off");
});
void initializePortal();

searchBox.addEventListener("click", () => {
  if (window.matchMedia("(max-width: 680px)").matches) {
    searchBox.classList.add("is-search-open");
    searchInput.focus();
  }
});
searchInput.addEventListener("input", () => applySearch(searchInput.value));

notificationButton.addEventListener("click", () => {
  const shouldOpen = notificationPopover.hidden;
  closePopovers(notificationPopover);
  notificationPopover.hidden = !shouldOpen;
  notificationButton.setAttribute("aria-expanded", String(shouldOpen));
});
profileButton.addEventListener("click", () => {
  const shouldOpen = profilePopover.hidden;
  closePopovers(profilePopover);
  profilePopover.hidden = !shouldOpen;
  profileButton.setAttribute("aria-expanded", String(shouldOpen));
});

scrollUpButton.addEventListener("click", () => scrollPageToEdge("top"));
scrollDownButton.addEventListener("click", () => scrollPageToEdge("bottom"));
window.addEventListener("scroll", updatePageScrollControls, { passive: true });
window.addEventListener("scrollend", updatePageScrollControls);
window.addEventListener("resize", updatePageScrollControls);
window.addEventListener("load", updatePageScrollControls);
new ResizeObserver(updatePageScrollControls).observe(document.querySelector("#main-content"));

document.addEventListener("click", (event) => {
  if (!event.target.closest(".action-wrap")) closePopovers();
  handleClick(event);
});
document.addEventListener("input", (event) => {
  if (activePortalRole !== "student") {
    window.BSUPortalRoleDashboards?.handleInput(event);
  }
});
document.addEventListener("change", (event) => {
  if (activePortalRole !== "student") {
    const handled = window.BSUPortalRoleDashboards?.handleChange(event, () => renderModule(currentModule, false));
    if (handled) return;
  }
  if (event.target.id === "grades-semester") refreshSemester(event.target, document.querySelector("#grades-table"), "grades");
  if (event.target.id === "records-semester") refreshSemester(event.target, document.querySelector("#records-table"), "records");
});
document.addEventListener("submit", (event) => {
  if (activePortalRole !== "student") {
    event.preventDefault();
    void window.BSUPortalRoleDashboards?.handleSubmit(event, showToast, () => renderModule(currentModule, false));
    return;
  }
  if (event.target.id === "document-request-form") {
    event.preventDefault();
    handleDocumentRequest(event.target);
  } else if (event.target.id === "contact-form") {
    event.preventDefault();
    handleContactForm(event.target);
  }
});

document.addEventListener("keydown", (event) => {
  if (sidebar.classList.contains("is-open") && event.key === "Tab") {
    const focusable = [...sidebar.querySelectorAll("button:not([disabled]), a[href]")];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
  if (event.key === "Escape") {
    closePopovers();
    setSidebarOpen(false);
    searchBox.classList.remove("is-search-open");
    searchInput.blur();
  }
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

window.addEventListener("popstate", () => {
  const slug = window.location.hash.slice(1);
  renderModule(Object.keys(activePages).find((name) => slugify(name) === slug) || "Dashboard", false);
});
window.matchMedia("(min-width: 901px)").addEventListener("change", (event) => {
  if (event.matches) setSidebarOpen(false);
});
updatePageScrollControls();
