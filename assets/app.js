const dashboardData = window.COACH_DASHBOARD_DATA || { meta: {}, summary: {}, records: [] };
const serviceApi = window.CoachServiceApi || null;

const LEAGUE_COLORS = {
  CHAMPIONSHIP: "#1c2e49",
  "LEAGUE ONE": "#cc6531",
  "SUPER LEAGUE": "#0f6c68",
};

const STATUS_OPTIONS = [
  { key: "current", label: "Current" },
  { key: "former", label: "Former" },
];

const PATTERN_KEYS = [
  { key: "uslCoaching", label: "Prior USL coaching" },
  { key: "americanCoaching", label: "American coaching" },
  { key: "playoffHistory", label: "Playoff history" },
  { key: "turnaroundEvidence", label: "Turnaround evidence" },
  { key: "collegeBackground", label: "College background" },
  { key: "internationalClubCoaching", label: "International club coaching" },
  { key: "nationalTeamCoaching", label: "National team coaching" },
  { key: "offFieldContext", label: "Off-field context exposure" },
];

const DIAGNOSTIC_STORAGE_KEY = "usl_coach_diagnostic_profile";

const state = {
  mode: "patterns",
  search: "",
  selectedLeagues: new Set((dashboardData.summary && dashboardData.summary.leagues) || []),
  selectedStatuses: new Set(["current", "former"]),
  minMatches: 0,
  weights: {
    performance: 35,
    experience: 25,
    stability: 25,
    pattern: 15,
  },
  selectedRecordId: null,
  finderPrompt: "",
  compareA: null,
  compareB: null,
  diagnostic: null,
  detailMap: null,
  detailPromise: null,
  finderRemoteResults: null,
  finderLoading: false,
  finderStatus: "",
  compareLoadingKey: "",
  compareResultKey: "",
  compareResult: null,
  compareStatus: "",
};

document.addEventListener("DOMContentLoaded", initDashboard);

function initDashboard() {
  state.mode = normalizeMode(window.PAGE_MODE || state.mode);
  state.diagnostic = loadDiagnosticProfile();
  bindControls();
  populateMeta();
  syncBriefLinks();
  render();
  void initializeServiceState();
}

function bindControls() {
  const modeToggle = document.getElementById("modeToggle");
  if (modeToggle) {
    modeToggle.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (!button) return;
      state.mode = normalizeMode(button.dataset.mode);
      if (state.mode === "patterns") {
        state.selectedStatuses = new Set(["current", "former"]);
      }
      render();
    });
  }

  const searchInput = document.getElementById("searchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      state.search = event.target.value.trim().toLowerCase();
      render();
    });
  }

  const leagueFilters = document.getElementById("leagueFilters");
  if (leagueFilters) {
    leagueFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-league]");
      if (!button) return;
      toggleSetValue(state.selectedLeagues, button.dataset.league);
      if (!state.selectedLeagues.size) {
        state.selectedLeagues = new Set((dashboardData.summary && dashboardData.summary.leagues) || []);
      }
      render();
    });
  }

  const statusFilters = document.getElementById("statusFilters");
  if (statusFilters) {
    statusFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-status]");
      if (!button) return;
      toggleSetValue(state.selectedStatuses, button.dataset.status);
      if (!state.selectedStatuses.size) {
        state.selectedStatuses = new Set(["current", "former"]);
      }
      render();
    });
  }

  const minMatchesRange = document.getElementById("minMatchesRange");
  if (minMatchesRange) {
    minMatchesRange.addEventListener("input", (event) => {
      state.minMatches = Number(event.target.value);
      render();
    });
  }

  const weightMap = {
    weightPerformance: "performance",
    weightLeadership: "experience",
    weightStability: "stability",
    weightPattern: "pattern",
  };

  Object.entries(weightMap).forEach(([id, key]) => {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener("input", (event) => {
      state.weights[key] = Number(event.target.value);
      render();
    });
  });

  const shortlistBody = document.getElementById("shortlistBody");
  if (shortlistBody) {
    shortlistBody.addEventListener("click", (event) => {
      const button = event.target.closest("[data-record-id]");
      if (!button) return;
      state.selectedRecordId = button.dataset.recordId;
      render();
    });
  }

  const coachCards = document.getElementById("coachCards");
  if (coachCards) {
    coachCards.addEventListener("click", (event) => {
      const button = event.target.closest("[data-record-id]");
      if (!button) return;
      state.selectedRecordId = button.dataset.recordId;
      render();
    });
  }

  const runFinderButton = document.getElementById("runFinderButton");
  if (runFinderButton) {
    runFinderButton.addEventListener("click", () => {
      void runFinderSearch();
    });
  }

  const resetFinderButton = document.getElementById("resetFinderButton");
  if (resetFinderButton) {
    resetFinderButton.addEventListener("click", () => {
      const prompt = document.getElementById("finderPrompt");
      if (prompt) prompt.value = "";
      state.finderPrompt = "";
      state.finderRemoteResults = null;
      state.finderStatus = "";
      render();
    });
  }

  const useBriefButton = document.getElementById("useBriefButton");
  if (useBriefButton) {
    useBriefButton.addEventListener("click", () => {
      const prompt = buildBriefPrompt(state.diagnostic);
      const input = document.getElementById("finderPrompt");
      if (input) input.value = prompt;
      state.finderPrompt = prompt;
      state.finderRemoteResults = null;
      state.mode = "finder";
      render();
    });
  }

  const compareCoachA = document.getElementById("compareCoachA");
  if (compareCoachA) {
    compareCoachA.addEventListener("change", (event) => {
      state.compareA = event.target.value;
      state.compareResult = null;
      state.compareResultKey = "";
      render();
    });
  }

  const compareCoachB = document.getElementById("compareCoachB");
  if (compareCoachB) {
    compareCoachB.addEventListener("change", (event) => {
      state.compareB = event.target.value;
      state.compareResult = null;
      state.compareResultKey = "";
      render();
    });
  }

  const saveFinderReportButton = document.getElementById("saveFinderReportButton");
  if (saveFinderReportButton) {
    saveFinderReportButton.addEventListener("click", () => {
      void saveFinderReport();
    });
  }

  const saveCompareReportButton = document.getElementById("saveCompareReportButton");
  if (saveCompareReportButton) {
    saveCompareReportButton.addEventListener("click", () => {
      void saveCompareReport();
    });
  }
}

function render() {
  syncControls();
  const filtered = getFilteredRecords();
  const localPatternSummary = buildPatternSummary(filtered);
  const scored = filtered
    .map((record) => scoreRecord(record, localPatternSummary))
    .sort((left, right) => right.executiveScore - left.executiveScore || (right.winPct || 0) - (left.winPct || 0));
  const ranked = getRankedRecords(scored);
  const successPatterns =
    state.mode === "finder" && state.finderPrompt && state.finderRemoteResults !== null
      ? buildPatternSummary(ranked)
      : localPatternSummary;
  const selected = syncSelectedRecord(ranked);

  renderFilterChips();
  renderKpis(ranked, successPatterns);
  renderInsights(ranked, successPatterns);
  renderBenchmarks(successPatterns);
  renderCoachCards(ranked, selected);
  renderTable(ranked, selected);
  renderDossier(selected, ranked, successPatterns);
  renderFinderSummary(ranked);
  renderComparePanel(ranked);
  renderBriefSummary();
  renderDiagnosticPanels(ranked, successPatterns);
}

