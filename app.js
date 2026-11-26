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
const dashboardView = document.querySelector("#dashboard-view");
const moduleView = document.querySelector("#module-view");
const pageTitle = document.querySelector(".portal-label");
const pages = {
  "Dashboard": {
    icon: "grid",
    category: "STUDENT SPACE",
    description: "A starting point for your university services and academic information."
  },
  "Student profile": {
    icon: "user",
    category: "STUDENT SPACE",
    description: "Review personal, contact and academic information maintained by the university."
  },
  "Enrollment": {
    icon: "book",
    category: "ACADEMIC SERVICES",
    description: "Enrollment details, requirements and registration history from the existing student system."
  },
  "Academic records": {
    icon: "file",
    category: "ACADEMIC SERVICES",
    description: "Your official academic history, organized by term and course."
  },
  "Class schedule": {
    icon: "calendar",
    category: "ACADEMIC SERVICES",
    description: "A clear daily and weekly view of your official class schedule."
  },
  "Grades": {
    icon: "chart",
    category: "ACADEMIC SERVICES",
    description: "View posted grades and academic performance from official university records."
  },
  "Assessment & payments": {
    icon: "wallet",
    category: "STUDENT SERVICES",
    description: "Review official assessments, account balances and recorded payments."
  },
  "Announcements": {
    icon: "megaphone",
    category: "CAMPUS",
    description: "University news and updates, with student-specific notices available after sign-in."
  },
  "Student services": {
    icon: "leaf",
    category: "CAMPUS",
    description: "A single, accessible entry point for the student services available through the portal."
  },
  "Document requests": {
    icon: "file",
    category: "STUDENT SERVICES",
    description: "Request and track documents through the university's existing request workflow."
  },
  "Account settings": {
    icon: "settings",
    category: "ACCOUNT",
    description: "Manage account information, security and notification preferences using the official account system."
  }
};

const modules = {
  "Student profile": [
    ["Student identification", "Student number, profile image and identifying information held by the university."],
    ["Contact information", "University-supported contact details and communication preferences."],
    ["Academic information", "College, degree program and year level from your student record."]
  ],
  "Enrollment": [
    ["Enrollment progress", "The current step and confirmation status from the official enrollment workflow."],
    ["Requirements", "Requirements and clearances defined by the university for your enrollment period."],
    ["Subject selection", "Available courses and subject selections supplied by the existing registration system."],
    ["Enrollment history", "Previously confirmed registrations and official enrollment records."]
  ],
  "Academic records": [
    ["Academic history", "Term-by-term course history and official record documents, where available."],
    ["Course details", "Course code, title, credits and result from the student's official record."],
    ["Academic standing", "Official standing and record actions supported by the existing portal."]
  ],
  "Class schedule": [
    ["Daily schedule", "Class time, course, instructor and room for the selected date."],
    ["Weekly calendar", "A responsive week view based on your registered classes."],
    ["Schedule information", "Course and classroom details published by the university."]
  ],
  "Grades": [
    ["Current term", "Posted course grades and their publication status."],
    ["Previous terms", "Historical grades organized by academic term."],
    ["Performance summary", "Official GPA/GWA information only where supplied by the student information system."]
  ],
  "Assessment & payments": [
    ["Account summary", "Official assessed fees and any outstanding balance."],
    ["Fee breakdown", "Itemized charges supplied by the university assessment system."],
    ["Payment history", "Recorded transactions and payment statuses from the connected finance system."]
  ],
  "Announcements": [
    ["University news", "Recent public updates published on the official Benguet State University website.", "news"],
    ["Student notices", "Department or account-specific announcements, available after portal integration."]
  ],
  "Student services": [
    ["Service directory", "Student services and contact information verified by the university."],
    ["Support access", "Existing service applications and routes, retained during implementation."]
  ],
  "Document requests": [
    ["Available documents", "Document types and eligibility provided by the official request service."],
    ["Request form", "The current university request workflow, including its validation and submission states."],
    ["Request history", "Processing progress and download actions for submitted requests."]
  ],
  "Account settings": [
    ["Profile preferences", "Account and display preferences supported by the existing portal."],
    ["Password & security", "Secure account management handled by the existing authentication service."],
    ["Notifications", "Delivery preferences for notifications provided by the portal."]
  ]
};

