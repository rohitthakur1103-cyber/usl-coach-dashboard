from __future__ import annotations

from typing import Iterable


def average(values: Iterable[float | None]) -> float | None:
    numbers = [value for value in values if isinstance(value, (int, float))]
    if not numbers:
        return None
    return sum(numbers) / len(numbers)


def compute_brief_fit(record: dict, brief: dict) -> float:
    priorities = brief.get("priorities") or []
    if not any([brief.get("decisionType"), brief.get("archetype"), brief.get("timeframe"), brief.get("risk"), priorities]):
        return 0.0

    experience = record.get("experience") or {}
    executive = record.get("executive") or {}
    signals = record.get("signals") or {}

    score = 0.0
    total = 0.0
    checks = {
        "usl_experience": bool(experience.get("uslCoaching")),
        "stability": (executive.get("stabilityIndex") or 0) >= 0.55,
        "playoff_history": bool(signals.get("playoffHistory")),
        "turnaround": bool(signals.get("turnaroundEvidence")),
        "development": bool(signals.get("youthBackground") or signals.get("collegeBackground")),
        "off_field": bool(signals.get("offFieldContext")),
        "low_risk": (executive.get("stabilityIndex") or 0) >= 0.6 and (executive.get("leadershipIndex") or 0) >= 0.45,
    }

    for priority in priorities:
        total += 1
        if checks.get(priority):
            score += 1

    archetype = brief.get("archetype")
    if archetype:
        total += 1
        if archetype == "win_now" and (record.get("win_pct") or 0) >= 0.45:
            score += 0.8
        elif archetype == "stable_operator" and (executive.get("stabilityIndex") or 0) >= 0.65:
            score += 0.8
        elif archetype == "turnaround_builder" and signals.get("turnaroundEvidence"):
            score += 0.8
        elif archetype == "developer" and (signals.get("youthBackground") or signals.get("collegeBackground")):
            score += 0.8

    timeframe = brief.get("timeframe")
    if timeframe:
        total += 1
        if timeframe == "immediate" and (executive.get("performanceIndex") or 0) >= 0.5:
            score += 0.7
        elif timeframe == "1-2 seasons" and (executive.get("stabilityIndex") or 0) >= 0.45:
            score += 0.7
        elif timeframe == "long-term" and ((executive.get("stabilityIndex") or 0) >= 0.6 or signals.get("youthBackground") or signals.get("collegeBackground")):
            score += 0.7

    risk = brief.get("risk")
    if risk:
        total += 1
        if risk == "low" and checks["low_risk"]:
            score += 0.7
        elif risk == "moderate" and ((executive.get("stabilityIndex") or 0) >= 0.45 or (executive.get("leadershipIndex") or 0) >= 0.4):
            score += 0.7
        elif risk == "high" and (signals.get("turnaroundEvidence") or experience.get("internationalClubCoaching") or experience.get("nationalTeamCoaching")):
            score += 0.7

    decision_type = brief.get("decisionType")
    if decision_type:
        total += 1
        if decision_type == "retain_current" and record.get("is_current") and not record.get("is_interim"):
            score += 0.6
        elif decision_type == "replace_and_hire" and not record.get("is_current"):
            score += 0.6
        elif decision_type == "build_shortlist" and (executive.get("experienceBreadthIndex") or 0) >= 0.45:
            score += 0.6

    return round(score / max(total, 1), 4)


def compute_baseline_score(record: dict) -> float:
    executive = record.get("executive") or {}
    experience = record.get("experience") or {}
    experience_strength = (
        (executive.get("leadershipIndex") or 0) * 0.45
        + (executive.get("experienceBreadthIndex") or 0) * 0.35
        + (1 if experience.get("uslCoaching") else 0) * 0.2
    )
    score = (
        (executive.get("performanceIndex") or 0) * 0.4
        + experience_strength * 0.25
        + (executive.get("stabilityIndex") or 0) * 0.2
        + (1 if record.get("signals", {}).get("playoffHistory") else 0) * 0.075
        + (1 if record.get("signals", {}).get("turnaroundEvidence") else 0) * 0.075
    )
    return round(score, 4)


def rank_records(records: list[dict], brief: dict | None = None, prompt: str = "") -> list[dict]:
    prompt = (prompt or "").lower()
    terms = [term for term in prompt.split() if len(term) > 3][:12]
    ranked: list[dict] = []
    for record in records:
        baseline = compute_baseline_score(record)
        brief_fit = compute_brief_fit(record, brief or {})
        search_bonus = 0.0
        haystack = f"{record.get('coach_name','')} {record.get('team_name','')} {record.get('league_name','')} {record.get('search_text','')}".lower()
        for term in terms:
            if term in haystack:
                search_bonus += 0.04
        score = baseline + (brief_fit * 0.2) + search_bonus
        ranked.append({
            **record,
            "baseline_score": round(baseline * 100, 1),
            "brief_fit": round(brief_fit * 100, 1),
            "service_score": round(score * 100, 1),
        })
    ranked.sort(key=lambda record: (record["service_score"], record.get("win_pct") or 0, record.get("total_matches") or 0), reverse=True)
    return ranked


def compare_records(coach_a: dict, coach_b: dict, brief: dict | None = None) -> dict:
    ranked = rank_records([coach_a, coach_b], brief=brief or {})
    winner = ranked[0]
    loser = ranked[1]
    reasons = []

    if winner["brief_fit"] > loser["brief_fit"] + 8:
        reasons.append("stronger fit to the executive brief")
    if (winner.get("win_pct") or 0) > (loser.get("win_pct") or 0) + 0.05:
        reasons.append("better documented results")
    if (winner.get("executive") or {}).get("stabilityIndex", 0) > (loser.get("executive") or {}).get("stabilityIndex", 0) + 0.08:
        reasons.append("a more stable tenure profile")
    if winner.get("signals", {}).get("playoffHistory") and not loser.get("signals", {}).get("playoffHistory"):
        reasons.append("playoff-level evidence in the record")
    if not reasons:
        reasons.append("a slightly stronger overall service score")

    return {
        "winner_id": winner["id"],
        "winner_name": winner["coach_name"],
        "summary": f"{winner['coach_name']} comes out ahead on {', '.join(reasons[:3])}.",
        "coach_a": {
            "id": coach_a["id"],
            "name": coach_a["coach_name"],
            "score": next(item["service_score"] for item in ranked if item["id"] == coach_a["id"]),
        },
        "coach_b": {
            "id": coach_b["id"],
            "name": coach_b["coach_name"],
            "score": next(item["service_score"] for item in ranked if item["id"] == coach_b["id"]),
        },
    }
