-- CodeSight Visual Programming Studio Database Schema
-- Compatible with PostgreSQL 16+ and SQLite 3+

CREATE TABLE IF NOT EXISTS learning_sessions (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    mode VARCHAR(40) NOT NULL,
    language VARCHAR(32) DEFAULT 'python',
    content TEXT NOT NULL,
    metadata_json TEXT DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookmarks (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    category VARCHAR(64) NOT NULL,
    target_id VARCHAR(128) NOT NULL,
    snippet TEXT DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notes (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    concept_tag VARCHAR(64) DEFAULT 'general',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_progress (
    id INTEGER PRIMARY KEY,
    xp INTEGER DEFAULT 0,
    streak_days INTEGER DEFAULT 1,
    completed_concepts_json TEXT DEFAULT '[]',
    achievements_json TEXT DEFAULT '[]',
    quizzes_passed INTEGER DEFAULT 0,
    traces_run INTEGER DEFAULT 0,
    questions_analyzed INTEGER DEFAULT 0,
    daily_goal_target INTEGER DEFAULT 3,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
