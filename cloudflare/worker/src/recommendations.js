function computeBriefFit(record, brief = {}) {
  const priorities = brief.priorities || [];
  if (!brief.decisionType && !brief.archetype && !brief.timeframe && !brief.risk && !priorities.length) {
    return 0;
  }

  const experience = record.experience || {};
  const executive = record.executive || {};
  const signals = record.signals || {};

  let score = 0;
  let total = 0;

  const checks = {
    usl_experience: !!experience.uslCoaching,
    stability: (executive.stabilityIndex || 0) >= 0.55,
    playoff_history: !!signals.playoffHistory,
    turnaround: !!signals.turnaroundEvidence,
    development: !!(signals.youthBackground || signals.collegeBackground),
    off_field: !!signals.offFieldContext,
    low_risk: (executive.stabilityIndex || 0) >= 0.6 && (executive.leadershipIndex || 0) >= 0.45,
  };

  for (const priority of priorities) {
    total += 1;
    if (checks[priority]) score += 1;
  }

  if (brief.archetype) {
    total += 1;
    if (brief.archetype === "win_now" && (record.win_pct || 0) >= 0.45) score += 0.8;
    if (brief.archetype === "stable_operator" && (executive.stabilityIndex || 0) >= 0.65) score += 0.8;
    if (brief.archetype === "turnaround_builder" && signals.turnaroundEvidence) score += 0.8;
    if (brief.archetype === "developer" && (signals.youthBackground || signals.collegeBackground)) score += 0.8;
  }

  if (brief.timeframe) {
    total += 1;
    if (brief.timeframe === "immediate" && (executive.performanceIndex || 0) >= 0.5) score += 0.7;
    if (brief.timeframe === "1-2 seasons" && (executive.stabilityIndex || 0) >= 0.45) score += 0.7;
    if (brief.timeframe === "long-term" && ((executive.stabilityIndex || 0) >= 0.6 || signals.youthBackground || signals.collegeBackground)) score += 0.7;
  }

  if (brief.risk) {
    total += 1;
    if (brief.risk === "low" && checks.low_risk) score += 0.7;
    if (brief.risk === "moderate" && ((executive.stabilityIndex || 0) >= 0.45 || (executive.leadershipIndex || 0) >= 0.4)) score += 0.7;
    if (brief.risk === "high" && (signals.turnaroundEvidence || experience.internationalClubCoaching || experience.nationalTeamCoaching)) score += 0.7;
  }

  if (brief.decisionType) {
    total += 1;
    if (brief.decisionType === "retain_current" && record.is_current && !record.is_interim) score += 0.6;
    if (brief.decisionType === "replace_and_hire" && !record.is_current) score += 0.6;
    if (brief.decisionType === "build_shortlist" && (executive.experienceBreadthIndex || 0) >= 0.45) score += 0.6;
  }

  return Math.round((score / Math.max(total, 1)) * 1000) / 1000;
}

function computeBaselineScore(record) {
  const executive = record.executive || {};
  const experience = record.experience || {};
  const signals = record.signals || {};

  const experienceStrength =
    ((executive.leadershipIndex || 0) * 0.45) +
    ((executive.experienceBreadthIndex || 0) * 0.35) +
    ((experience.uslCoaching ? 1 : 0) * 0.2);

  return (
    ((executive.performanceIndex || 0) * 0.4) +
    (experienceStrength * 0.25) +
    ((executive.stabilityIndex || 0) * 0.2) +
    ((signals.playoffHistory ? 1 : 0) * 0.075) +
    ((signals.turnaroundEvidence ? 1 : 0) * 0.075)
  );
}

export function rankRecords(records, brief = {}, prompt = "") {
  const terms = (prompt || "").toLowerCase().split(/\s+/).filter((term) => term.length > 3).slice(0, 12);
  return records
    .map((record) => {
      const baseline = computeBaselineScore(record);
      const briefFit = computeBriefFit(record, brief);
      const haystack = `${record.coach_name || ""} ${record.team_name || ""} ${record.league_name || ""} ${record.search_text || ""}`.toLowerCase();
      let searchBonus = 0;
      for (const term of terms) {
        if (haystack.includes(term)) searchBonus += 0.04;
      }
      const serviceScore = baseline + (briefFit * 0.2) + searchBonus;
      return {
        ...record,
        baseline_score: Math.round(baseline * 1000) / 10,
        brief_fit: Math.round(briefFit * 1000) / 10,
        service_score: Math.round(serviceScore * 1000) / 10,
      };
    })
    .sort((a, b) => (b.service_score - a.service_score) || ((b.win_pct || 0) - (a.win_pct || 0)));
}

export function compareRecords(coachA, coachB, brief = {}) {
  const ranked = rankRecords([coachA, coachB], brief);
  const winner = ranked[0];
  const loser = ranked[1];
  const reasons = [];

  if (winner.brief_fit > loser.brief_fit + 8) reasons.push("stronger fit to the executive brief");
  if ((winner.win_pct || 0) > (loser.win_pct || 0) + 0.05) reasons.push("better documented results");
  if ((winner.executive?.stabilityIndex || 0) > (loser.executive?.stabilityIndex || 0) + 0.08) reasons.push("a more stable tenure profile");
  if (winner.signals?.playoffHistory && !loser.signals?.playoffHistory) reasons.push("playoff-level evidence in the record");
  if (!reasons.length) reasons.push("a slightly stronger overall service score");

  return {
    winner_id: winner.id,
    winner_name: winner.coach_name,
    summary: `${winner.coach_name} comes out ahead on ${reasons.slice(0, 3).join(", ")}.`,
    coach_a: {
      id: coachA.id,
      name: coachA.coach_name,
      score: ranked.find((item) => item.id === coachA.id)?.service_score,
    },
    coach_b: {
      id: coachB.id,
      name: coachB.coach_name,
      score: ranked.find((item) => item.id === coachB.id)?.service_score,
    },
  };
}