async function initializeServiceState() {
  if (!serviceApi || !serviceApi.isConfigured()) {
    setServiceStatus("finderSyncStatus", "Set the Cloudflare Worker URL in assets/config.js to enable saved reports.");
    setServiceStatus("compareSyncStatus", "Set the Cloudflare Worker URL in assets/config.js to enable saved reports.");
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const briefId = params.get("brief");
  const reportId = params.get("report");

  if (briefId) {
    await hydrateBriefFromService(briefId);
  }

  if (reportId) {
    await hydrateReportFromService(reportId);
  }

  syncBriefLinks();
  render();
}

async function hydrateBriefFromService(briefId) {
  try {
    const brief = await serviceApi.fetchBrief(briefId);
    if (!brief) return;
    state.diagnostic = {
      ...emptyDiagnosticProfile(),
      ...state.diagnostic,
      ...brief,
    };
    persistDiagnosticProfile(state.diagnostic);
  } catch (error) {
    setServiceStatus("finderSyncStatus", `Could not load the saved brief. ${error.message}`);
    setServiceStatus("compareSyncStatus", `Could not load the saved brief. ${error.message}`);
  }
}

async function hydrateReportFromService(reportId) {
  try {
    const report = await serviceApi.fetchReport(reportId);
    if (!report) return;

    if (report.brief) {
      state.diagnostic = {
        ...emptyDiagnosticProfile(),
        ...state.diagnostic,
        ...report.brief,
      };
      persistDiagnosticProfile(state.diagnostic);
    }

    if (report.reportType === "finder") {
      state.mode = "finder";
      state.finderPrompt = report.payload.prompt || "";
      state.finderRemoteResults = Array.isArray(report.payload.records)
        ? report.payload.records.map(serviceApi.normalizeCoachRecord)
        : null;
      setServiceStatus("finderSyncStatus", `Loaded saved search report "${report.title || "Untitled report"}".`);
    }

    if (report.reportType === "compare") {
      state.mode = "compare";
      state.compareA = report.payload.coach_a_id || null;
      state.compareB = report.payload.coach_b_id || null;
      state.compareResult = report.payload.result || null;
      state.compareResultKey = buildCompareRequestKey(state.compareA, state.compareB);
      setServiceStatus("compareSyncStatus", `Loaded saved compare report "${report.title || "Untitled report"}".`);
    }
  } catch (error) {
    setServiceStatus("finderSyncStatus", `Could not load the saved report. ${error.message}`);
    setServiceStatus("compareSyncStatus", `Could not load the saved report. ${error.message}`);
  }
}

function getRankedRecords(scored) {
  if (state.mode === "finder" && state.finderPrompt) {
    if (state.finderRemoteResults !== null) {
      return mergeFinderResults(scored, state.finderRemoteResults);
    }
    return rankByPrompt(scored, state.finderPrompt);
  }
  return scored;
}

function mergeFinderResults(localRecords, remoteRecords) {
  const localById = new Map(localRecords.map((record) => [record.id, record]));
  return remoteRecords.map((remoteRecord) => {
    const localRecord = localById.get(remoteRecord.id);
    if (!localRecord) {
      const trend = deriveTrendSignal(remoteRecord);
      const serviceScore = Number.isFinite(remoteRecord.serviceScore) ? remoteRecord.serviceScore : remoteRecord.executiveScore;
      return {
        ...remoteRecord,
        executiveScore: round(serviceScore || 0, 1),
        diagnosticFit: round(remoteRecord.briefFit || 0, 1),
        patternFit: 0,
        experienceStrength: 0,
        trendLabel: trend.label,
        trendValue: trend.value,
        tenureLabel: remoteRecord.executive && remoteRecord.executive.tenureMonths ? `${Math.round(remoteRecord.executive.tenureMonths)} mo` : "Unknown",
        decision: serviceScore >= 66 ? "Prompt match" : serviceScore >= 54 ? "Possible fit" : "Context only",
      };
    }

    const serviceScore = Number.isFinite(remoteRecord.serviceScore) ? remoteRecord.serviceScore : localRecord.executiveScore;
    const briefFit = Number.isFinite(remoteRecord.briefFit) ? remoteRecord.briefFit : localRecord.diagnosticFit;

    return {
      ...localRecord,
      ...remoteRecord,
      executiveScore: round(serviceScore, 1),
      diagnosticFit: round(briefFit, 1),
      decision: serviceScore >= 66 ? "Prompt match" : serviceScore >= 54 ? "Possible fit" : "Context only",
    };
  });
}

function getCurrentVisibleRecords() {
  const filtered = getFilteredRecords();
  const patternSummary = buildPatternSummary(filtered);
  const scored = filtered
    .map((record) => scoreRecord(record, patternSummary))
    .sort((left, right) => right.executiveScore - left.executiveScore || (right.winPct || 0) - (left.winPct || 0));
  return getRankedRecords(scored);
}

function syncControls() {
  document.querySelectorAll(".toggle-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === state.mode);
  });

  const minMatchesRange = document.getElementById("minMatchesRange");
  const minMatchesValue = document.getElementById("minMatchesValue");
  if (minMatchesRange) minMatchesRange.value = String(state.minMatches);
  if (minMatchesValue) minMatchesValue.textContent = `${state.minMatches} matches`;

  setInputState("weightPerformance", "weightPerformanceValue", state.weights.performance);
  setInputState("weightLeadership", "weightLeadershipValue", state.weights.experience);
  setInputState("weightStability", "weightStabilityValue", state.weights.stability);
  setInputState("weightPattern", "weightPatternValue", state.weights.pattern);

  const weightCopy = {
    patterns:
      "Patterns translates the saved executive brief into the success signals this dataset can actually measure, then shows which backgrounds overperform inside the visible pool.",
    board:
      "Coach Board combines documented results, experience depth, stability, and brief fit so executives can make retention, transition, and shortlist decisions from one ranked board.",
    finder:
      "Coach Finder keeps the same evidence model, then boosts coaches whose history and notes align with the executive prompt or the saved executive brief.",
    compare:
      "Comparison pressure-tests two coaches against the same evidence model and the saved brief so the recommendation is easier to defend.",
  };
  setText("weightCopy", weightCopy[state.mode]);
  setDisplay("weightSection", "grid");
  setDisplay("finderSection", state.mode === "finder" ? "block" : "none");
  setDisplay("compareSection", state.mode === "compare" ? "block" : "none");
  setDisplay("decisionTools", state.mode === "finder" || state.mode === "compare" ? "grid" : "none");
  setDisplay("kpiGrid", state.mode === "compare" ? "none" : "grid");
  setDisplay("insightGrid", state.mode === "compare" ? "none" : "grid");
  setDisplay("mainAnalysisSection", state.mode === "compare" ? "none" : "grid");
  setDisplay("detailSection", state.mode === "compare" ? "none" : "grid");
  setText("coachPoolTitle", state.mode === "finder" ? "Prompt-ranked coach pool" : "Coach pool");
  setText(
    "coachPoolCaption",
    state.mode === "finder"
      ? "Cards stay visible by default and re-rank when an executive prompt or saved brief is applied."
      : state.mode === "patterns"
        ? "Use the cards as concrete examples of the patterns showing up in the visible pool."
        : "Visible coach results stay on-screen at all times so selection never disappears behind filters."
  );
  setText(
    "patternCaption",
    state.mode === "patterns"
      ? "These are the measurable backgrounds and context signals that best align with the active executive brief inside the visible pool."
      : state.mode === "board"
        ? "These signals explain why some coaches rise to the top of the executive board."
        : "Use the menu above to move between use cases instead of taking in the full project at once."
  );
  setText(
    "tableTitle",
    state.mode === "patterns"
      ? "Pattern evidence board"
      : state.mode === "board"
        ? "Coach decision board"
        : state.mode === "finder"
          ? "Prompt-ranked board"
          : "Coach board"
  );
  setText(
    "tableCaption",
    state.mode === "patterns"
      ? "Use this board to identify which coaches best exemplify the success signals attached to the active brief."
      : state.mode === "board"
        ? "Use this board to make the actual executive call across current seats and potential hire fits."
        : state.mode === "finder"
          ? "Use this board to see which coaches best match the executive prompt and why."
          : "Use the comparison menu to focus on one coach-vs-coach report at a time."
  );
  setText(
    "decisionColumnHeader",
    state.mode === "patterns"
      ? "Evidence role"
      : state.mode === "board"
        ? "Executive call"
        : state.mode === "finder"
          ? "Prompt fit"
          : "Decision"
  );

  const finderPrompt = document.getElementById("finderPrompt");
  if (finderPrompt && !finderPrompt.value && state.finderPrompt) {
    finderPrompt.value = state.finderPrompt;
  }
}

function populateMeta() {
  const meta = dashboardData.meta || {};
  const summary = dashboardData.summary || {};
  setText("sourceFile", meta.sourceFile || "-");
  setText("sourceUpdated", formatDate(meta.sourceModifiedAt));
  setText("datasetSummary", `${summary.recordCount || 0} coach stints across ${summary.teamCount || 0} clubs`);
}

function renderFilterChips() {
  const leagueFilters = document.getElementById("leagueFilters");
  const statusFilters = document.getElementById("statusFilters");
  if (!leagueFilters || !statusFilters) return;
  leagueFilters.innerHTML = ((dashboardData.summary && dashboardData.summary.leagues) || [])
    .map((league) => renderChip(league, `data-league="${league}"`, state.selectedLeagues.has(league)))
    .join("");
  statusFilters.innerHTML = STATUS_OPTIONS
    .map((status) => renderChip(status.label, `data-status="${status.key}"`, state.selectedStatuses.has(status.key)))
    .join("");
}

function getFilteredRecords() {
  return (dashboardData.records || []).filter((record) => {
    if (!state.selectedLeagues.has(record.league)) return false;
    const status = record.isCurrent ? "current" : "former";
    if (!state.selectedStatuses.has(status)) return false;
    if ((record.totalMatches || 0) < state.minMatches) return false;
    if (!state.search) return true;
    const haystack = `${record.coachName} ${record.team} ${record.league} ${record.searchText || ""}`.toLowerCase();
    return haystack.includes(state.search);
  });
}