let toastTimer;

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

function showToast(message) {
  toastRegion.replaceChildren();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  toastRegion.append(toast);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.remove(), 3800);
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

function icon(name, className = "icon") {
  return `<svg class="${className}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function sectionMarkup(moduleName, section, index) {
  const [title, description, kind] = section;
  if (kind === "news") {
    return `<article class="module-card module-card-news">
      <div class="module-card-heading"><span class="module-card-icon">${icon("megaphone")}</span><div><h2>${title}</h2><p>${description}</p></div></div>
      <a class="official-news-link" href="https://bsu.edu.ph/bsu-gad-conducts-seminar-on-gender-based-violence/" target="_blank" rel="noreferrer"><span><small>UNIVERSITY NEWS · NOVEMBER 24, 2026</small><strong>BSU GAD conducts seminar on gender-based violence</strong></span>${icon("arrow-up-right")}</a>
      <a class="official-news-link" href="https://bsu.edu.ph/upao-leads-bsu-brandbook-workshop/" target="_blank" rel="noreferrer"><span><small>UNIVERSITY NEWS · NOVEMBER 18, 2026</small><strong>UPAO leads BSU brand book workshop</strong></span>${icon("arrow-up-right")}</a>
      <p class="module-card-footnote">Public articles link to bsu.edu.ph. Student-only notices are not available in this concept.</p>
    </article>`;
  }

  const panelIcon = pages[moduleName].icon;
  const titleId = `${slugify(moduleName)}-section-${index + 1}`;
  return `<article class="module-card">
    <div class="module-card-heading"><span class="module-card-icon">${icon(panelIcon)}</span><div><h2 id="${titleId}">${title}</h2><p>${description}</p></div></div>
    <div class="module-empty"><span class="empty-state-icon">${icon("file")}</span><strong>Official information will appear here</strong><p>This concept is not connected to student accounts or university services. No records are displayed.</p></div>
    <p class="module-card-footnote">Integration status: route and data source not verified.</p>
  </article>`;
}

function renderModule(moduleName, updateHistory = true) {
  if (moduleName === "Dashboard") {
    dashboardView.hidden = false;
    moduleView.hidden = true;
    pageTitle.innerHTML = "Student portal <span class=\"context-divider\">/</span> Overview";
  } else {
    const page = pages[moduleName] || pages["Dashboard"];
    const sections = modules[moduleName] || [];
    dashboardView.hidden = true;
    moduleView.hidden = false;
    pageTitle.innerHTML = `Student portal <span class="context-divider">/</span> ${moduleName}`;
    moduleView.innerHTML = `<div class="module-heading">
        <div class="eyebrow"><span class="eyebrow-line"></span> ${page.category}</div>
        <h1>${moduleName}<span class="heading-period">.</span></h1>
        <p>${page.description}</p>
      </div>
      <div class="module-connection-notice" role="note">
        <span class="notice-symbol">i</span>
        <span><strong>Concept view only.</strong> The original portal source and account services were not provided. This screen does not access or modify student records.</span>
      </div>
      ${moduleName === "Enrollment" ? `<section class="workflow-preview" aria-label="Enrollment workflow concept">
        <span class="eyebrow-small">WORKFLOW PRESENTATION CONCEPT</span>
        <ol class="workflow-steps">
          <li><span>1</span><strong>Review requirements</strong></li>
          <li><span>2</span><strong>Select subjects</strong></li>
          <li><span>3</span><strong>Confirm registration</strong></li>
        </ol>
        <p>Illustrates a possible layout only; actual steps and status must come from the existing BSU enrollment system.</p>
      </section>` : ""}
      <div class="module-cards">${sections.map((section, index) => sectionMarkup(moduleName, section, index)).join("")}</div>
      <div class="module-audit-note"><strong>Prototype checklist</strong><span>Visual concept present · source inventory, routes, permissions and functionality not yet audited</span></div>`;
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
  applySearch("");
  if (updateHistory) {
    const hash = moduleName === "Dashboard" ? "" : `#${slugify(moduleName)}`;
    window.history.pushState({ moduleName }, "", `${window.location.pathname}${window.location.search}${hash}`);
  }
  document.querySelector("#main-content").scrollTo?.({ top: 0, behavior: "smooth" });
  window.scrollTo({ top: 0, behavior: "smooth" });
  window.requestAnimationFrame(updatePageScrollControls);
}

