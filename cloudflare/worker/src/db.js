function parseRow(row) {
  return {
    ...row,
    is_current: Boolean(row.is_current),
    is_interim: Boolean(row.is_interim),
    covered_years: JSON.parse(row.covered_years_json || "[]"),
    experience: JSON.parse(row.experience_json || "{}"),
    executive: JSON.parse(row.executive_json || "{}"),
    signals: JSON.parse(row.signals_json || "{}"),
  };
}

function isoNow() {
  return new Date().toISOString();
}

function publicId(prefix) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export async function listCoaches(env, { query = "", league = "", currentOnly = false, limit = 50 } = {}) {
  const clauses = [];
  const params = [];

  if (query) {
    clauses.push("(coach_stints.search_text LIKE ? OR coaches.name LIKE ? OR teams.name LIKE ?)");
    const wildcard = `%${query.toLowerCase()}%`;
    params.push(wildcard, wildcard, wildcard);
  }

  if (league) {
    clauses.push("leagues.slug = ?");
    params.push(league);
  }

  if (currentOnly) {
    clauses.push("coach_stints.is_current = 1");
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const sql = `
    SELECT
      coach_stints.*,
      coaches.name AS coach_name,
      teams.name AS team_name,
      leagues.name AS league_name,
      leagues.slug AS league_slug
    FROM coach_stints
    JOIN coaches ON coaches.id = coach_stints.coach_id
    JOIN teams ON teams.id = coach_stints.team_id
    JOIN leagues ON leagues.id = coach_stints.league_id
    ${where}
    ORDER BY coach_stints.win_pct IS NULL, coach_stints.win_pct DESC, coach_stints.total_matches DESC
    LIMIT ?
  `;

  const statement = env.COACH_DB.prepare(sql).bind(...params, limit);
  const result = await statement.all();
  return (result.results || []).map(parseRow);
}

export async function getCoach(env, id) {
  const result = await env.COACH_DB.prepare(`
    SELECT
      coach_stints.*,
      coaches.name AS coach_name,
      teams.name AS team_name,
      leagues.name AS league_name,
      leagues.slug AS league_slug
    FROM coach_stints
    JOIN coaches ON coaches.id = coach_stints.coach_id
    JOIN teams ON teams.id = coach_stints.team_id
    JOIN leagues ON leagues.id = coach_stints.league_id
    WHERE coach_stints.id = ?
  `).bind(id).first();

  return result ? parseRow(result) : null;
}

export async function createBrief(env, brief = {}) {
  const payload = {
    publicId: publicId("brief"),
    sportSlug: brief.sport_slug || "soccer",
    organizationName: brief.organization_name || null,
    decisionType: brief.decision_type || null,
    archetype: brief.archetype || null,
    timeframe: brief.timeframe || null,
    risk: brief.risk || null,
    prioritiesJson: JSON.stringify(brief.priorities || []),
    situation: brief.situation || null,
    createdAt: isoNow(),
  };

  const statement = env.COACH_DB.prepare(`
    INSERT INTO executive_briefs (
      public_id, sport_slug, organization_name, decision_type, archetype,
      timeframe, risk, priorities_json, situation, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    payload.publicId,
    payload.sportSlug,
    payload.organizationName,
    payload.decisionType,
    payload.archetype,
    payload.timeframe,
    payload.risk,
    payload.prioritiesJson,
    payload.situation,
    payload.createdAt,
  );

  await statement.run();
  return getBrief(env, payload.publicId);
}

export async function getBrief(env, publicIdValue) {
  const row = await env.COACH_DB.prepare(`
    SELECT *
    FROM executive_briefs
    WHERE public_id = ?
  `).bind(publicIdValue).first();

  if (!row) return null;

  return {
    ...row,
    priorities: JSON.parse(row.priorities_json || "[]"),
  };
}

export async function createReport(env, report = {}) {
  let briefId = report.brief_id || null;

  if (!briefId && report.brief_public_id) {
    const brief = await env.COACH_DB.prepare(`
      SELECT id
      FROM executive_briefs
      WHERE public_id = ?
    `).bind(report.brief_public_id).first();
    briefId = brief?.id || null;
  }

  const payload = {
    publicId: publicId("report"),
    briefId,
    reportType: report.report_type || "search",
    title: report.title || null,
    payloadJson: JSON.stringify(report.payload || {}),
    createdAt: isoNow(),
  };

  const statement = env.COACH_DB.prepare(`
    INSERT INTO recommendation_reports (
      public_id, brief_id, report_type, title, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).bind(
    payload.publicId,
    payload.briefId,
    payload.reportType,
    payload.title,
    payload.payloadJson,
    payload.createdAt,
  );

  await statement.run();
  return getReport(env, payload.publicId);
}

export async function getReport(env, publicIdValue) {
  const row = await env.COACH_DB.prepare(`
    SELECT
      recommendation_reports.*,
      executive_briefs.public_id AS brief_public_id,
      executive_briefs.organization_name,
      executive_briefs.sport_slug,
      executive_briefs.decision_type,
      executive_briefs.archetype,
      executive_briefs.timeframe,
      executive_briefs.risk,
      executive_briefs.priorities_json,
      executive_briefs.situation
    FROM recommendation_reports
    LEFT JOIN executive_briefs ON executive_briefs.id = recommendation_reports.brief_id
    WHERE recommendation_reports.public_id = ?
  `).bind(publicIdValue).first();

  if (!row) return null;

  return {
    public_id: row.public_id,
    report_type: row.report_type,
    title: row.title,
    created_at: row.created_at,
    payload: JSON.parse(row.payload_json || "{}"),
    brief: row.brief_public_id ? {
      public_id: row.brief_public_id,
      organization_name: row.organization_name,
      sport_slug: row.sport_slug,
      decision_type: row.decision_type,
      archetype: row.archetype,
      timeframe: row.timeframe,
      risk: row.risk,
      priorities: JSON.parse(row.priorities_json || "[]"),
      situation: row.situation,
    } : null,
  };
}

export async function listSports(env) {
  const result = await env.COACH_DB.prepare("SELECT id, slug, name FROM sports ORDER BY name").all();
  return result.results || [];
}

export async function listLeagues(env) {
  const result = await env.COACH_DB.prepare(`
    SELECT leagues.id, leagues.slug, leagues.name, sports.slug AS sport_slug
    FROM leagues
    JOIN sports ON sports.id = leagues.sport_id
    ORDER BY leagues.name
  `).all();
  return result.results || [];
}
