const DIAGNOSTIC_STORAGE_KEY = "usl_coach_diagnostic_profile";

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("diagnosticForm");
  const summary = document.getElementById("diagnosticSummary");
  if (!form || !summary) return;

  const saved = loadDiagnosticProfile();
  hydrateForm(saved);
  renderSummary(saved, summary);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const profile = collectProfile(form);
    window.localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(profile));
    renderSummary(profile, summary);
  });
});

function collectProfile(form) {
  return {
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
  `;
}

function emptyDiagnosticProfile() {
  return {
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
