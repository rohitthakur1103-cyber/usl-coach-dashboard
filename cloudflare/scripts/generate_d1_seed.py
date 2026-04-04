from __future__ import annotations

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DATASET_PATH = ROOT / "data" / "coach_dataset.json"
OUTPUT_PATH = ROOT / "cloudflare" / "worker" / "migrations" / "0002_seed.sql"


def sql_string(value: str | None) -> str:
    if value is None:
        return "NULL"
    return "'" + value.replace("'", "''") + "'"


def sql_bool(value: bool) -> str:
    return "1" if value else "0"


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


def generate_seed_sql() -> str:
    dataset = load_dataset()
    lines: list[str] = [
        "-- Generated from data/coach_dataset.json",
        "PRAGMA defer_foreign_keys = true;",
        "DELETE FROM recommendation_reports;",
        "DELETE FROM executive_briefs;",
        "DELETE FROM coach_stints;",
        "DELETE FROM coaches;",
        "DELETE FROM teams;",
        "DELETE FROM leagues;",
        "DELETE FROM sports;",
        "INSERT INTO sports (id, slug, name) VALUES (1, 'soccer', 'Soccer');",
    ]

    league_seen: dict[str, int] = {}
    team_seen: dict[tuple[str, str], int] = {}
    coach_seen: dict[str, int] = {}
    next_league_id = 0
    next_team_id = 0
    next_coach_id = 0

    for record in dataset["records"]:
        league_slug = slugify(record["league"])
        if league_slug not in league_seen:
            next_league_id += 1
            league_seen[league_slug] = next_league_id
            lines.append(
                f"INSERT INTO leagues (id, sport_id, slug, name) VALUES ({next_league_id}, 1, {sql_string(league_slug)}, {sql_string(record['league'])});"
            )

        team_key = (league_slug, record["team"])
        if team_key not in team_seen:
            next_team_id += 1
            team_seen[team_key] = next_team_id
            team_slug = f"{league_slug}-{slugify(record['team'])}"
            lines.append(
                f"INSERT INTO teams (id, league_id, slug, name) VALUES ({next_team_id}, {league_seen[league_slug]}, {sql_string(team_slug)}, {sql_string(record['team'])});"
            )

        coach_slug = slugify(record["coachName"])
        if coach_slug not in coach_seen:
            next_coach_id += 1
            coach_seen[coach_slug] = next_coach_id
            lines.append(
                f"INSERT INTO coaches (id, slug, name) VALUES ({next_coach_id}, {sql_string(coach_slug)}, {sql_string(record['coachName'])});"
            )

        lines.append(
            "INSERT INTO coach_stints ("
            "id, sport_id, league_id, team_id, coach_id, age, seasons_covered, covered_years_json, "
            "date_hired, date_departed, is_current, is_interim, record_label, wins, draws, losses, total_matches, "
            "win_pct, trend_hint, experience_summary, notes_on_stint, references_text, experience_json, "
            "executive_json, signals_json, search_text, source_sheet, source_row"
            ") VALUES ("
            f"{sql_string(record['id'])}, 1, {league_seen[league_slug]}, {team_seen[team_key]}, {coach_seen[coach_slug]}, "
            f"{record['age'] if record.get('age') is not None else 'NULL'}, "
            f"{sql_string(record.get('seasonsCovered'))}, "
            f"{sql_string(json.dumps(record.get('coveredYears') or [], ensure_ascii=True, separators=(',', ':')))}, "
            f"{sql_string(record.get('dateHired'))}, "
            f"{sql_string(record.get('dateDeparted'))}, "
            f"{sql_bool(bool(record.get('isCurrent')))}, "
            f"{sql_bool(bool(record.get('isInterim')))}, "
            f"{sql_string(record.get('recordLabel'))}, "
            f"{record['wins'] if record.get('wins') is not None else 'NULL'}, "
            f"{record['draws'] if record.get('draws') is not None else 'NULL'}, "
            f"{record['losses'] if record.get('losses') is not None else 'NULL'}, "
            f"{record['totalMatches'] if record.get('totalMatches') is not None else 'NULL'}, "
            f"{record['winPct'] if record.get('winPct') is not None else 'NULL'}, "
            f"{sql_string(record.get('trendHint'))}, "
            f"{sql_string(record.get('experienceSummary'))}, "
            f"{sql_string(record.get('notesOnStint'))}, "
            f"{sql_string(record.get('references'))}, "
            f"{sql_string(json.dumps(record.get('experience') or {}, ensure_ascii=True, separators=(',', ':')))}, "
            f"{sql_string(json.dumps(record.get('executive') or {}, ensure_ascii=True, separators=(',', ':')))}, "
            f"{sql_string(json.dumps(record.get('signals') or {}, ensure_ascii=True, separators=(',', ':')))}, "
            f"{sql_string(record.get('searchText'))}, "
            f"{sql_string((record.get('source') or {}).get('sheet'))}, "
            f"{(record.get('source') or {}).get('row') if (record.get('source') or {}).get('row') is not None else 'NULL'}"
            ");"
        )

    return "\n".join(lines) + "\n"


def main() -> None:
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(generate_seed_sql(), encoding="utf-8")
    print(f"Wrote D1 seed SQL to {OUTPUT_PATH}")


if __name__ == "__main__":
    main()