function buildPatternSummary(records) {
  const eligible = records.filter((record) => Number.isFinite(record.winPct));
  const averageWinPct = average(eligible.map((record) => record.winPct));
  const topThreshold = quantile(eligible.map((record) => record.winPct), 0.65);
  const strongRecords = eligible.filter((record) => (record.winPct || 0) >= topThreshold);
  const patterns = PATTERN_KEYS.map((pattern) => {
    const withSignal = eligible.filter((record) => patternValue(record, pattern.key));
    const withoutSignal = eligible.filter((record) => !patternValue(record, pattern.key));
    return {
      ...pattern,
      withCount: withSignal.length,
      withAverage: average(withSignal.map((record) => record.winPct)),
      withoutAverage: average(withoutSignal.map((record) => record.winPct)),
      successShare: strongRecords.length
        ? withSignal.filter((record) => (record.winPct || 0) >= topThreshold).length / strongRecords.length
        : 0,
    };
  })
    .filter((pattern) => pattern.withCount >= 3 && Number.isFinite(pattern.withAverage))
    .map((pattern) => ({
      ...pattern,
      delta: (pattern.withAverage || 0) - (pattern.withoutAverage || 0),
    }))
    .sort((left, right) => right.delta - left.delta);

  return {
    records,
    averageWinPct,
    topThreshold,
    patterns,
  };
}

function scoreRecord(record, patternSummary) {
  const topPatterns = patternSummary.patterns.slice(0, 4);
  const patternHits = topPatterns.filter((pattern) => patternValue(record, pattern.key)).length;
  const patternFit = topPatterns.length ? patternHits / topPatterns.length : 0;
  const weights = state.weights;
  const total = weights.performance + weights.experience + weights.stability + weights.pattern || 1;
  const experienceStrength =
    ((record.executive.leadershipIndex || 0) * 0.45) +
    ((record.executive.experienceBreadthIndex || 0) * 0.35) +
    ((record.experience.uslCoaching ? 1 : 0) * 0.2);
  const score =
    ((record.executive.performanceIndex || 0) * weights.performance +
      experienceStrength * weights.experience +
      (record.executive.stabilityIndex || 0) * weights.stability +
      patternFit * weights.pattern) /
    total;
  const diagnosticFit = computeDiagnosticFit(record);

  const tenureMonths = record.executive.tenureMonths || 0;
  const trend = deriveTrendSignal(record);
  const executiveScore = round((score + diagnosticFit * 0.12) * 100, 1);
  const decision = classifyDecision(record, executiveScore, patternSummary.averageWinPct, trend);
  return {
    ...record,
    executiveScore,
    patternFit: round(patternFit * 100, 1),
    diagnosticFit: round(diagnosticFit * 100, 1),
    experienceStrength: round(experienceStrength * 100, 1),
    trendLabel: trend.label,
    trendValue: trend.value,
    tenureLabel: tenureMonths ? `${Math.round(tenureMonths)} mo` : "Unknown",
    decision,
  };
}

function deriveTrendSignal(record) {
  if (record.trendHint === "negative") {
    return { label: "Negative pressure", value: -1 };
  }
  if (record.trendHint === "positive") {
    return { label: "Positive trajectory", value: 1 };
  }

  const detail = getRecordDetail(record);
  const notes = `${detail.notesOnStint || ""} ${detail.experienceSummary || ""}`.toLowerCase();
  if (/winless|fired|relieved|part ways|underperform|poor|let go/.test(notes)) {
    return { label: "Negative pressure", value: -1 };
  }
  if (/best season|first playoff|title|shield|coach of the year|record-setting|turnaround/.test(notes)) {
    return { label: "Positive trajectory", value: 1 };
  }
  if (record.isInterim) {
    return { label: "Interim context", value: 0 };
  }
  return { label: "Mixed / unclear", value: 0 };
}

function classifyDecision(record, score, avgWinPct, trend) {
  const winPct = record.winPct || 0;
  const matches = record.totalMatches || 0;
  const trendPressure = trend.value;

  if (state.mode === "patterns") {
    if (record.patternFit >= 70 && record.diagnosticFit >= 50) return "Pattern leader";
    if (record.patternFit >= 45 || record.diagnosticFit >= 35) return "Relevant example";
    return "Context only";
  }

  if (state.mode === "board") {
    if (record.isCurrent) {
      if (record.isInterim) return "Interim seat";
      if (matches < 10) return "Too early";
      if (winPct < (avgWinPct || 0) - 0.08 || trendPressure < 0) return "Transition risk";
      if (score >= 62 && winPct >= (avgWinPct || 0)) return "Retain";
      return "Monitor";
    }

    if (matches < 10) return "Context only";
    if (score >= 66) return "Strong hire fit";
    if (score >= 54) return "Secondary fit";
    return "Benchmark only";
  }

  if (state.mode === "retention") {
    if (record.isInterim) return "Interim seat";
    if (matches < 10) return "Too early";
    if (winPct < (avgWinPct || 0) - 0.08 || trendPressure < 0) return "Transition risk";
    if (score >= 62 && winPct >= (avgWinPct || 0)) return "Retain";
    return "Monitor";
  }

  if (state.mode === "finder") {
    return score >= 66 ? "Prompt match" : score >= 54 ? "Possible fit" : "Context only";
  }

  if (matches < 10) return "Context only";
  if (score >= 66) return "Strong hire fit";
  if (score >= 54) return "Secondary fit";
  return "Benchmark only";
}

function rankByPrompt(records, prompt) {
  const promptSignals = extractPromptSignals(prompt);
  const ranked = records
    .map((record) => {
      let matchScore = record.executiveScore;
      const searchText = `${record.searchText || ""} ${record.coachName} ${record.team}`.toLowerCase();
      promptSignals.terms.forEach((term) => {
        if (searchText.includes(term)) matchScore += 8;
      });
      promptSignals.required.forEach((signal) => {
        if (patternValue(record, signal)) matchScore += 10;
      });
      if (promptSignals.wantsStability) matchScore += (record.executive.stabilityIndex || 0) * 18;
      if (promptSignals.wantsTurnaround && record.signals.turnaroundEvidence) matchScore += 14;
      if (promptSignals.wantsPlayoff && record.signals.playoffHistory) matchScore += 14;
      if (promptSignals.wantsUSL && record.experience.uslCoaching) matchScore += 12;
      if (promptSignals.wantsLowRisk) matchScore += ((record.executive.stabilityIndex || 0) + (record.executive.leadershipIndex || 0)) * 10;
      return {
        ...record,
        promptMatchScore: round(matchScore, 1),
      };
    })
    .sort((left, right) => (right.promptMatchScore || 0) - (left.promptMatchScore || 0));

  return ranked.map((record) => ({
    ...record,
    executiveScore: record.promptMatchScore || record.executiveScore,
  }));
}

function extractPromptSignals(prompt) {
  const lowered = (prompt || "").toLowerCase();
  const termMatches = lowered.match(/[a-z]{4,}/g) || [];
  const required = [];
  if (/usl/.test(lowered)) required.push("uslCoaching");
  if (/college/.test(lowered)) required.push("collegeBackground");
  if (/international|global/.test(lowered)) required.push("internationalClubCoaching");
  if (/national team/.test(lowered)) required.push("nationalTeamCoaching");
  if (/playoff|championship|winner|title/.test(lowered)) required.push("playoffHistory");
  if (/turnaround|rebuild|transform/.test(lowered)) required.push("turnaroundEvidence");
  if (/off-field|gm|sporting|front office/.test(lowered)) required.push("offFieldContext");
  return {
    terms: [...new Set(termMatches)].slice(0, 12),
    required,
    wantsStability: /stable|stability|tenure|long-term|long term/.test(lowered),
    wantsTurnaround: /turnaround|rebuild|fix|recovery/.test(lowered),
    wantsPlayoff: /playoff|championship|title|winner/.test(lowered),
    wantsUSL: /usl/.test(lowered),
    wantsLowRisk: /safe|low risk|reliable|proven/.test(lowered),
  };
}

function renderKpis(records, patternSummary) {
  const container = document.getElementById("kpiGrid");
  if (!container) return;
  if (!records.length) {
    container.innerHTML = `<article class="kpi-card"><p class="kpi-label">No coaches</p><p class="kpi-value">0</p><p class="kpi-detail">Nothing matches the current filters.</p></article>`;
    return;
  }

  let cards;
  if (state.mode === "patterns") {
    cards = [
      {
        label: "Visible examples",
        value: records.length,
        detail: "Every coach currently visible in the comparison set.",
      },
      {
        label: "Pattern leaders",
        value: records.filter((record) => record.decision === "Pattern leader").length,
        detail: "Coaches whose histories best align with the active brief and strongest measurable signals.",
      },
      {
        label: "Brief fit avg",
        value: `${Math.round(average(records.map((record) => record.diagnosticFit)) || 0)}%`,
        detail: "Average alignment to the saved executive brief across the visible pool.",
      },
      {
        label: "Average win rate",
        value: percentage(patternSummary.averageWinPct),
        detail: "Historical outcome benchmark for the visible pool.",
      },
    ];
  } else if (state.mode === "board") {
    cards = [
      {
        label: "Visible coach pool",
        value: records.length,
        detail: "Current and former coaches available for an executive decision.",
      },
      {
        label: "Retention pressure",
        value: records.filter((record) => record.decision === "Transition risk").length,
        detail: "Current seats that show transition pressure on results, trend, or both.",
      },
      {
        label: "High-confidence fits",
        value: records.filter((record) => record.decision === "Strong hire fit" || record.decision === "Retain").length,
        detail: "Coaches who clear the higher-confidence threshold for the active board.",
      },
      {
        label: "Average win rate",
        value: percentage(patternSummary.averageWinPct),
        detail: "Historical outcome benchmark for the visible pool.",
      },
    ];
  } else {
    cards = [
      {
        label: "Visible coach pool",
        value: records.length,
        detail: "Every coach currently available to evaluate in this view.",
      },
      {
        label: "Strong fit count",
        value: records.filter((record) => record.decision === "Strong hire fit" || record.decision === "Prompt match").length,
        detail: "Coaches most aligned with success signals and experience.",
      },
      {
        label: "Top success pattern",
        value: patternSummary.patterns[0] ? patternSummary.patterns[0].label : "-",
        detail: "The strongest background edge in the visible pool.",
      },
      {
        label: "Average win rate",
        value: percentage(patternSummary.averageWinPct),
        detail: "Historical outcome benchmark for the visible pool.",
      },
    ];
  }

  container.innerHTML = cards.map(renderKpiCard).join("");
}

