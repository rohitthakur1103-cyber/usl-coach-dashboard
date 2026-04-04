#!/usr/bin/env python3

import argparse
import json
import math
import re
from datetime import date, datetime
from pathlib import Path
from typing import Any

import openpyxl


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = Path("/Users/rohitthakur/Downloads/USL 2022-Present Coaches + Insights.xlsx")
DEFAULT_OUTPUT = ROOT / "data" / "coach_insights.js"
DEFAULT_DETAILS_OUTPUT = ROOT / "data" / "coach_details.json"
DEFAULT_CANONICAL_OUTPUT = ROOT / "data" / "coach_dataset.json"

SHEET_SPECS = {
    "SUPER LEAGUE": {
        "header_row": 120,
        "team_col": 0,
        "coach_col": 2,
        "fields": {
            "age": 4,
            "seasons_covered": 5,
            "date_hired": 6,
            "date_departed": 7,
            "record_label": 8,
            "wins": 9,
            "draws": 10,
            "losses": 11,
            "total_matches": 12,
            "win_pct": 13,
            "usl_coaching": 14,
            "usl_coaching_role": 15,
            "usl_playing": 16,
            "american_pro_coaching": 17,
            "american_pro_coaching_role": 18,
            "american_college_coaching": 19,
            "american_college_coaching_role": 20,
            "american_pro_playing": 21,
            "american_college_playing": 22,
            "national_team_coaching": 23,
            "national_team_coaching_role": 24,
            "national_team_coaching_level": 25,
            "national_team_playing": 26,
            "international_club_coaching": 27,
            "international_club_coaching_role": 28,
            "international_club_playing": 29,
            "experience_summary": 30,
            "notes_on_stint": 31,
            "references": 32,
        },
    },
    "CHAMPIONSHIP": {
        "header_row": 1,
        "team_col": 2,
        "coach_col": 3,
        "fields": {
            "seasons_covered": 6,
            "date_hired": 7,
            "date_departed": 8,
            "record_label": 9,
            "wins": 10,
            "draws": 11,
            "losses": 12,
            "total_matches": 13,
            "win_pct": 14,
            "usl_coaching": 15,
            "usl_coaching_role": 16,
            "usl_playing": 17,
            "american_pro_coaching": 18,
            "american_pro_coaching_role": 19,
            "american_college_coaching": 20,
            "american_college_coaching_role": 21,
            "american_pro_playing": 22,
            "american_college_playing": 23,
            "national_team_coaching": 24,
            "national_team_coaching_role": 25,
            "national_team_playing": 26,
            "international_club_coaching": 27,
            "international_club_coaching_role": 28,
            "international_club_playing": 29,
            "experience_summary": 30,
            "references": 31,
        },
    },
    "LEAGUE ONE": {
        "header_row": 1,
        "team_col": 0,
        "coach_col": 1,
        "fields": {
            "seasons_covered": 3,
            "date_hired": 4,
            "date_departed": 5,
            "record_label": 6,
            "wins": 7,
            "draws": 8,
            "losses": 9,
            "total_matches": 10,
            "win_pct": 11,
            "usl_coaching": 12,
            "usl_playing": 13,
            "american_coaching": 14,
            "american_playing": 15,
            "experience_summary": 16,
            "notes_on_stint": 17,
            "references": 18,
            "covered_2022": 19,
            "covered_2023": 20,
            "covered_2024": 21,
            "covered_2025": 22,
        },
    },
}

TEAM_ALIASES = {
    "FTLUTDFC": "Fort Lauderdale United FC",
    "Lousiville City FC": "Louisville City FC",
}

CURRENT_TOKENS = {
    "-",
    "- ",
    "current",
    "present",
    "n/a",
    "na",
    "tbd",
    "ongoing",
}

FOOTER_PREFIXES = (
    "final insights",
    "interim under",
    "usl coaching experience win",
    "non usl",
    "any american pro coaching experience",
    "no american pro coaching experience",
    "visual analysis",
    "discontinued teams",
    "coaches naturally grouped into",
    "5. coach archetypes revealed via clustering",
)

MONTH_FIXES = {
    "janurary": "january",
    "feburary": "february",
    "agust": "august",
    "sept": "sep",
}

TEXT_SIGNAL_PATTERNS = {
    "playoff": r"\b(playoff|playoffs|final|championship|title|shield|cup|semifinal|runner-up|promotion)\b",
    "turnaround": r"\b(turnaround|best season|record-setting|first playoff|first ever|led .* to .* title|club records?)\b",
    "off_field": r"\b(general manager|sporting director|technical director|director of player personnel|visa|fired|relieved|part ways|ownership|sporting)\b",
    "youth": r"\b(academy|u17|u18|u19|u20|u21|u23|youth)\b",
    "college": r"\b(college|ncaa|university)\b",
}


