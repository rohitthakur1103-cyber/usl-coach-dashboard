from __future__ import annotations

import json
import sqlite3
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "service" / "data" / "decision_service.db"


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def parse_stint(row: sqlite3.Row) -> dict:
    record = dict(row)
    record["is_current"] = bool(record["is_current"])
    record["is_interim"] = bool(record["is_interim"])
    record["covered_years"] = json.loads(record["covered_years_json"] or "[]")
    record["experience"] = json.loads(record["experience_json"] or "{}")
    record["executive"] = json.loads(record["executive_json"] or "{}")
    record["signals"] = json.loads(record["signals_json"] or "{}")
    return record


def list_sports() -> list[dict]:
    with connect() as conn:
        rows = conn.execute("SELECT id, slug, name FROM sports ORDER BY name").fetchall()
    return [dict(row) for row in rows]


def list_leagues() -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT leagues.id, leagues.slug, leagues.name, sports.slug AS sport_slug
            FROM leagues
            JOIN sports ON sports.id = leagues.sport_id
            ORDER BY leagues.name
            """
        ).fetchall()
    return [dict(row) for row in rows]


def list_stints(query: str = "", league: str = "", current_only: bool = False, limit: int = 50) -> list[dict]:
    clauses = []
    params: list[object] = []
    if query:
        clauses.append("(coach_stints.search_text LIKE ? OR coaches.name LIKE ? OR teams.name LIKE ?)")
        wildcard = f"%{query.lower()}%"
        params.extend([wildcard, wildcard, wildcard])
    if league:
        clauses.append("leagues.slug = ?")
        params.append(league)
    if current_only:
        clauses.append("coach_stints.is_current = 1")

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    sql = f"""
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
        {where}
        ORDER BY coach_stints.win_pct IS NULL, coach_stints.win_pct DESC, coach_stints.total_matches DESC
        LIMIT ?
    """
    params.append(limit)
    with connect() as conn:
        rows = conn.execute(sql, params).fetchall()
    return [parse_stint(row) for row in rows]


def get_stint(stint_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute(
            """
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
            """,
            (stint_id,),
        ).fetchone()
    return parse_stint(row) if row else None
