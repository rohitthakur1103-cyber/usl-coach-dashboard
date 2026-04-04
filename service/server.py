from __future__ import annotations

import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from bootstrap import DB_PATH, bootstrap
from recommendations import compare_records, rank_records
from repository import get_stint, list_leagues, list_sports, list_stints


HOST = "127.0.0.1"
PORT = 8020


def ensure_database() -> None:
    if not DB_PATH.exists():
        bootstrap()


class ServiceHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        ensure_database()
        parsed = urlparse(self.path)
        path = parsed.path
        params = parse_qs(parsed.query)

        if path == "/api/health":
            self.respond({"status": "ok", "service": "decision-service"})
            return

        if path == "/api/sports":
            self.respond({"sports": list_sports()})
            return

        if path == "/api/leagues":
            self.respond({"leagues": list_leagues()})
            return

        if path == "/api/coaches":
            query = (params.get("q") or [""])[0]
            league = (params.get("league") or [""])[0]
            current_only = (params.get("current_only") or ["false"])[0].lower() == "true"
            limit = int((params.get("limit") or ["50"])[0])
            records = list_stints(query=query, league=league, current_only=current_only, limit=limit)
            ranked = rank_records(records)
            self.respond({"records": ranked})
            return

        if path.startswith("/api/coaches/"):
            stint_id = path.split("/api/coaches/", 1)[1]
            record = get_stint(stint_id)
            if not record:
                self.respond({"error": "Coach stint not found"}, status=HTTPStatus.NOT_FOUND)
                return
            self.respond(record)
            return

        self.respond({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)

    def do_POST(self) -> None:
        ensure_database()
        parsed = urlparse(self.path)
        payload = self.read_json()

        if parsed.path == "/api/recommendations/search":
            brief = payload.get("brief") or {}
            prompt = payload.get("prompt") or ""
            query = payload.get("query") or ""
            league = payload.get("league") or ""
            current_only = bool(payload.get("current_only"))
            limit = int(payload.get("limit") or 25)
            records = list_stints(query=query, league=league, current_only=current_only, limit=limit)
            ranked = rank_records(records, brief=brief, prompt=prompt)
            self.respond({"records": ranked[:limit]})
            return

        if parsed.path == "/api/recommendations/compare":
            coach_a = get_stint(payload.get("coach_a_id", ""))
            coach_b = get_stint(payload.get("coach_b_id", ""))
            if not coach_a or not coach_b:
                self.respond({"error": "Both coach IDs are required"}, status=HTTPStatus.BAD_REQUEST)
                return
            result = compare_records(coach_a, coach_b, brief=payload.get("brief") or {})
            self.respond(result)
            return

        self.respond({"error": "Not found"}, status=HTTPStatus.NOT_FOUND)

    def read_json(self) -> dict:
        content_length = int(self.headers.get("Content-Length", "0"))
        if content_length <= 0:
            return {}
        raw = self.rfile.read(content_length)
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8"))

    def respond(self, payload: dict, status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=True).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args) -> None:
        return


if __name__ == "__main__":
    ensure_database()
    server = ThreadingHTTPServer((HOST, PORT), ServiceHandler)
    print(f"Decision service running at http://{HOST}:{PORT}")
    server.serve_forever()
