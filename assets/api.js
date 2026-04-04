(function () {
  const config = window.COACH_APP_CONFIG || {};

  function trimTrailingSlash(value) {
    return String(value || "").replace(/\/+$/, "");
  }

  function getApiBaseUrl() {
    return trimTrailingSlash(config.apiBaseUrl);
  }

  function isConfigured() {
    return Boolean(getApiBaseUrl());
  }

  function buildApiUrl(path) {
    return `${getApiBaseUrl()}${path}`;
  }

  async function request(path, init = {}) {
    if (!isConfigured()) {
      return null;
    }

    const headers = {
      ...(init.body ? { "content-type": "application/json; charset=utf-8" } : {}),
      ...(init.headers || {}),
    };

    const response = await fetch(buildApiUrl(path), {
      ...init,
      headers,
    });

    if (!response.ok) {
      let message = `Request failed with ${response.status}`;
      try {
        const errorPayload = await response.json();
        message = errorPayload.error || message;
      } catch {
        // Keep the fallback message.
      }
      throw new Error(message);
    }

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  function mapBriefToApi(profile = {}) {
    return {
      sport_slug: "soccer",
      organization_name: profile.organizationName || null,
      decision_type: profile.decisionType || null,
      archetype: profile.archetype || null,
      timeframe: profile.timeframe || null,
      risk: profile.risk || null,
      priorities: Array.isArray(profile.priorities) ? profile.priorities : [],
      situation: profile.situation || null,
    };
  }

  function normalizeBrief(brief = {}) {
    return {
      remoteBriefId: brief.public_id || null,
      organizationName: brief.organization_name || "",
      decisionType: brief.decision_type || "",
      situation: brief.situation || "",
      archetype: brief.archetype || "",
      timeframe: brief.timeframe || "",
      risk: brief.risk || "",
      priorities: Array.isArray(brief.priorities) ? brief.priorities : [],
    };
  }

  function normalizeCoachRecord(record = {}) {
    return {
      id: record.id,
      age: record.age ?? null,
      league: record.league_name || record.league || "",
      team: record.team_name || record.team || "",
      coachName: record.coach_name || record.coachName || "",
      seasonsCovered: record.seasons_covered || record.seasonsCovered || "",
      coveredYears: record.covered_years || record.coveredYears || [],
      dateHired: record.date_hired || record.dateHired || null,
      dateDeparted: record.date_departed || record.dateDeparted || null,
      isCurrent: typeof record.is_current === "boolean" ? record.is_current : Boolean(record.isCurrent),
      isInterim: typeof record.is_interim === "boolean" ? record.is_interim : Boolean(record.isInterim),
      recordLabel: record.record_label || record.recordLabel || "",
      wins: record.wins ?? null,
      draws: record.draws ?? null,
      losses: record.losses ?? null,
      totalMatches: record.total_matches ?? record.totalMatches ?? null,
      winPct: record.win_pct ?? record.winPct ?? null,
      trendHint: record.trend_hint || record.trendHint || "",
      experienceSummary: record.experience_summary || record.experienceSummary || "",
      notesOnStint: record.notes_on_stint || record.notesOnStint || "",
      references: record.references_text || record.references || "",
      experience: record.experience || {},
      executive: record.executive || {},
      signals: record.signals || {},
      searchText: record.search_text || record.searchText || "",
      executiveScore: record.service_score ?? record.executiveScore ?? 0,
      serviceScore: record.service_score ?? record.serviceScore ?? record.executiveScore ?? null,
      briefFit: record.brief_fit ?? record.briefFit ?? record.diagnosticFit ?? null,
      source: {
        sheet: record.source_sheet || (record.source || {}).sheet || "",
        row: record.source_row ?? (record.source || {}).row ?? null,
      },
    };
  }

  function normalizeReport(report = {}) {
    return {
      publicId: report.public_id || "",
      reportType: report.report_type || "",
      title: report.title || "",
      createdAt: report.created_at || "",
      payload: report.payload || {},
      brief: report.brief ? normalizeBrief(report.brief) : null,
    };
  }

  async function saveBrief(profile) {
    const payload = await request("/api/briefs", {
      method: "POST",
      body: JSON.stringify(mapBriefToApi(profile)),
    });
    return payload && payload.brief ? normalizeBrief(payload.brief) : null;
  }

  async function fetchBrief(publicId) {
    const payload = await request(`/api/briefs/${encodeURIComponent(publicId)}`);
    return payload && payload.brief ? normalizeBrief(payload.brief) : null;
  }

  async function searchRecommendations({ prompt = "", query = "", league = "", currentOnly = false, limit = 25, brief = {} } = {}) {
    const payload = await request("/api/recommendations/search", {
      method: "POST",
      body: JSON.stringify({
        prompt,
        query,
        league,
        current_only: currentOnly,
        limit,
        brief: mapBriefToApi(brief),
      }),
    });

    return ((payload && payload.records) || []).map(normalizeCoachRecord);
  }

  async function compareCoachOptions({ coachAId, coachBId, brief = {} } = {}) {
    return request("/api/recommendations/compare", {
      method: "POST",
      body: JSON.stringify({
        coach_a_id: coachAId,
        coach_b_id: coachBId,
        brief: mapBriefToApi(brief),
      }),
    });
  }

  async function saveReport({ briefPublicId = "", reportType = "search", title = "", payload = {} } = {}) {
    const response = await request("/api/reports", {
      method: "POST",
      body: JSON.stringify({
        brief_public_id: briefPublicId || null,
        report_type: reportType,
        title,
        payload,
      }),
    });

    return response ? normalizeReport(response.report) : null;
  }

  async function fetchReport(publicId) {
    const payload = await request(`/api/reports/${encodeURIComponent(publicId)}`);
    return payload && payload.report ? normalizeReport(payload.report) : null;
  }

  window.CoachServiceApi = {
    getApiBaseUrl,
    isConfigured,
    mapBriefToApi,
    normalizeBrief,
    normalizeCoachRecord,
    saveBrief,
    fetchBrief,
    searchRecommendations,
    compareCoachOptions,
    saveReport,
    fetchReport,
  };
})();