function renderKpiCard(card) {
  return `
    <article class="kpi-card">
      <p class="kpi-label">${escapeHtml(card.label)}</p>
      <p class="kpi-value">${escapeHtml(String(card.value))}</p>
      <p class="kpi-detail">${escapeHtml(card.detail)}</p>
    </article>
  `;
}

function renderInsights(records, patternSummary) {
  const container = document.getElementById("insightGrid");
  if (!container) return;
  if (!records.length) {
    container.innerHTML = "";
    return;
  }

  const top = records[0];
  const pressure = [...records].reverse().find((record) => record.decision === "Transition risk") || records[records.length - 1];
  const topPattern = patternSummary.patterns[0];
  let cards;
  if (state.mode === "patterns") {
    cards = [
      {
        title: "Best matching example",
        body: `${top.coachName} is the clearest example of the active brief in the visible pool, combining ${Math.round(top.patternFit)}% pattern fit with ${Math.round(top.diagnosticFit)}% brief fit.`,
      },
      {
        title: "Most instructive contrast",
        body: `${pressure.coachName} is useful as a contrast case because the history overlaps less with the saved brief or carries weaker contextual signals.`,
      },
      {
        title: "Strongest success pattern",
        body: topPattern
          ? `${topPattern.label} adds ${signedPercentage(topPattern.delta)} of win-rate lift versus coaches without that signal in the same visible pool.`
          : "The current visible pool is too narrow to isolate a stable pattern edge.",
      },
    ];
  } else if (state.mode === "board") {
    cards = [
      {
        title: "Top board result",
        body: `${top.coachName} currently leads the board as the strongest overall executive case in the visible pool.`,
      },
      {
        title: "Highest pressure seat",
        body: `${pressure.coachName} carries the most decision pressure based on results, trend, and context in the visible pool.`,
      },
      {
        title: "Strongest success pattern",
        body: topPattern
          ? `${topPattern.label} adds ${signedPercentage(topPattern.delta)} of win-rate lift versus coaches without that signal in the same visible pool.`
          : "The current visible pool is too narrow to isolate a stable pattern edge.",
      },
    ];
  } else {
    cards = [
      {
        title: "Best current signal",
        body:
          state.mode === "retention"
            ? `${top.coachName} is the strongest current retention case on the board with ${percentage(top.winPct)} win rate and ${top.tenureLabel} of tenure.`
            : `${top.coachName} currently leads the board as the best fit for the active hiring lens.`,
      },
      {
        title: "Highest pressure case",
        body:
          state.mode === "retention"
            ? `${pressure.coachName} carries the most pressure based on trend, results, and context in the visible pool.`
            : `${pressure.coachName} sits lowest in the visible pool and is more useful as a benchmark than as a target.`,
      },
      {
        title: "Strongest success pattern",
        body: topPattern
          ? `${topPattern.label} adds ${signedPercentage(topPattern.delta)} of win-rate lift versus coaches without that signal in the same visible pool.`
          : "The current visible pool is too narrow to isolate a stable pattern edge.",
      },
    ];
  }

  container.innerHTML = cards.map((card) => `
    <article class="insight-card">
      <h3>${escapeHtml(card.title)}</h3>
      <p>${escapeHtml(card.body)}</p>
    </article>
  `).join("");
}

function renderBenchmarks(patternSummary) {
  const container = document.getElementById("benchmarkList");
  if (!container) return;
  if (!patternSummary.patterns.length) {
    container.innerHTML = `<div class="empty-state">Not enough visible records to compare patterns.</div>`;
    return;
  }

  container.innerHTML = patternSummary.patterns.slice(0, 8).map((pattern) => `
    <div class="benchmark-row">
      <div class="benchmark-header">
        <div>
          <p class="benchmark-title">${escapeHtml(pattern.label)}</p>
          <p class="benchmark-detail">${pattern.withCount} coaches, ${signedPercentage(pattern.delta)} win-rate lift, ${percentage(pattern.successShare)} of top performers.</p>
        </div>
        <div class="benchmark-metric">${percentage(pattern.withAverage)}</div>
      </div>
      <div class="benchmark-track">
        <div class="benchmark-fill" style="width:${Math.max(10, Math.round((pattern.withAverage || 0) * 100))}%"></div>
      </div>
    </div>
  `).join("");
}

function renderCoachCards(records, selected) {
  const container = document.getElementById("coachCards");
  if (!container) return;
  if (!records.length) {
    container.innerHTML = `<div class="empty-state">No visible coaches. Loosen the filters or clear the search.</div>`;
    return;
  }

  container.innerHTML = records.slice(0, 12).map((record) => `
    <button class="coach-card ${selected && selected.id === record.id ? "is-selected" : ""}" type="button" data-record-id="${record.id}">
      <span class="coach-card-top">
        <span class="coach-card-league" style="background:${LEAGUE_COLORS[record.league] || "#1c2e49"}">${escapeHtml(record.league)}</span>
        <span class="coach-card-score">${record.executiveScore}</span>
      </span>
      <strong class="coach-card-name">${escapeHtml(record.coachName)}</strong>
      <span class="coach-card-team">${escapeHtml(record.team)}</span>
      <span class="coach-card-decision">${escapeHtml(record.decision)}</span>
      <span class="coach-card-meta">${percentage(record.winPct)} win rate · ${record.tenureLabel} · ${Math.round(record.patternFit)} pattern fit</span>
    </button>
  `).join("");
}

function renderTable(records, selected) {
  const body = document.getElementById("shortlistBody");
  if (!body) return;
  if (!records.length) {
    body.innerHTML = `<tr><td colspan="7"><div class="empty-state">No coaches match the current filter set.</div></td></tr>`;
    return;
  }

  body.innerHTML = records.slice(0, 20).map((record) => `
    <tr class="table-row ${selected && selected.id === record.id ? "is-selected" : ""}">
      <td>
        <button class="table-button" type="button" data-record-id="${record.id}">
          <span class="coach-name">
            <strong>${escapeHtml(record.coachName)}</strong>
            <span class="coach-subline">${escapeHtml(record.league)}</span>
          </span>
        </button>
      </td>
      <td>${escapeHtml(record.team)}</td>
      <td><span class="badge badge-${badgeTone(record.decision)}">${escapeHtml(record.decision)}</span></td>
      <td>${percentage(record.winPct)}</td>
      <td>${escapeHtml(record.tenureLabel)}</td>
      <td>${Math.round(record.patternFit)}</td>
      <td><span class="score-pill">${record.executiveScore}</span></td>
    </tr>
  `).join("");
}

