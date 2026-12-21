CREATE TABLE profile (id INTEGER PRIMARY KEY, nickname TEXT NOT NULL DEFAULT '', goal TEXT NOT NULL DEFAULT '日常交流', daily_minutes INTEGER NOT NULL DEFAULT 15, accent TEXT NOT NULL DEFAULT 'en-US', self_level TEXT NOT NULL DEFAULT 'A2', tested_level TEXT, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, score INTEGER NOT NULL, total INTEGER NOT NULL, level TEXT NOT NULL, breakdown TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE logs (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, level TEXT NOT NULL, title TEXT NOT NULL, score INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '', is_example INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE mistakes (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, question TEXT NOT NULL, correct_answer TEXT NOT NULL, user_answer TEXT NOT NULL DEFAULT '', explanation TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT 'A2', mastered INTEGER NOT NULL DEFAULT 0, is_example INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE custom_items (id INTEGER PRIMARY KEY AUTOINCREMENT, sentence TEXT NOT NULL, translation TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT 'A2', topic TEXT NOT NULL DEFAULT '自选', is_example INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
