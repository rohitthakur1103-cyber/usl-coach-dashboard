import { compareRecords, rankRecords } from "./recommendations.js";
import {
  createBrief,
  createReport,
  getBrief,
  getCoach,
  getReport,
  listCoaches,
  listLeagues,
  listSports,
} from "./db.js";

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      ...(init.headers || {}),
    },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      return json({ status: "ok", service: "coach-decision-edge-api", app: env.APP_NAME });
    }

    if (request.method === "GET" && url.pathname === "/api/sports") {
      return json({ sports: await listSports(env) });
    }

    if (request.method === "GET" && url.pathname === "/api/leagues") {
      return json({ leagues: await listLeagues(env) });
    }

    if (request.method === "GET" && url.pathname === "/api/coaches") {
      const records = await listCoaches(env, {
        query: url.searchParams.get("q") || "",
        league: url.searchParams.get("league") || "",
        currentOnly: url.searchParams.get("current_only") === "true",
        limit: Number(url.searchParams.get("limit") || "50"),
      });
      return json({ records: rankRecords(records) });
    }

    if (request.method === "POST" && url.pathname === "/api/briefs") {
      const body = await readJson(request);
      const brief = await createBrief(env, body);
      return json({ brief }, { status: 201 });
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/briefs/")) {
      const publicId = url.pathname.replace("/api/briefs/", "");
      const brief = await getBrief(env, publicId);
      if (!brief) return json({ error: "Brief not found" }, { status: 404 });
      return json({ brief });
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/coaches/")) {
      const id = url.pathname.replace("/api/coaches/", "");
      const record = await getCoach(env, id);
      if (!record) return json({ error: "Coach stint not found" }, { status: 404 });
      return json(record);
    }

    if (request.method === "POST" && url.pathname === "/api/recommendations/search") {
      const body = await readJson(request);
      const records = await listCoaches(env, {
        query: body.query || "",
        league: body.league || "",
        currentOnly: Boolean(body.current_only),
        limit: Number(body.limit || 25),
      });
      return json({
        records: rankRecords(records, body.brief || {}, body.prompt || "").slice(0, Number(body.limit || 25)),
      });
    }

    if (request.method === "POST" && url.pathname === "/api/recommendations/compare") {
      const body = await readJson(request);
      const coachA = await getCoach(env, body.coach_a_id);
      const coachB = await getCoach(env, body.coach_b_id);
      if (!coachA || !coachB) return json({ error: "Both coach IDs are required" }, { status: 400 });
      return json(compareRecords(coachA, coachB, body.brief || {}));
    }

    if (request.method === "POST" && url.pathname === "/api/reports") {
      const body = await readJson(request);
      const report = await createReport(env, body);
      return json({ report }, { status: 201 });
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/reports/")) {
      const publicId = url.pathname.replace("/api/reports/", "");
      const report = await getReport(env, publicId);
      if (!report) return json({ error: "Report not found" }, { status: 404 });
      return json({ report });
    }

    return json({ error: "Not found" }, { status: 404 });
  },
};