function renderDossier(record, records, patternSummary) {
  const panel = document.getElementById("dossierPanel");
  if (!panel) return;
  if (!record) {
    panel.innerHTML = `<div class="empty-state">Select a visible coach card or row to open a full executive profile.</div>`;
    return;
  }

  const detail = getRecordDetail(record);
  if (!state.detailMap) {
    loadDetailMap();
  }

  const profile = buildCoachProfile(record, records, patternSummary);
  panel.innerHTML = `
    <div class="dossier-head">
      <div>
        <p class="detail-label">Coach profile</p>
        <h3 class="dossier-name">${escapeHtml(record.coachName)}</h3>
        <p class="dossier-subhead">${escapeHtml(record.team)} · ${escapeHtml(record.league)}</p>
      </div>
      <div class="dossier-score">
        <span>Score</span>
        <strong>${record.executiveScore}</strong>
      </div>
    </div>

    <div class="detail-chip-row">
      ${renderDetailChip(record.isCurrent ? "Current role" : "Former role")}
      ${record.isInterim ? renderDetailChip("Interim") : ""}
      ${record.age ? renderDetailChip(`Age ${record.age}`) : ""}
      ${record.seasonsCovered ? renderDetailChip(record.seasonsCovered) : ""}
      ${record.trendLabel ? renderDetailChip(record.trendLabel) : ""}
    </div>

    <div class="metric-grid">
      ${renderMetricCard(state.mode === "patterns" ? "Evidence role" : "Executive call", record.decision, profile.summary)}
      ${renderMetricCard("Track record", percentage(record.winPct), `${formatNumber(record.totalMatches)} matches · ${record.recordLabel || "record documented"}`)}
      ${renderMetricCard("Experience", `${Math.round(record.experienceStrength)}`, profile.experienceLine)}
      ${renderMetricCard("Pattern fit", `${Math.round(record.patternFit)}%`, profile.patternLine)}
      ${renderMetricCard("Diagnostic fit", `${Math.round(record.diagnosticFit)}%`, profile.diagnosticLine)}
    </div>

    <div class="detail-section">
      <p class="detail-label">Executive recommendation</p>
      <p class="dossier-text">${escapeHtml(profile.recommendation)}</p>
      <p class="dossier-text">${escapeHtml(profile.retentionView)}</p>
      <p class="dossier-text">${escapeHtml(profile.hiringView)}</p>
    </div>

    <div class="detail-section">
      <p class="detail-label">Coach story</p>
      <p class="dossier-text">${escapeHtml(profile.story)}</p>
    </div>

    ${detail.experienceSummary ? `
      <div class="detail-section">
        <p class="detail-label">Aggregated coaching history</p>
        <p class="dossier-text">${escapeHtml(detail.experienceSummary)}</p>
      </div>
    ` : !state.detailMap ? `
      <div class="detail-section">
        <p class="detail-label">Aggregated coaching history</p>
        <p class="dossier-text">Loading full coaching history...</p>
      </div>
    ` : ""}

    ${detail.notesOnStint ? `
      <div class="detail-section">
        <p class="detail-label">Club context and stint notes</p>
        <p class="dossier-text">${escapeHtml(detail.notesOnStint)}</p>
      </div>
    ` : !state.detailMap ? `
      <div class="detail-section">
        <p class="detail-label">Club context and stint notes</p>
        <p class="dossier-text">Loading full club context...</p>
      </div>
    ` : ""}
  `;
}

function buildCoachProfile(record, records, patternSummary) {
  const percentile = percentileRank(records.map((item) => item.executiveScore), record.executiveScore);
  const strongPatterns = patternSummary.patterns.slice(0, 4).filter((pattern) => patternValue(record, pattern.key));
  const patternNames = strongPatterns.map((pattern) => pattern.label.toLowerCase());
  const experienceBits = [];
  if (record.experience.uslCoaching) experienceBits.push("prior USL coaching");
  if (record.experience.americanCoaching) experienceBits.push("American coaching experience");
  if (record.signals.playoffHistory) experienceBits.push("playoff or title references");
  if (record.signals.turnaroundEvidence) experienceBits.push("turnaround evidence");
  if (record.signals.offFieldContext) experienceBits.push("off-field context exposure");

  const recommendation =
    state.mode === "patterns"
      ? `${record.coachName} is most useful here as a ${record.decision.toLowerCase()} for the active brief. The profile ranks in roughly the ${percentile}th percentile of the visible pool and shows how the saved criteria appear in a real coaching history.`
      : state.mode === "board"
        ? `${record.coachName} profiles as a ${record.decision.toLowerCase()} on the executive board. The case is being driven by ${percentage(record.winPct)} results, ${record.tenureLabel} of documented tenure, and ${record.trendLabel.toLowerCase()} context.`
        : state.mode === "retention"
          ? `${record.coachName} profiles as a ${record.decision.toLowerCase()} case. The seat ranks in roughly the ${percentile}th percentile of the visible pool, driven by ${percentage(record.winPct)} results, ${record.tenureLabel} of documented tenure, and ${record.trendLabel.toLowerCase()} context.`
          : `${record.coachName} profiles as a ${record.decision.toLowerCase()} based on the visible success patterns in this dataset. The case is strongest where documented results and coaching history align with higher-performing backgrounds.`;

  const retentionView =
    record.decision === "Transition risk"
      ? `For a firing or transition conversation, the pressure comes from weaker relative results or negative trend language in the notes, even after accounting for tenure and experience context.`
      : `For a retention conversation, the current case is supported by a combination of documented results, stability, and coaching background rather than win rate alone.`;

  const hiringView =
    patternNames.length
      ? `For a hiring conversation, this coach matches the strongest visible success patterns in the pool through ${patternNames.join(", ")}.`
      : `For a hiring conversation, this coach is more of a context benchmark than a clean model of the strongest success profile.`;

  const story = `${record.coachName} brings ${experienceBits.length ? experienceBits.join(", ") : "a narrower documented background"} into a ${record.team} stint covering ${record.seasonsCovered || "the documented seasons in the workbook"}. Notes and experience summaries suggest ${record.trendLabel.toLowerCase()} with ${record.signals.playoffHistory ? "documented playoff-level or title context" : "no clear playoff signal"} and ${record.signals.offFieldContext ? "visible executive or off-field complications in the record." : "limited off-field friction noted in the workbook."}`;

  return {
    summary: recommendation,
    experienceLine: `${record.executive.experienceBreadthCount} breadth signals and leadership index ${Math.round((record.executive.leadershipIndex || 0) * 100)}.`,
    patternLine: strongPatterns.length ? `Matches ${strongPatterns.length} of the strongest visible success patterns.` : "Limited overlap with the strongest visible success patterns.",
    diagnosticLine: state.diagnostic && hasDiagnosticContent(state.diagnostic) ? `Matches the saved executive brief at ${Math.round(record.diagnosticFit)}%.` : "No executive brief has been saved yet.",
    recommendation,
    retentionView,
    hiringView,
    story,
  };
}

function renderFinderSummary(records) {
  const container = document.getElementById("finderSummary");
  if (!container) return;
  if (state.finderLoading) {
    container.innerHTML = `<p>Running the Cloudflare search against the saved brief and the current prompt.</p>`;
    return;
  }
  if (!state.finderPrompt) {
    if (state.diagnostic && hasDiagnosticContent(state.diagnostic)) {
      container.innerHTML = `<p>No prompt applied yet. Use the saved executive brief to seed the search, or write a custom prompt for a narrower situation.</p>`;
      return;
    }
    container.innerHTML = `<p>No prompt applied. Enter a hiring situation to re-rank the coach pool.</p>`;
    return;
  }
  const top = records[0];
  if (!top) {
    container.innerHTML = `<p>No coaches matched the current prompt and filter set.</p>`;
    return;
  }
  container.innerHTML = `<p>Prompt applied. ${escapeHtml(top.coachName)} currently ranks first for this brief, followed by ${escapeHtml(records[1] ? records[1].coachName : "no second result")}. The ranking still keeps the saved executive brief and weighted evidence model in the background.</p>`;
}

function renderComparePanel(records) {
  const selectA = document.getElementById("compareCoachA");
  const selectB = document.getElementById("compareCoachB");
  const report = document.getElementById("compareReport");
  if (!selectA || !selectB || !report) return;

  if (!records.length) {
    selectA.innerHTML = "";
    selectB.innerHTML = "";
    report.innerHTML = `<div class="empty-state">No visible coaches to compare.</div>`;
    return;
  }

  if (!state.compareA || !records.some((record) => record.id === state.compareA)) {
    state.compareA = records[0].id;
  }
  if (!state.compareB || !records.some((record) => record.id === state.compareB) || state.compareB === state.compareA) {
    state.compareB = (records.find((record) => record.id !== state.compareA) || records[0]).id;
  }

  const options = records.slice(0, 40).map((record) => ({
    id: record.id,
    label: `${record.coachName} - ${record.team}`,
  }));

  selectA.innerHTML = options
    .map((option) => `<option value="${option.id}" ${option.id === state.compareA ? "selected" : ""}>${escapeHtml(option.label)}</option>`)
    .join("");
  selectB.innerHTML = options
    .map((option) => `<option value="${option.id}" ${option.id === state.compareB ? "selected" : ""}>${escapeHtml(option.label)}</option>`)
    .join("");

  const coachA = records.find((record) => record.id === state.compareA);
  const coachB = records.find((record) => record.id === state.compareB);
  if (!coachA || !coachB) {
    report.innerHTML = `<div class="empty-state">Choose two coaches to compare.</div>`;
    return;
  }

  const comparisonKey = buildCompareRequestKey(coachA.id, coachB.id);
  if (serviceApi && serviceApi.isConfigured()) {
    void requestCompareResult(coachA, coachB, comparisonKey);
  }

  const comparison =
    state.compareResultKey === comparisonKey && state.compareResult
      ? normalizeComparisonResult(state.compareResult, coachA, coachB)
      : compareCoaches(coachA, coachB);

  report.innerHTML = `
    <div class="compare-winner">
      <p class="detail-label">Executive call</p>
      <h3>${escapeHtml(comparison.winner)}</h3>
      <p>${escapeHtml(comparison.summary)}</p>
    </div>
    <div class="compare-columns">
      <div class="compare-card">
        <strong>${escapeHtml(coachA.coachName)}</strong>
        <p>${escapeHtml(comparison.aCase)}</p>
      </div>
      <div class="compare-card">
        <strong>${escapeHtml(coachB.coachName)}</strong>
        <p>${escapeHtml(comparison.bCase)}</p>
      </div>
    </div>
    ${state.compareLoadingKey === comparisonKey ? `<p class="service-note">Refreshing this comparison from the Cloudflare service.</p>` : ""}
  `;
}

