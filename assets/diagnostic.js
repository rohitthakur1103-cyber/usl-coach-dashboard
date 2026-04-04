const DIAGNOSTIC_STORAGE_KEY = "usl_coach_diagnostic_profile";
const serviceApi = window.CoachServiceApi || null;

document.addEventListener("DOMContentLoaded", async () => {
  const form = document.getElementById("diagnosticForm");
  const summary = document.getElementById("diagnosticSummary");
  const syncStatus = document.getElementById("diagnosticSyncStatus");
  if (!form || !summary) return;

  let saved = loadDiagnosticProfile();
  const remoteBriefId = new URLSearchParams(window.location.search).get("brief");
  if (remoteBriefId && serviceApi && serviceApi.isConfigured()) {
    setSyncStatus(syncStatus, "Loading saved brief from the Cloudflare service.");
    try {
      const remoteBrief = await serviceApi.fetchBrief(remoteBriefId);
      if (remoteBrief) {
        saved = { ...emptyDiagnosticProfile(), ...saved, ...remoteBrief };
        persistProfile(saved);
      }
    } catch (error) {
      setSyncStatus(syncStatus, `Could not load the saved brief from the service. ${error.message}`);
    }
  }

  hydrateForm(saved);
  renderSummary(saved, summary);
  syncBriefLinks(saved.remoteBriefId);
  updateBriefStatus(saved, syncStatus);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    let profile = collectProfile(form);
    persistProfile(profile);
    renderSummary(profile, summary);
    syncBriefLinks(profile.remoteBriefId);

    if (!serviceApi || !serviceApi.isConfigured()) {
      updateBriefStatus(profile, syncStatus);
      return;
    }

    setSyncStatus(syncStatus, "Saving the brief to the Cloudflare service.");
    try {
      const remoteBrief = await serviceApi.saveBrief(profile);
      if (remoteBrief) {
        profile = { ...profile, ...remoteBrief };
        persistProfile(profile);
        hydrateForm(profile);
        renderSummary(profile, summary);
        window.history.replaceState({}, "", buildBriefUrl(profile.remoteBriefId));
        syncBriefLinks(profile.remoteBriefId);
      }
      updateBriefStatus(profile, syncStatus);
    } catch (error) {
      setSyncStatus(syncStatus, `Saved locally, but the Cloudflare sync failed. ${error.message}`);
    }
  });
});

function collectProfile(form) {
  return {
    remoteBriefId: form.dataset.remoteBriefId || null,
    decisionType: form.querySelector("#diagDecisionType").value,
    situation: form.querySelector("#diagSituation").value.trim(),
    archetype: form.querySelector("#diagArchetype").value,
    timeframe: form.querySelector("#diagTimeframe").value,
    risk: form.querySelector("#diagRisk").value,
    priorities: Array.from(form.querySelectorAll("input[name='priority']:checked")).map((input) => input.value),
  };
}

function loadDiagnosticProfile() {
  try {
    const raw = window.localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    if (!raw) return emptyDiagnosticProfile();
    return { ...emptyDiagnosticProfile(), ...JSON.parse(raw) };
  } catch {
    return emptyDiagnosticProfile();
  }
}

function hydrateForm(profile) {
  const form = document.getElementById("diagnosticForm");
  if (form) {
    form.dataset.remoteBriefId = profile.remoteBriefId || "";
  }
  document.getElementById("diagDecisionType").value = profile.decisionType || "";
  document.getElementById("diagSituation").value = profile.situation || "";
  document.getElementById("diagArchetype").value = profile.archetype || "";
  document.getElementById("diagTimeframe").value = profile.timeframe || "";
  document.getElementById("diagRisk").value = profile.risk || "";
  const selected = new Set(profile.priorities || []);
  document.querySelectorAll("input[name='priority']").forEach((input) => {
    input.checked = selected.has(input.value);
  });
}

function renderSummary(profile, summary) {
  const priorities = profile.priorities && profile.priorities.length
    ? profile.priorities.map(formatPriorityLabel).join(", ")
    : "none selected yet";
  summary.innerHTML = `
    <p><strong>Saved executive brief</strong></p>
    <p>${profile.decisionType ? formatDecisionTypeLabel(profile.decisionType) : "No decision type selected yet"}.</p>
    <p>${profile.archetype ? formatArchetypeLabel(profile.archetype) : "No coach archetype selected yet"}.</p>
    <p>Time horizon: ${profile.timeframe || "not set"}. Risk tolerance: ${profile.risk || "not set"}.</p>
    <p>Priorities: ${priorities}.</p>
    <p>${profile.situation || "Add a situation summary so the later pages can explain recommendations in your context."}</p>
    ${profile.remoteBriefId ? `<p><strong>Cloudflare brief ID:</strong> ${profile.remoteBriefId}</p>` : ""}
  `;
}

function emptyDiagnosticProfile() {
  return {
    remoteBriefId: null,
    decisionType: "",
    situation: "",
    archetype: "",
    timeframe: "",
    risk: "",
    priorities: [],
  };
}

function formatDecisionTypeLabel(decisionType) {
  return {
    retain_current: "Retention review for the current seat",
    replace_and_hire: "Replacement search for the next coach",
    build_shortlist: "Shortlist build for an upcoming executive decision",
  }[decisionType] || decisionType;
}

function formatPriorityLabel(priority) {
  return {
    usl_experience: "USL experience",
    stability: "stability",
    playoff_history: "playoff history",
    turnaround: "turnaround ability",
    development: "player development",
    off_field: "off-field leadership",
    low_risk: "low-risk profile",
  }[priority] || priority;
}

function formatArchetypeLabel(archetype) {
  return {
    win_now: "Win-now coach",
    stable_operator: "Stable operator",
    turnaround_builder: "Turnaround builder",
    developer: "Development-focused coach",
  }[archetype] || archetype;
}

function persistProfile(profile) {
  window.localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(profile));
}

function buildBriefUrl(remoteBriefId) {
  const url = new URL(window.location.href);
  if (remoteBriefId) {
    url.searchParams.set("brief", remoteBriefId);
  } else {
    url.searchParams.delete("brief");
  }
  url.searchParams.delete("report");
  return url.toString();
}

function syncBriefLinks(remoteBriefId) {
  document.querySelectorAll("a[href]").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    if (!/\.html($|\?)/.test(href)) return;
    const url = new URL(href, window.location.href);
    if (remoteBriefId) {
      url.searchParams.set("brief", remoteBriefId);
    } else {
      url.searchParams.delete("brief");
    }
    url.searchParams.delete("report");
    link.href = `${url.pathname.split("/").pop()}${url.search}${url.hash}`;
  });
}

function updateBriefStatus(profile, container) {
  if (!container) return;
  if (profile.remoteBriefId) {
    const shareUrl = buildBriefUrl(profile.remoteBriefId);
    container.innerHTML = `Brief saved locally and in the Cloudflare service. <a class="status-link" href="${shareUrl}">Open this saved brief</a>`;
    return;
  }
  if (serviceApi && serviceApi.isConfigured()) {
    container.textContent = "This brief is local only right now. Save again once the Cloudflare Worker URL is configured.";
    return;
  }
  container.textContent = "This brief is saved locally in your browser. Add the Cloudflare Worker URL in assets/config.js to sync it remotely.";
}

function setSyncStatus(container, message) {
  if (!container) return;
  container.textContent = message;
}