function applySearch(rawQuery) {
  const query = rawQuery.trim().toLocaleLowerCase();
  const activeView = dashboardView.hidden ? moduleView : dashboardView;
  const visibleItems = [...activeView.querySelectorAll(".searchable, .module-card")]
    .filter((item) => {
      const text = `${item.dataset.searchable || ""} ${item.textContent}`.toLocaleLowerCase();
      const matches = !query || text.includes(query);
      item.classList.toggle("is-filtered-out", !matches);
      return matches;
    });

  document.querySelectorAll(".dashboard-main-column, .dashboard-side-column").forEach((column) => {
    const hasVisibleItems = [...column.children].some((item) => !item.classList.contains("is-filtered-out"));
    column.classList.toggle("is-filtered-out", !hasVisibleItems);
  });
  let emptyMessage = document.querySelector(".no-results");
  if (query && visibleItems.length === 0) {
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

menuButton.addEventListener("click", () => {
  setSidebarOpen(!sidebar.classList.contains("is-open"));
});

closeButton.addEventListener("click", () => setSidebarOpen(false));
scrim.addEventListener("click", () => setSidebarOpen(false));

searchBox.addEventListener("click", () => {
  if (window.matchMedia("(max-width: 680px)").matches) {
    searchBox.classList.add("is-search-open");
    searchInput.focus();
  }
});

notificationButton.addEventListener("click", () => {
  const shouldOpen = notificationPopover.hidden;
  closePopovers(notificationPopover);
  notificationPopover.hidden = !shouldOpen;
  notificationButton.setAttribute("aria-expanded", String(shouldOpen));
});

scrollUpButton.addEventListener("click", () => scrollPageToEdge("top"));
scrollDownButton.addEventListener("click", () => scrollPageToEdge("bottom"));
window.addEventListener("scroll", updatePageScrollControls, { passive: true });
window.addEventListener("scrollend", updatePageScrollControls);
window.addEventListener("resize", updatePageScrollControls);
window.addEventListener("load", updatePageScrollControls);
new ResizeObserver(updatePageScrollControls).observe(document.querySelector("#main-content"));

profileButton.addEventListener("click", () => {
  const shouldOpen = profilePopover.hidden;
  closePopovers(profilePopover);
  profilePopover.hidden = !shouldOpen;
  profileButton.setAttribute("aria-expanded", String(shouldOpen));
});

document.addEventListener("click", (event) => {
  if (!event.target.closest(".action-wrap")) closePopovers();
  const moduleControl = event.target.closest("[data-module]");
  if (moduleControl) {
    event.preventDefault();
    const moduleName = moduleControl.dataset.module;
    if (!pages[moduleName]) {
      showToast("This is not a connected portal action. Use the existing university system for account services.");
      return;
    }
    renderModule(moduleName);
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
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

searchInput.addEventListener("input", () => applySearch(searchInput.value));

window.addEventListener("popstate", () => {
  const pageSlug = window.location.hash.slice(1);
  const matchingModule = Object.keys(pages).find((moduleName) => slugify(moduleName) === pageSlug);
  renderModule(matchingModule || "Dashboard", false);
});

window.matchMedia("(min-width: 901px)").addEventListener("change", (event) => {
  if (event.matches) setSidebarOpen(false);
});

const initialSlug = window.location.hash.slice(1);
const initialModule = Object.keys(pages).find((moduleName) => slugify(moduleName) === initialSlug);
if (initialModule) renderModule(initialModule, false);