function compareCoaches(coachA, coachB) {
  const aStrength = coachA.executiveScore + (coachA.diagnosticFit * 0.2) + (coachA.trendValue * 6);
  const bStrength = coachB.executiveScore + (coachB.diagnosticFit * 0.2) + (coachB.trendValue * 6);
  const winnerRecord = aStrength >= bStrength ? coachA : coachB;
  const loserRecord = winnerRecord.id === coachA.id ? coachB : coachA;
  const winnerReasons = buildComparisonReasons(winnerRecord, loserRecord);
  return {
    winner: `${winnerRecord.coachName} has the stronger overall executive case`,
    summary: `${winnerRecord.coachName} comes out ahead because ${winnerReasons.join(", ")} compared with ${loserRecord.coachName}.`,
    aCase: `${coachA.coachName} brings ${percentage(coachA.winPct)} win rate, ${coachA.tenureLabel} tenure, ${Math.round(coachA.patternFit)}% pattern fit, ${Math.round(coachA.diagnosticFit)}% brief fit, and a ${coachA.trendLabel.toLowerCase()} signal. ${coachA === winnerRecord ? `Edge: ${winnerReasons.join(", ")}.` : `Gap: ${winnerReasons.join(", ")} favor ${winnerRecord.coachName}.`}`,
    bCase: `${coachB.coachName} brings ${percentage(coachB.winPct)} win rate, ${coachB.tenureLabel} tenure, ${Math.round(coachB.patternFit)}% pattern fit, ${Math.round(coachB.diagnosticFit)}% brief fit, and a ${coachB.trendLabel.toLowerCase()} signal. ${coachB === winnerRecord ? `Edge: ${winnerReasons.join(", ")}.` : `Gap: ${winnerReasons.join(", ")} favor ${winnerRecord.coachName}.`}`,
  };
}

async function runFinderSearch() {
  const prompt = document.getElementById("finderPrompt");
  state.finderPrompt = prompt ? prompt.value.trim() : "";
  state.mode = "finder";
  state.finderRemoteResults = null;

  if (!state.finderPrompt || !serviceApi || !serviceApi.isConfigured()) {
    render();
    if (state.finderPrompt && (!serviceApi || !serviceApi.isConfigured())) {
      setServiceStatus("finderSyncStatus", "Running on the local demo data. Add the Cloudflare Worker URL to use the backend search.");
    }
    return;
  }

  state.finderLoading = true;
  setServiceStatus("finderSyncStatus", "Saving a live search result is enabled once this search finishes.");
  render();

  try {
    const league = state.selectedLeagues.size === 1 ? [...state.selectedLeagues][0] : "";
    const currentOnly = state.selectedStatuses.size === 1 && state.selectedStatuses.has("current");
    const results = await serviceApi.searchRecommendations({
      prompt: state.finderPrompt,
      query: state.search,
      league,
      currentOnly,
      limit: 25,
      brief: state.diagnostic,
    });
    state.finderRemoteResults = results;
    setServiceStatus("finderSyncStatus", "Cloudflare search results loaded. You can save this shortlist as a shareable report.");
  } catch (error) {
    state.finderRemoteResults = null;
    setServiceStatus("finderSyncStatus", `Cloudflare search failed, so the page fell back to the local ranking. ${error.message}`);
  } finally {
    state.finderLoading = false;
    render();
  }
}

function buildCompareRequestKey(coachAId, coachBId) {
  return [coachAId || "", coachBId || "", (state.diagnostic || {}).remoteBriefId || ""].join("::");
}

async function requestCompareResult(coachA, coachB, comparisonKey) {
  if (!coachA || !coachB) return;
  if (state.compareResultKey === comparisonKey || state.compareLoadingKey === comparisonKey) return;

  state.compareLoadingKey = comparisonKey;
  setServiceStatus("compareSyncStatus", "Refreshing the compare report from the Cloudflare service.");

  try {
    const result = await serviceApi.compareCoachOptions({
      coachAId: coachA.id,
      coachBId: coachB.id,
      brief: state.diagnostic,
    });
    state.compareResult = result;
    state.compareResultKey = comparisonKey;
    setServiceStatus("compareSyncStatus", "Cloudflare compare report loaded. You can save this report now.");
  } catch (error) {
    state.compareResult = null;
    state.compareResultKey = "";
    setServiceStatus("compareSyncStatus", `Cloudflare compare failed, so the page kept the local comparison. ${error.message}`);
  } finally {
    state.compareLoadingKey = "";
    render();
  }
}

function normalizeComparisonResult(result, coachA, coachB) {
  if (!result) return compareCoaches(coachA, coachB);
  if (!result.winner_name) return result;

  const coachAScore = result.coach_a && Number.isFinite(result.coach_a.score) ? result.coach_a.score : coachA.executiveScore;
  const coachBScore = result.coach_b && Number.isFinite(result.coach_b.score) ? result.coach_b.score : coachB.executiveScore;

  return {
    winner: `${result.winner_name} has the stronger overall executive case`,
    summary: result.summary || `${result.winner_name} edges the comparison on the current service model.`,
    aCase: `${coachA.coachName} carries a service score of ${round(coachAScore, 1)}, ${percentage(coachA.winPct)} win rate, ${coachA.tenureLabel} tenure, and ${Math.round(coachA.patternFit)}% local pattern fit.`,
    bCase: `${coachB.coachName} carries a service score of ${round(coachBScore, 1)}, ${percentage(coachB.winPct)} win rate, ${coachB.tenureLabel} tenure, and ${Math.round(coachB.patternFit)}% local pattern fit.`,
  };
}

async function saveFinderReport() {
  if (!serviceApi || !serviceApi.isConfigured()) {
    setServiceStatus("finderSyncStatus", "Add the Cloudflare Worker URL before saving reports.");
    return;
  }
  if (!state.finderPrompt) {
    setServiceStatus("finderSyncStatus", "Run a finder search first so there is something to save.");
    return;
  }

  const records = getCurrentVisibleRecords();

  try {
    const report = await serviceApi.saveReport({
      briefPublicId: (state.diagnostic || {}).remoteBriefId || "",
      reportType: "finder",
      title: `Coach finder: ${state.finderPrompt.slice(0, 48) || "Saved shortlist"}`,
      payload: {
        prompt: state.finderPrompt,
        records: records.slice(0, 10),
      },
    });
    if (!report) return;
    setServiceStatus("finderSyncStatus", `Search report saved. <a class="status-link" href="${buildShareableReportUrl(report.publicId)}">Open the saved report</a>`);
  } catch (error) {
    setServiceStatus("finderSyncStatus", `Could not save the search report. ${error.message}`);
  }
}

async function saveCompareReport() {
  if (!serviceApi || !serviceApi.isConfigured()) {
    setServiceStatus("compareSyncStatus", "Add the Cloudflare Worker URL before saving reports.");
    return;
  }

  const records = getCurrentVisibleRecords();
  const coachA = records.find((record) => record.id === state.compareA);
  const coachB = records.find((record) => record.id === state.compareB);

  if (!coachA || !coachB) {
    setServiceStatus("compareSyncStatus", "Choose two coaches before saving a compare report.");
    return;
  }

  const result = normalizeComparisonResult(state.compareResult, coachA, coachB);

  try {
    const report = await serviceApi.saveReport({
      briefPublicId: (state.diagnostic || {}).remoteBriefId || "",
      reportType: "compare",
      title: `${coachA.coachName} vs ${coachB.coachName}`,
      payload: {
        coach_a_id: coachA.id,
        coach_b_id: coachB.id,
        result,
      },
    });
    if (!report) return;
    setServiceStatus("compareSyncStatus", `Compare report saved. <a class="status-link" href="${buildShareableReportUrl(report.publicId)}">Open the saved report</a>`);
  } catch (error) {
    setServiceStatus("compareSyncStatus", `Could not save the compare report. ${error.message}`);
  }
}

function renderMetricCard(label, value, copy) {
  return `
    <div class="metric-card">
      <p class="detail-label">${escapeHtml(label)}</p>
      <strong>${escapeHtml(String(value))}</strong>
      <p class="metric-copy">${escapeHtml(copy)}</p>
    </div>
  `;
}

function renderDetailChip(label) {
  return `<span class="detail-chip">${escapeHtml(label)}</span>`;
}

function syncSelectedRecord(records) {
  if (!records.length) return null;
  const selected = records.find((record) => record.id === state.selectedRecordId) || records[0];
  state.selectedRecordId = selected.id;
  return selected;
}

