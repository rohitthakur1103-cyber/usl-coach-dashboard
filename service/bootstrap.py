from __future__ import annotations

import json
import sqlite3
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DATASET_PATH = ROOT / "data" / "coach_dataset.json"
DB_DIR = ROOT / "service" / "data"
DB_PATH = DB_DIR / "decision_service.db"
SCHEMA_PATH = ROOT / "service" / "schema.sql"


def slugify(value: str) -> str:
    return (
        value.strip()
        .lower()
        .replace("&", "and")
        .replace("/", "-")
        .replace(" ", "-")
    )


def load_dataset() -> dict:
    return json.loads(DATASET_PATH.read_text(encoding="utf-8"))


def reset_schema(conn: sqlite3.Connection) -> None:
    schema = SCHEMA_PATH.read_text(encoding="utf-8")
    conn.executescript(schema)
    conn.execute("DELETE FROM recommendation_reports")
    conn.execute("DELETE FROM executive_briefs")
    conn.execute("DELETE FROM coach_stints")
    conn.execute("DELETE FROM coaches")
    conn.execute("DELETE FROM teams")
    conn.execute("DELETE FROM leagues")
    conn.execute("DELETE FROM sports")
    conn.commit()


def insert_lookup(conn: sqlite3.Connection, table: str, slug: str, name: str, extra: dict | None = None) -> int:
    extra = extra or {}
    columns = ["slug", "name", *extra.keys()]
    values = [slug, name, *extra.values()]
    placeholders = ",".join("?" for _ in values)
    conn.execute(
        f"INSERT OR IGNORE INTO {table} ({','.join(columns)}) VALUES ({placeholders})",
        values,
    )
    row = conn.execute(f"SELECT id FROM {table} WHERE slug = ?", (slug,)).fetchone()
    return int(row[0])


def bootstrap() -> None:
    DB_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    reset_schema(conn)

    dataset = load_dataset()
    sport_id = insert_lookup(conn, "sports", "soccer", "Soccer")

    league_ids: dict[str, int] = {}
    team_ids: dict[tuple[str, str], int] = {}
    coach_ids: dict[str, int] = {}

    for record in dataset["records"]:
        league_slug = slugify(record["league"])
        if league_slug not in league_ids:
            league_ids[league_slug] = insert_lookup(
                conn,
                "leagues",
                league_slug,
                record["league"],
                {"sport_id": sport_id},
            )

        team_key = (league_slug, record["team"])
        if team_key not in team_ids:
            team_ids[team_key] = insert_lookup(
                conn,
                "teams",
                f"{league_slug}-{slugify(record['team'])}",
                record["team"],
                {"league_id": league_ids[league_slug]},
            )

        coach_slug = slugify(record["coachName"])
        if coach_slug not in coach_ids:
            coach_ids[coach_slug] = insert_lookup(conn, "coaches", coach_slug, record["coachName"])

        conn.execute(
            """
            INSERT OR REPLACE INTO coach_stints (
                id, sport_id, league_id, team_id, coach_id, age, seasons_covered, covered_years_json,
                date_hired, date_departed, is_current, is_interim, record_label, wins, draws, losses,
                total_matches, win_pct, trend_hint, experience_summary, notes_on_stint, references_text,
                experience_json, executive_json, signals_json, search_text, source_sheet, source_row
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record["id"],
                sport_id,
                league_ids[league_slug],
                team_ids[team_key],
                coach_ids[coach_slug],
                record.get("age"),
                record.get("seasonsCovered"),
                json.dumps(record.get("coveredYears") or []),
                record.get("dateHired"),
                record.get("dateDeparted"),
                1 if record.get("isCurrent") else 0,
                1 if record.get("isInterim") else 0,
                record.get("recordLabel"),
                record.get("wins"),
                record.get("draws"),
                record.get("losses"),
                record.get("totalMatches"),
                record.get("winPct"),
                record.get("trendHint"),
                record.get("experienceSummary"),
                record.get("notesOnStint"),
                record.get("references"),
                json.dumps(record.get("experience") or {}),
                json.dumps(record.get("executive") or {}),
                json.dumps(record.get("signals") or {}),
                record.get("searchText"),
                (record.get("source") or {}).get("sheet"),
                (record.get("source") or {}).get("row"),
            ),
        )

    conn.commit()
    conn.close()
    print(f"Bootstrapped service database at {DB_PATH}")


if __name__ == "__main__":
    bootstrap()
