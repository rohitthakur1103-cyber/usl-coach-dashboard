PRAGMA defer_foreign_keys = true;

CREATE TABLE IF NOT EXISTS sports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leagues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sport_id INTEGER NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    FOREIGN KEY (sport_id) REFERENCES sports (id)
);

CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    league_id INTEGER NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    FOREIGN KEY (league_id) REFERENCES leagues (id)
);

CREATE TABLE IF NOT EXISTS coaches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coach_stints (
    id TEXT PRIMARY KEY,
    sport_id INTEGER NOT NULL,
    league_id INTEGER NOT NULL,
    team_id INTEGER NOT NULL,
    coach_id INTEGER NOT NULL,
    age INTEGER,
    seasons_covered TEXT,
    covered_years_json TEXT,
    date_hired TEXT,
    date_departed TEXT,
    is_current INTEGER NOT NULL DEFAULT 0,
    is_interim INTEGER NOT NULL DEFAULT 0,
    record_label TEXT,
    wins INTEGER,
    draws INTEGER,
    losses INTEGER,
    total_matches INTEGER,
    win_pct REAL,
    trend_hint TEXT,
    experience_summary TEXT,
    notes_on_stint TEXT,
    references_text TEXT,
    experience_json TEXT NOT NULL,
    executive_json TEXT NOT NULL,
    signals_json TEXT NOT NULL,
    search_text TEXT,
    source_sheet TEXT,
    source_row INTEGER,
    FOREIGN KEY (sport_id) REFERENCES sports (id),
    FOREIGN KEY (league_id) REFERENCES leagues (id),
    FOREIGN KEY (team_id) REFERENCES teams (id),
    FOREIGN KEY (coach_id) REFERENCES coaches (id)
);

CREATE TABLE IF NOT EXISTS executive_briefs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_id TEXT NOT NULL UNIQUE,
    sport_slug TEXT NOT NULL,
    organization_name TEXT,
    decision_type TEXT,
    archetype TEXT,
    timeframe TEXT,
    risk TEXT,
    priorities_json TEXT NOT NULL,
    situation TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recommendation_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    public_id TEXT NOT NULL UNIQUE,
    brief_id INTEGER,
    report_type TEXT NOT NULL,
    title TEXT,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (brief_id) REFERENCES executive_briefs (id)
);

CREATE INDEX IF NOT EXISTS idx_stints_league ON coach_stints (league_id);
CREATE INDEX IF NOT EXISTS idx_stints_team ON coach_stints (team_id);
CREATE INDEX IF NOT EXISTS idx_stints_coach ON coach_stints (coach_id);
CREATE INDEX IF NOT EXISTS idx_stints_current ON coach_stints (is_current);
CREATE INDEX IF NOT EXISTS idx_briefs_public_id ON executive_briefs (public_id);
CREATE INDEX IF NOT EXISTS idx_reports_public_id ON recommendation_reports (public_id);