function patternValue(record, key) {
  if (key in (record.experience || {})) return Boolean(record.experience[key]);
  if (key in (record.signals || {})) return Boolean(record.signals[key]);
  return false;
}

function getRecordDetail(record) {
  if (!record || !state.detailMap) return {};
  return state.detailMap[record.id] || {};
}

function loadDetailMap() {
  if (state.detailPromise) return state.detailPromise;
  state.detailPromise = fetch("./data/coach_details.json")
    .then((response) => {
      if (!response.ok) {
        throw new Error(`Failed to load coach details: ${response.status}`);
      }
      return response.json();
    })
    .then((detailMap) => {
      state.detailMap = detailMap || {};
      render();
      return state.detailMap;
    })
    .catch(() => {
      state.detailMap = {};
      render();
      return state.detailMap;
    });
  return state.detailPromise;
}

function loadDiagnosticProfile() {
  try {
    const raw = window.localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    if (!raw) return emptyDiagnosticProfile();
    const parsed = JSON.parse(raw);
    return {
      remoteBriefId: parsed.remoteBriefId || null,
      organizationName: parsed.organizationName || "",
      decisionType: parsed.decisionType || "",
      situation: parsed.situation || "",
      archetype: parsed.archetype || "",
      timeframe: parsed.timeframe || "",
      risk: parsed.risk || "",
      priorities: Array.isArray(parsed.priorities) ? parsed.priorities : [],
    };
  } catch {
    return emptyDiagnosticProfile();
  }
}

function computeDiagnosticFit(record) {
  const diagnostic = state.diagnostic;
  if (!diagnostic || !hasDiagnosticContent(diagnostic)) return 0;
  let score = 0;
  let totalChecks = 0;
  const priorityChecks = {
    usl_experience: () => record.experience.uslCoaching,
    stability: () => (record.executive.stabilityIndex || 0) >= 0.55,
    playoff_history: () => record.signals.playoffHistory,
    turnaround: () => record.signals.turnaroundEvidence,
    development: () => record.signals.youthBackground || record.signals.collegeBackground,
    off_field: () => record.signals.offFieldContext,
    low_risk: () => (record.executive.stabilityIndex || 0) >= 0.6 && (record.executive.leadershipIndex || 0) >= 0.45,
  };

  diagnostic.priorities.forEach((priority) => {
    if (!priorityChecks[priority]) return;
    totalChecks += 1;
    if (priorityChecks[priority]()) score += 1;
  });

  if (diagnostic.archetype === "win_now") {
    totalChecks += 1;
    score += (record.winPct || 0) >= 0.45 ? 0.8 : 0;
  } else if (diagnostic.archetype === "stable_operator") {
    totalChecks += 1;
    score += (record.executive.stabilityIndex || 0) >= 0.65 ? 0.8 : 0;
  } else if (diagnostic.archetype === "turnaround_builder") {
    totalChecks += 1;
    score += record.signals.turnaroundEvidence ? 0.8 : 0;
  } else if (diagnostic.archetype === "developer") {
    totalChecks += 1;
    score += record.signals.youthBackground || record.signals.collegeBackground ? 0.8 : 0;
  }

  if (diagnostic.timeframe === "immediate") {
    totalChecks += 1;
    score += (record.executive.performanceIndex || 0) >= 0.5 && (record.executive.sampleStrength || 0) >= 0.4 ? 0.7 : 0;
  } else if (diagnostic.timeframe === "1-2 seasons") {
    totalChecks += 1;
    score += (record.executive.stabilityIndex || 0) >= 0.45 ? 0.7 : 0;
  } else if (diagnostic.timeframe === "long-term") {
    totalChecks += 1;
    score += ((record.executive.stabilityIndex || 0) >= 0.6 || record.signals.youthBackground || record.signals.collegeBackground) ? 0.7 : 0;
  }

  if (diagnostic.risk === "low") {
    totalChecks += 1;
    score += ((record.executive.stabilityIndex || 0) >= 0.6 && (record.executive.leadershipIndex || 0) >= 0.45) ? 0.7 : 0;
  } else if (diagnostic.risk === "moderate") {
    totalChecks += 1;
    score += ((record.executive.stabilityIndex || 0) >= 0.45 || (record.executive.leadershipIndex || 0) >= 0.4) ? 0.7 : 0;
  } else if (diagnostic.risk === "high") {
    totalChecks += 1;
    score += (record.signals.turnaroundEvidence || record.experience.internationalClubCoaching || record.experience.nationalTeamCoaching) ? 0.7 : 0;
  }

  if (diagnostic.decisionType === "retain_current") {
    totalChecks += 1;
    score += (record.isCurrent && !record.isInterim) ? 0.6 : 0;
  } else if (diagnostic.decisionType === "replace_and_hire") {
    totalChecks += 1;
    score += !record.isCurrent ? 0.6 : 0;
  } else if (diagnostic.decisionType === "build_shortlist") {
    totalChecks += 1;
    score += (record.executive.experienceBreadthIndex || 0) >= 0.45 ? 0.6 : 0;
  }

  return score / Math.max(totalChecks, 1);
}

function renderBriefSummary() {
  const container = document.getElementById("briefSummary");
  if (!container) return;
  const diagnostic = state.diagnostic;
  if (!diagnostic || !hasDiagnosticContent(diagnostic)) {
    container.innerHTML = `<p>No executive brief saved yet. Start on the Diagnostic page to set the executive need and coaching profile.</p>`;
    return;
  }
  const priorities = diagnostic.priorities.length ? diagnostic.priorities.map(formatPriorityLabel).join(", ") : "no priorities selected";
  const archetype = diagnostic.archetype ? formatArchetypeLabel(diagnostic.archetype) : "no archetype selected";
  container.innerHTML = `
    <p><strong>Active executive brief</strong></p>
    <p>${escapeHtml(describeDecisionType(diagnostic.decisionType))} focused on a ${escapeHtml(archetype)}.</p>
    <p>Time horizon: ${escapeHtml(describeTimeframe(diagnostic.timeframe))}. Risk tolerance: ${escapeHtml(describeRisk(diagnostic.risk))}.</p>
    <p>Priorities: ${escapeHtml(priorities)}.</p>
    <p>${escapeHtml(diagnostic.situation || "Add a situation summary on the Diagnostic page so each downstream page can explain the recommendation in context.")}</p>
  `;
}

function renderDiagnosticPanels(records, patternSummary) {
  const diagnostic = state.diagnostic;
  const needs = document.getElementById("briefNeeds");
  const patterns = document.getElementById("briefPatterns");
  const guide = document.getElementById("briefGuide");
  if (!needs && !patterns && !guide) return;

  if (!diagnostic || !hasDiagnosticContent(diagnostic)) {
    const empty = `<p>Save an executive brief on the Diagnostic page to turn this page into a guided decision sequence.</p>`;
    if (needs) needs.innerHTML = empty;
    if (patterns) patterns.innerHTML = empty;
    if (guide) guide.innerHTML = empty;
    return;
  }

  if (needs) {
    needs.innerHTML = `
      <ul class="brief-list">
        <li>${escapeHtml(describeDecisionType(diagnostic.decisionType))}.</li>
        <li>${escapeHtml(formatArchetypeLabel(diagnostic.archetype))} with ${escapeHtml(describeRisk(diagnostic.risk))} risk tolerance.</li>
        <li>${escapeHtml(describeTimeframe(diagnostic.timeframe))} time horizon.</li>
      </ul>
    `;
  }

  if (patterns) {
    const lines = buildPriorityPatternLines(records, patternSummary, diagnostic);
    patterns.innerHTML = lines.length
      ? `<ul class="brief-list">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`
      : `<p>The saved brief exists, but the current filter set is too narrow to isolate a stable pattern story. Loosen the filters to broaden the evidence pool.</p>`;
  }

  if (guide) {
    guide.innerHTML = `
      <ul class="brief-list">
        ${buildModeGuideLines(state.mode).map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
      </ul>
    `;
  }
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
    win_now: "win-now coach",
    stable_operator: "stable operator",
    turnaround_builder: "turnaround builder",
    developer: "development-focused coach",
  }[archetype] || archetype;
}

function emptyDiagnosticProfile() {
  return {
    remoteBriefId: null,
    organizationName: "",
    decisionType: "",
    situation: "",
    archetype: "",
    timeframe: "",
    risk: "",
    priorities: [],
  };
}

function hasDiagnosticContent(diagnostic) {
  return Boolean(
    diagnostic &&
      (diagnostic.decisionType || diagnostic.situation || diagnostic.archetype || diagnostic.timeframe || diagnostic.risk || (diagnostic.priorities && diagnostic.priorities.length))
  );
}

