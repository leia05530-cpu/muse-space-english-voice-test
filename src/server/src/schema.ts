import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const ts = () => integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const profile = sqliteTable("profile", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  goal: text("goal").notNull().default("日常交流"),
  dailyMinutes: integer("daily_minutes").notNull().default(15),
  accent: text("accent", { enum: ["en-US", "en-GB"] }).notNull().default("en-US"),
  selfLevel: text("self_level").notNull().default("A2"),
  testedLevel: text("tested_level"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const attempts = sqliteTable("attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  level: text("level").notNull(),
  breakdown: text("breakdown").notNull().default("{}"),
  createdAt: ts(),
});

export const logs = sqliteTable("logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind").notNull(),
  level: text("level").notNull(),
  title: text("title").notNull(),
  score: integer("score").notNull(),
  detail: text("detail").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
  createdAt: ts(),
});

export const mistakes = sqliteTable("mistakes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  source: text("source").notNull(),
  question: text("question").notNull(),
  correctAnswer: text("correct_answer").notNull(),
  userAnswer: text("user_answer").notNull().default(""),
  explanation: text("explanation").notNull().default(""),
  level: text("level").notNull().default("A2"),
  mastered: integer("mastered").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
  createdAt: ts(),
});

export const customItems = sqliteTable("custom_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sentence: text("sentence").notNull(),
  translation: text("translation").notNull().default(""),
  level: text("level").notNull().default("A2"),
  topic: text("topic").notNull().default("自选"),
  isExample: integer("is_example").notNull().default(0),
  createdAt: ts(),
});

export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