def clean_text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return None
        return str(value).strip()
    text = str(value).replace("\xa0", " ").strip()
    if not text:
        return None
    return re.sub(r"\s+", " ", text).strip()


def normalize_team_name(value: str | None) -> str | None:
    if value is None:
        return None
    normalized = TEAM_ALIASES.get(value.strip(), value.strip())
    return normalized


def is_footer_value(value: str | None) -> bool:
    if value is None:
        return False
    lowered = value.lower().strip()
    if lowered == "team":
        return True
    return any(lowered.startswith(prefix) for prefix in FOOTER_PREFIXES)


def is_non_record_label(value: str | None) -> bool:
    if value is None:
        return False
    lowered = value.lower().strip()
    if lowered in {"coach name", "name"}:
        return True
    return (
        is_footer_value(lowered)
        or "filtered for" in lowered
        or "elite performers" in lowered
        or "stable midfielders" in lowered
        or "underperformers" in lowered
    )


def parse_number(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return float(value)
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return None
        return float(value)
    text = clean_text(value)
    if text is None:
        return None
    text = text.replace(",", "")
    match = re.fullmatch(r"-?\d+(?:\.\d+)?", text)
    if match:
        return float(text)
    return None


def parse_integer(value: Any) -> int | None:
    parsed = parse_number(value)
    if parsed is None:
        return None
    return int(round(parsed))


def parse_percentage(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        if isinstance(value, float) and math.isnan(value):
            return None
        return float(value) if float(value) <= 1 else float(value) / 100
    text = clean_text(value)
    if text is None:
        return None
    text = text.replace("%", "")
    try:
        parsed = float(text)
    except ValueError:
        return None
    return parsed if parsed <= 1 else parsed / 100


def normalize_bool(value: Any) -> bool | None:
    text = clean_text(value)
    if text is None:
        return None
    lowered = text.lower()
    if lowered in {"yes", "y", "true"}:
        return True
    if lowered in {"no", "n", "false", "neither", "n/a", "na", "none", "ni", "mo"}:
        return False
    if lowered in {
        "head",
        "assistant",
        "both",
        "head/assistant",
        "academy",
        "youth - assistant",
        "youth assistant",
    }:
        return True
    return None


def normalize_role(value: Any) -> str | None:
    text = clean_text(value)
    if text is None:
        return None
    lowered = re.sub(r"[^a-z]+", " ", text.lower()).strip()
    mapping = {
        "head": "head",
        "assistant": "assistant",
        "head assistant": "both",
        "both": "both",
        "academy": "academy",
        "youth assistant": "assistant",
        "neither": "none",
        "no": "none",
        "n a": None,
        "na": None,
    }
    return mapping.get(lowered, None)


def role_score(role: str | None) -> float:
    if role == "head":
        return 1.0
    if role == "both":
        return 0.85
    if role == "assistant":
        return 0.55
    if role == "academy":
        return 0.4
    return 0.0


def parse_date_value(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    text = clean_text(value)
    if text is None:
        return None
    lowered = text.lower()
    if lowered in CURRENT_TOKENS:
        return None
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
        return text

    lowered = lowered.replace(",", "")
    for wrong, right in MONTH_FIXES.items():
        lowered = lowered.replace(wrong, right)
    lowered = re.sub(r"(\d+)(st|nd|rd|th)\b", r"\1", lowered)
    lowered = lowered.replace("  ", " ").strip()
    formats = [
        "%B %d %Y",
        "%b %d %Y",
        "%b %d %Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(lowered.title(), fmt).date().isoformat()
        except ValueError:
            continue
    return None


def parse_season_years(value: Any) -> list[int]:
    text = clean_text(value)
    if text is None:
        return []
    lowered = text.lower()
    years = []
    for match in re.findall(r"\b(20\d{2})\b", lowered):
        years.append(int(match))
    for match in re.findall(r"\b(\d{2})-present\b", lowered):
        years.append(2000 + int(match))
    return sorted(set(years))


def iso_to_datetime(value: str | None) -> datetime | None:
    if value is None:
        return None
    return datetime.fromisoformat(value)


def compute_tenure_months(hired: str | None, departed: str | None, as_of: datetime) -> float | None:
    start = iso_to_datetime(hired)
    end = iso_to_datetime(departed) if departed else as_of
    if start is None or end is None or end < start:
        return None
    days = (end - start).days
    return round(days / 30.4375, 1)


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug or "coach"


def experience_tags(record: dict[str, Any]) -> list[str]:
    tags = []
    if record["isInterim"]:
        tags.append("Interim")
    if record["experience"]["uslCoaching"]:
        tags.append("USL background")
    if record["experience"]["americanCoaching"]:
        tags.append("US coaching")
    if record["experience"]["nationalTeamCoaching"] or record["experience"]["internationalClubCoaching"]:
        tags.append("Global exposure")
    if record["experience"]["americanPlaying"] or record["experience"]["internationalClubPlaying"]:
        tags.append("Player pathway")
    if record["executive"]["leadershipIndex"] >= 0.6:
        tags.append("Leadership depth")
    if record["signals"]["playoffHistory"]:
        tags.append("Playoff history")
    if record["signals"]["offFieldContext"]:
        tags.append("Executive context")
    return tags[:4]


def extract_text_signals(*parts: str | None) -> dict[str, Any]:
    combined = " ".join(part for part in parts if part).strip()
    lowered = combined.lower()
    signal_map = {
        "playoffHistory": bool(re.search(TEXT_SIGNAL_PATTERNS["playoff"], lowered)),
        "turnaroundEvidence": bool(re.search(TEXT_SIGNAL_PATTERNS["turnaround"], lowered)),
        "offFieldContext": bool(re.search(TEXT_SIGNAL_PATTERNS["off_field"], lowered)),
        "youthBackground": bool(re.search(TEXT_SIGNAL_PATTERNS["youth"], lowered)),
        "collegeBackground": bool(re.search(TEXT_SIGNAL_PATTERNS["college"], lowered)),
    }
    return {
        "combinedText": combined,
        **signal_map,
    }


def derive_trend_hint(*parts: str | None) -> str:
    lowered = " ".join(part for part in parts if part).lower()
    if re.search(r"winless|fired|relieved|part ways|underperform|poor|let go", lowered):
        return "negative"
    if re.search(r"best season|first playoff|title|shield|coach of the year|record-setting|turnaround", lowered):
        return "positive"
    return "mixed"


def build_record(
    league: str,
    team: str,
    coach_name: str,
    row_number: int,
    values: list[Any],
    spec: dict[str, Any],
    as_of: datetime,
) -> dict[str, Any]:
    fields = spec["fields"]

    def value_for(field: str) -> Any:
        index = fields.get(field)
        if index is None:
            return None
        zero_based = index - 1
        if zero_based < 0 or zero_based >= len(values):
            return None
        return values[zero_based]

    seasons = clean_text(value_for("seasons_covered"))
    hired_at = parse_date_value(value_for("date_hired"))
    departed_at = parse_date_value(value_for("date_departed"))
    departed_raw = clean_text(value_for("date_departed"))
    is_current = False
    if departed_raw is not None and departed_raw.lower().strip() in CURRENT_TOKENS:
        is_current = True
    if seasons and "present" in seasons.lower():
        is_current = True
    if league == "SUPER LEAGUE" and clean_text(value_for("date_hired")) and "present" in clean_text(value_for("date_hired")).lower():
        is_current = True

    wins = parse_integer(value_for("wins"))
    draws = parse_integer(value_for("draws"))
    losses = parse_integer(value_for("losses"))
    total_matches = parse_integer(value_for("total_matches"))
    win_pct = parse_percentage(value_for("win_pct"))

    usl_coaching = normalize_bool(value_for("usl_coaching"))
    usl_playing = normalize_bool(value_for("usl_playing"))
    american_pro_coaching = normalize_bool(value_for("american_pro_coaching"))
    american_college_coaching = normalize_bool(value_for("american_college_coaching"))
    american_coaching = normalize_bool(value_for("american_coaching"))
    american_pro_playing = normalize_bool(value_for("american_pro_playing"))
    american_college_playing = normalize_bool(value_for("american_college_playing"))
    american_playing = normalize_bool(value_for("american_playing"))
    national_team_coaching = normalize_bool(value_for("national_team_coaching"))
    national_team_playing = normalize_bool(value_for("national_team_playing"))
    international_club_coaching = normalize_bool(value_for("international_club_coaching"))
    international_club_playing = normalize_bool(value_for("international_club_playing"))

    american_coaching = american_coaching if american_coaching is not None else any(
        value is True for value in [american_pro_coaching, american_college_coaching]
    )
    american_playing = american_playing if american_playing is not None else any(
        value is True for value in [american_pro_playing, american_college_playing]
    )

    role_values = [
        normalize_role(value_for("usl_coaching_role")),
        normalize_role(value_for("american_pro_coaching_role")),
        normalize_role(value_for("american_college_coaching_role")),
        normalize_role(value_for("national_team_coaching_role")),
        normalize_role(value_for("international_club_coaching_role")),
    ]
    leadership_points = sum(role_score(role) for role in role_values)
    known_roles = sum(1 for role in role_values if role is not None)
    leadership_index = round(leadership_points / max(known_roles, 1), 3) if known_roles else 0.0

    broad_experience_flags = [
        usl_coaching,
        usl_playing,
        american_coaching,
        american_playing,
        national_team_coaching,
        national_team_playing,
        international_club_coaching,
        international_club_playing,
    ]
    experience_count = sum(flag is True for flag in broad_experience_flags)
    experience_index = round(experience_count / len(broad_experience_flags), 3)

    sample_strength = round(min((total_matches or 0) / 40, 1.0), 3)
    tenure_months = compute_tenure_months(hired_at, departed_at if not is_current else None, as_of)
    stability_index = sample_strength
    if tenure_months is not None:
        stability_index = round(min(tenure_months / 24, 1.0), 3)

    performance_index = round(min(max(win_pct or 0.0, 0.0), 1.0), 3)
    experience_summary = clean_text(value_for("experience_summary"))
    notes_on_stint = clean_text(value_for("notes_on_stint"))
    references = clean_text(value_for("references"))
    text_signals = extract_text_signals(experience_summary, notes_on_stint, references, seasons, coach_name, team)

    record = {
        "id": slugify(f"{league}-{team}-{coach_name}-{row_number}"),
        "league": league,
        "team": team,
        "coachName": coach_name.strip(),
        "age": parse_integer(value_for("age")),
        "seasonsCovered": seasons,
        "coveredYears": parse_season_years(seasons),
        "dateHired": hired_at,
        "dateDeparted": departed_at,
        "isCurrent": is_current,
        "isInterim": "interim" in coach_name.lower(),
        "recordLabel": clean_text(value_for("record_label")),
        "wins": wins,
        "draws": draws,
        "losses": losses,
        "totalMatches": total_matches,
        "winPct": round(win_pct, 3) if win_pct is not None else None,
        "trendHint": derive_trend_hint(experience_summary, notes_on_stint, references),
        "experienceSummary": experience_summary,
        "notesOnStint": notes_on_stint,
        "references": references,
        "source": {
            "sheet": league,
            "row": row_number,
        },
        "experience": {
            "uslCoaching": usl_coaching is True,
            "uslCoachingRole": normalize_role(value_for("usl_coaching_role")),
            "uslPlaying": usl_playing is True,
            "americanCoaching": american_coaching is True,
            "americanProCoaching": american_pro_coaching is True if american_pro_coaching is not None else None,
            "americanProCoachingRole": normalize_role(value_for("american_pro_coaching_role")),
            "americanCollegeCoaching": american_college_coaching is True if american_college_coaching is not None else None,
            "americanCollegeCoachingRole": normalize_role(value_for("american_college_coaching_role")),
            "americanPlaying": american_playing is True,
            "americanProPlaying": american_pro_playing is True if american_pro_playing is not None else None,
            "americanCollegePlaying": american_college_playing is True if american_college_playing is not None else None,
            "nationalTeamCoaching": national_team_coaching is True if national_team_coaching is not None else False,
            "nationalTeamCoachingRole": normalize_role(value_for("national_team_coaching_role")),
            "nationalTeamCoachingLevel": clean_text(value_for("national_team_coaching_level")),
            "nationalTeamPlaying": national_team_playing is True if national_team_playing is not None else False,
            "internationalClubCoaching": international_club_coaching is True if international_club_coaching is not None else False,
            "internationalClubCoachingRole": normalize_role(value_for("international_club_coaching_role")),
            "internationalClubPlaying": international_club_playing is True if international_club_playing is not None else False,
        },
        "executive": {
            "performanceIndex": performance_index,
            "sampleStrength": sample_strength,
            "stabilityIndex": stability_index,
            "leadershipIndex": leadership_index,
            "experienceBreadthCount": experience_count,
            "experienceBreadthIndex": experience_index,
            "tenureMonths": tenure_months,
        },
        "signals": {
            "playoffHistory": text_signals["playoffHistory"],
            "turnaroundEvidence": text_signals["turnaroundEvidence"],
            "offFieldContext": text_signals["offFieldContext"],
            "youthBackground": text_signals["youthBackground"],
            "collegeBackground": text_signals["collegeBackground"],
        },
        "searchText": text_signals["combinedText"],
    }
    record["executive"]["baselineComposite"] = round(
        (
            record["executive"]["performanceIndex"] * 0.45
            + record["executive"]["sampleStrength"] * 0.2
            + record["executive"]["leadershipIndex"] * 0.2
            + record["executive"]["experienceBreadthIndex"] * 0.15
        )
        * 100,
        1,
    )
    record["executive"]["tags"] = experience_tags(record)
    return record


def summarize(records: list[dict[str, Any]]) -> dict[str, Any]:
    leagues = sorted({record["league"] for record in records})
    teams = sorted({record["team"] for record in records})
    current = [record for record in records if record["isCurrent"]]
    former = [record for record in records if not record["isCurrent"]]
    avg_win = [
        record["winPct"] for record in records if record["winPct"] is not None and (record["totalMatches"] or 0) >= 5
    ]
    return {
        "recordCount": len(records),
        "leagueCount": len(leagues),
        "teamCount": len(teams),
        "currentCoachCount": len(current),
        "formerCoachCount": len(former),
        "averageWinPct": round(sum(avg_win) / len(avg_win), 3) if avg_win else None,
        "leagues": leagues,
        "teams": teams,
    }


def build_dataset(source_path: Path) -> dict[str, Any]:
    workbook = openpyxl.load_workbook(source_path, data_only=True)
    as_of = datetime.fromtimestamp(source_path.stat().st_mtime)
    records: list[dict[str, Any]] = []

    for league, spec in SHEET_SPECS.items():
        sheet = workbook[league]
        current_team = None
        for row_number, row in enumerate(
            sheet.iter_rows(min_row=spec["header_row"] + 1, values_only=True),
            start=spec["header_row"] + 1,
        ):
            values = list(row)
            team_index = spec["team_col"]
            coach_index = spec["coach_col"]

            team_value = clean_text(values[team_index] if team_index < len(values) else None)
            if team_value and team_value.lower() == "teams":
                continue
            if team_value and team_value.lower().startswith("final insights"):
                break
            if team_value and not is_footer_value(team_value):
                current_team = normalize_team_name(team_value)

            coach_name = clean_text(values[coach_index] if coach_index < len(values) else None)
            if not coach_name or is_non_record_label(coach_name):
                continue
            if current_team is None:
                continue

            records.append(build_record(league, current_team, coach_name, row_number, values, spec, as_of))

    return {
        "meta": {
            "title": "USL Coach Executive Dashboard",
            "sourceFile": source_path.name,
            "sourcePath": str(source_path),
            "sourceModifiedAt": datetime.fromtimestamp(source_path.stat().st_mtime).isoformat(),
            "generatedAt": datetime.now().isoformat(),
            "focus": "Executive hiring and retention decisions",
        },
        "summary": summarize(records),
        "records": records,
    }


def split_dataset(dataset: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    detail_map: dict[str, Any] = {}
    lightweight_records: list[dict[str, Any]] = []

    for record in dataset["records"]:
        detail_map[record["id"]] = {
            "experienceSummary": record.get("experienceSummary"),
            "notesOnStint": record.get("notesOnStint"),
            "references": record.get("references"),
        }

        lightweight = dict(record)
        lightweight.pop("experienceSummary", None)
        lightweight.pop("notesOnStint", None)
        lightweight.pop("references", None)
        lightweight_records.append(lightweight)

    return (
        {
            "meta": dataset["meta"],
            "summary": dataset["summary"],
            "records": lightweight_records,
        },
        detail_map,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Build a browser-ready JS dataset from the USL coach workbook.")
    parser.add_argument("--input", type=Path, default=DEFAULT_SOURCE, help="Path to the source workbook.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Path to the JS output file.")
    parser.add_argument(
        "--details-output",
        type=Path,
        default=DEFAULT_DETAILS_OUTPUT,
        help="Path to the JSON output file for long-form coach details.",
    )
    parser.add_argument(
        "--canonical-output",
        type=Path,
        default=DEFAULT_CANONICAL_OUTPUT,
        help="Path to the JSON output file for the full backend-ready dataset.",
    )
    args = parser.parse_args()

    canonical_dataset = build_dataset(args.input)
    frontend_dataset, detail_map = split_dataset(canonical_dataset)
    payload = "window.COACH_DASHBOARD_DATA=" + json.dumps(frontend_dataset, ensure_ascii=True, separators=(",", ":")) + ";\n"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(payload, encoding="utf-8")
    args.details_output.parent.mkdir(parents=True, exist_ok=True)
    args.details_output.write_text(json.dumps(detail_map, ensure_ascii=True, separators=(",", ":")), encoding="utf-8")
    args.canonical_output.parent.mkdir(parents=True, exist_ok=True)
    args.canonical_output.write_text(
        json.dumps(canonical_dataset, ensure_ascii=True, separators=(",", ":")),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