function buildPriorityPatternLines(records, patternSummary, diagnostic) {
  const lines = [];
  const priorityMap = {
    usl_experience: {
      label: "USL experience",
      check: (record) => record.experience.uslCoaching,
    },
    stability: {
      label: "stability",
      check: (record) => (record.executive.stabilityIndex || 0) >= 0.55,
    },
    playoff_history: {
      label: "playoff history",
      check: (record) => record.signals.playoffHistory,
    },
    turnaround: {
      label: "turnaround ability",
      check: (record) => record.signals.turnaroundEvidence,
    },
    development: {
      label: "development background",
      check: (record) => record.signals.youthBackground || record.signals.collegeBackground,
    },
    off_field: {
      label: "off-field leadership exposure",
      check: (record) => record.signals.offFieldContext,
    },
    low_risk: {
      label: "low-risk profile",
      check: (record) => (record.executive.stabilityIndex || 0) >= 0.6 && (record.executive.leadershipIndex || 0) >= 0.45,
    },
  };

  const eligible = records.filter((record) => Number.isFinite(record.winPct));
  diagnostic.priorities.forEach((priority) => {
    const config = priorityMap[priority];
    if (!config) return;
    const matching = eligible.filter((record) => config.check(record));
    if (matching.length < 2) return;
    const avg = average(matching.map((record) => record.winPct));
    const delta = Number.isFinite(avg) && Number.isFinite(patternSummary.averageWinPct) ? avg - patternSummary.averageWinPct : null;
    lines.push(`${config.label} shows up in ${matching.length} visible coaches and averages ${percentage(avg)}, ${signedPercentage(delta)} versus the current pool.`);
  });

  if (diagnostic.archetype) {
    const archetypeLine = {
      win_now: "The win-now archetype favors stronger immediate results and playoff-level references.",
      stable_operator: "The stable-operator archetype favors longer-tenure, lower-volatility profiles.",
      turnaround_builder: "The turnaround-builder archetype favors coaches with recovery or rebuild language in their histories.",
      developer: "The development archetype favors college, academy, and player-development backgrounds.",
    }[diagnostic.archetype];
    if (archetypeLine) lines.unshift(archetypeLine);
  }

  if (!lines.length && patternSummary.patterns[0]) {
    lines.push(`${patternSummary.patterns[0].label} is still the clearest broad success pattern in the visible pool at ${signedPercentage(patternSummary.patterns[0].delta)} of win-rate lift.`);
  }

  return lines.slice(0, 4);
}

function buildModeGuideLines(mode) {
  if (mode === "patterns") {
    return [
      "Read this page as the translation layer between the executive brief and the raw coaching histories.",
      "Use the pattern rows to explain why certain backgrounds overperform, then click coaches as concrete examples.",
      "Move to Coach Board once the patterns look directionally right.",
    ];
  }

  if (mode === "board") {
    return [
      "Use this page for the actual executive call: retain, monitor, transition, or shortlist.",
      "The coach cards and board are ranking the same pool, while the dossier turns the selected coach into a presentable profile.",
      "Move to Search + Compare once you have finalists and want a more directed case.",
    ];
  }

  return [
    "Use the saved brief to seed the search if you want a fast first pass.",
    "Use Compare after narrowing the pool to two finalists.",
    "The underlying evidence model still comes from the same weighted board and visible patterns.",
  ];
}

function buildComparisonReasons(winner, loser) {
  const reasons = [];
  if ((winner.diagnosticFit || 0) > (loser.diagnosticFit || 0) + 8) {
    reasons.push(`a stronger brief fit (${Math.round(winner.diagnosticFit)}% versus ${Math.round(loser.diagnosticFit)}%)`);
  }
  if ((winner.patternFit || 0) > (loser.patternFit || 0) + 8) {
    reasons.push("better overlap with observed success patterns");
  }
  if ((winner.executive.stabilityIndex || 0) > (loser.executive.stabilityIndex || 0) + 0.08) {
    reasons.push("a more stable tenure profile");
  }
  if ((winner.winPct || 0) > (loser.winPct || 0) + 0.06) {
    reasons.push("stronger documented results");
  }
  if (winner.trendValue > loser.trendValue) {
    reasons.push("better trend language in the workbook notes");
  }
  if (!reasons.length) reasons.push("the overall weighted evidence model is slightly stronger");
  return reasons.slice(0, 3);
}

function buildBriefPrompt(diagnostic) {
  if (!diagnostic || !hasDiagnosticContent(diagnostic)) return "";
  const parts = [
    describeDecisionType(diagnostic.decisionType),
    diagnostic.archetype ? `looking for a ${formatArchetypeLabel(diagnostic.archetype)}` : "",
    diagnostic.priorities && diagnostic.priorities.length ? `with priorities in ${diagnostic.priorities.map(formatPriorityLabel).join(", ")}` : "",
    diagnostic.timeframe ? `over a ${describeTimeframe(diagnostic.timeframe).toLowerCase()}` : "",
    diagnostic.risk ? `with ${describeRisk(diagnostic.risk).toLowerCase()} risk tolerance` : "",
    diagnostic.situation || "",
  ].filter(Boolean);
  return parts.join(". ");
}

function describeDecisionType(decisionType) {
  return {
    retain_current: "Retention review for the current seat",
    replace_and_hire: "Replacement search for the next coach",
    build_shortlist: "Shortlist build for an upcoming executive decision",
  }[decisionType] || "Executive coaching review";
}

function describeTimeframe(timeframe) {
  return {
    immediate: "Immediate impact",
    "1-2 seasons": "One to two seasons",
    "long-term": "Long-term build",
  }[timeframe] || "Unspecified horizon";
}

function describeRisk(risk) {
  return {
    low: "Low",
    moderate: "Moderate",
    high: "High",
  }[risk] || "Unspecified";
}

function normalizeMode(mode) {
  if (mode === "retention") return "patterns";
  if (mode === "hiring") return "board";
  return mode || "patterns";
}

function persistDiagnosticProfile(profile) {
  window.localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(profile));
}

function buildPageUrl(page, params = {}) {
  const url = new URL(page, window.location.href);
  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    } else {
      url.searchParams.delete(key);
    }
  });
  return url.toString();
}

function buildShareableReportUrl(reportId) {
  return buildPageUrl("./search-compare.html", {
    brief: (state.diagnostic || {}).remoteBriefId || "",
    report: reportId,
  });
}

function syncBriefLinks() {
  const briefId = (state.diagnostic || {}).remoteBriefId || "";
  document.querySelectorAll("a[href]").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    if (!/\.html($|\?)/.test(href)) return;
    const url = new URL(href, window.location.href);
    if (briefId) {
      url.searchParams.set("brief", briefId);
    } else {
      url.searchParams.delete("brief");
    }
    if (url.pathname.endsWith("search-compare.html")) {
      if (!url.searchParams.get("report")) {
        url.searchParams.delete("report");
      }
    } else {
      url.searchParams.delete("report");
    }
    link.href = `${url.pathname.split("/").pop()}${url.search}${url.hash}`;
  });
}

function setServiceStatus(id, message) {
  const element = document.getElementById(id);
  if (!element) return;
  if (!message) {
    element.innerHTML = "";
    return;
  }
  element.innerHTML = message;
}

function renderChip(label, attributes, active) {
  return `<button class="chip ${active ? "is-active" : ""}" type="button" ${attributes}>${escapeHtml(label)}</button>`;
}

function badgeTone(decision) {
  if (["Retain", "Strong hire fit", "Prompt match", "Pattern leader"].includes(decision)) return "positive";
  if (["Transition risk"].includes(decision)) return "danger";
  if (["Monitor", "Secondary fit", "Possible fit", "Relevant example"].includes(decision)) return "warning";
  return "neutral";
}

function toggleSetValue(set, value) {
  if (set.has(value)) set.delete(value);
  else set.add(value);
}

function average(values) {
  const numbers = values.filter((value) => Number.isFinite(value));
  if (!numbers.length) return null;
  return numbers.reduce((sum, value) => sum + value, 0) / numbers.length;
}

function quantile(values, q) {
  const numbers = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!numbers.length) return 0;
  const pos = (numbers.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = numbers[base + 1];
  return numbers[base] + (next !== undefined ? rest * (next - numbers[base]) : 0);
}

function percentileRank(values, value) {
  const numbers = values.filter((entry) => Number.isFinite(entry)).sort((a, b) => a - b);
  if (!numbers.length) return 0;
  const below = numbers.filter((entry) => entry <= value).length;
  return Math.round((below / numbers.length) * 100);
}

function percentage(value) {
  if (!Number.isFinite(value)) return "-";
  return `${Math.round(value * 100)}%`;
}

function signedPercentage(value) {
  if (!Number.isFinite(value)) return "-";
  const points = Math.round(value * 100);
  return `${points >= 0 ? "+" : ""}${points} pts`;
}

function formatNumber(value) {
  return Number.isFinite(value) ? String(value) : "-";
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function setText(id, value) {
  const node = document.getElementById(id);
  if (node) node.textContent = value;
}

function setDisplay(id, value) {
  const node = document.getElementById(id);
  if (node) node.style.display = value;
}

function setInputState(inputId, valueId, value) {
  const input = document.getElementById(inputId);
  const label = document.getElementById(valueId);
  if (input) input.value = String(value);
  if (label) label.textContent = String(value);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
