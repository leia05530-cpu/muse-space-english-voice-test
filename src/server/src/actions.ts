import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const level = z.enum(["A1", "A2", "B1", "B2", "C1"]);
const ok = z.object({ ok: z.literal(true) });

async function seedExamples(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const flag = await db.select().from(schema.meta).where(eq(schema.meta.key, "examples_seeded"));
  if (flag.length) return;
  await db.batch([
    db.insert(schema.meta).values({ key: "examples_seeded", value: "1" }),
    db.insert(schema.customItems).values([
      { sentence: "Could you speak a little more slowly, please?", translation: "你能说得慢一点吗？", level: "A2", topic: "示例 · 日常求助", isExample: 1 },
      { sentence: "I am looking forward to hearing from you soon.", translation: "我期待很快收到你的回复。", level: "B1", topic: "示例 · 邮件表达", isExample: 1 },
    ]),
    db.insert(schema.mistakes).values([
      { source: "示例", question: "She ___ to school by bus every day.", correctAnswer: "goes", userAnswer: "go", explanation: "主语是第三人称单数 she，一般现在时动词加 -es。", level: "A1", isExample: 1 },
      { source: "示例", question: "跟读：I would like a cup of coffee.", correctAnswer: "I would like a cup of coffee.", userAnswer: "I like a cup coffee", explanation: "注意 would like 是固定搭配，a cup of coffee 中 of 不能省略。", level: "A2", isExample: 1 },
    ]),
  ]);
}

const mistakeInput = z.object({
  source: z.string().min(1).max(40),
  question: z.string().min(1).max(500),
  correctAnswer: z.string().min(1).max(500),
  userAnswer: z.string().max(500).default(""),
  explanation: z.string().max(800).default(""),
  level: level.default("A2"),
});

export const Actions = {
  getState: defineAction({
    description: "读取学习档案、测评记录、练习日志、错题与自选句。",
    request: z.object({}),
    response: z.object({
      profile: z.object({
        nickname: z.string(), goal: z.string(), dailyMinutes: z.number(),
        accent: z.string(), selfLevel: z.string(), testedLevel: z.string().nullable(),
      }).nullable(),
      attempts: z.array(z.object({ id: z.number(), score: z.number(), total: z.number(), level: z.string(), breakdown: z.string(), createdAt: z.string() })),
      logs: z.array(z.object({ id: z.number(), kind: z.string(), level: z.string(), title: z.string(), score: z.number(), detail: z.string(), isExample: z.boolean(), createdAt: z.string() })),
      mistakes: z.array(z.object({ id: z.number(), source: z.string(), question: z.string(), correctAnswer: z.string(), userAnswer: z.string(), explanation: z.string(), level: z.string(), mastered: z.boolean(), isExample: z.boolean(), createdAt: z.string() })),
      custom: z.array(z.object({ id: z.number(), sentence: z.string(), translation: z.string(), level: z.string(), topic: z.string(), isExample: z.boolean(), createdAt: z.string() })),
    }),
    async handler(ctx) {
      await seedExamples(ctx);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const attempts = await db.select().from(schema.attempts).orderBy(desc(schema.attempts.id)).limit(30);
      const logs = await db.select().from(schema.logs).orderBy(desc(schema.logs.id)).limit(200);
      const mistakes = await db.select().from(schema.mistakes).orderBy(desc(schema.mistakes.id)).limit(200);
      const custom = await db.select().from(schema.customItems).orderBy(desc(schema.customItems.id)).limit(200);
      return {
        profile: p ? { nickname: p.nickname, goal: p.goal, dailyMinutes: p.dailyMinutes, accent: p.accent, selfLevel: p.selfLevel, testedLevel: p.testedLevel } : null,
        attempts: attempts.map((a) => ({ id: a.id, score: a.score, total: a.total, level: a.level, breakdown: a.breakdown, createdAt: a.createdAt.toISOString() })),
        logs: logs.map((l) => ({ id: l.id, kind: l.kind, level: l.level, title: l.title, score: l.score, detail: l.detail, isExample: l.isExample === 1, createdAt: l.createdAt.toISOString() })),
        mistakes: mistakes.map((m) => ({ id: m.id, source: m.source, question: m.question, correctAnswer: m.correctAnswer, userAnswer: m.userAnswer, explanation: m.explanation, level: m.level, mastered: m.mastered === 1, isExample: m.isExample === 1, createdAt: m.createdAt.toISOString() })),
        custom: custom.map((c) => ({ id: c.id, sentence: c.sentence, translation: c.translation, level: c.level, topic: c.topic, isExample: c.isExample === 1, createdAt: c.createdAt.toISOString() })),
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存或更新学习档案（昵称、目标、每日时长、口音偏好、自评等级）。",
    request: z.object({
      nickname: z.string().trim().max(30).default(""),
      goal: z.string().trim().min(1).max(40),
      dailyMinutes: z.number().int().min(5).max(180),
      accent: z.enum(["en-US", "en-GB"]),
      selfLevel: level,
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing) {
        await db.update(schema.profile).set({ ...args, updatedAt: new Date() }).where(eq(schema.profile.id, 1));
      } else {
        await db.insert(schema.profile).values({ id: 1, ...args });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  completeTest: defineAction({
    description: "提交水平测试结果：保存定级、技能分布，并把错题收入错题本。",
    request: z.object({
      score: z.number().int().min(0).max(100),
      total: z.number().int().min(1).max(100),
      level: level,
      breakdown: z.string().max(2000),
      mistakes: z.array(mistakeInput).max(30),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.attempts).values({ score: args.score, total: args.total, level: args.level, breakdown: args.breakdown });
      if (args.mistakes.length) {
        await db.insert(schema.mistakes).values(args.mistakes.map((m) => ({ ...m, source: "水平测试" })));
      }
      await db.insert(schema.logs).values({ kind: "测评", level: args.level, title: `水平测试定级 ${args.level}`, score: Math.round((args.score / args.total) * 100), detail: `${args.score}/${args.total} 题正确` });
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (p) await db.update(schema.profile).set({ testedLevel: args.level, updatedAt: new Date() }).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values({ id: 1, testedLevel: args.level, selfLevel: args.level });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  logPractice: defineAction({
    description: "记录一次跟读、听力或口语练习成绩，低分时可同时收入错题本。",
    request: z.object({
      kind: z.enum(["跟读", "听力", "口语"]),
      level: level,
      title: z.string().min(1).max(300),
      score: z.number().int().min(0).max(100),
      detail: z.string().max(500).default(""),
      mistake: mistakeInput.nullable().default(null),
    }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.logs).values({ kind: args.kind, level: args.level, title: args.title, score: args.score, detail: args.detail });
      if (args.mistake && args.score < 80) {
        await db.insert(schema.mistakes).values({ ...args.mistake, source: args.kind });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleMastered: defineAction({
    description: "标记或取消标记一道错题为已掌握。",
    request: z.object({ id: z.number().int(), mastered: z.boolean() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().update(schema.mistakes).set({ mastered: args.mastered ? 1 : 0 }).where(eq(schema.mistakes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMistake: defineAction({
    description: "删除一道错题。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.mistakes).where(eq(schema.mistakes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addCustom: defineAction({
    description: "添加一句自选或 AI 生成的练习句。",
    request: z.object({
      sentence: z.string().trim().min(1).max(400),
      translation: z.string().trim().max(400).default(""),
      level: level.default("A2"),
      topic: z.string().trim().max(40).default("自选"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const [row] = await ctx.db<typeof schema>().insert(schema.customItems).values(args).returning({ id: schema.customItems.id });
      ctx.invalidateQueries();
      return { id: row?.id ?? 0 };
    },
  }),

  deleteCustom: defineAction({
    description: "删除一句自选练习句。",
    request: z.object({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.customItems).where(eq(schema.customItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearExamples: defineAction({
    description: "一键清空所有示例数据，不影响用户自己的记录。",
    request: z.object({}),
    response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.mistakes).where(eq(schema.mistakes.isExample, 1)),
        db.delete(schema.customItems).where(eq(schema.customItems.isExample, 1)),
        db.delete(schema.logs).where(eq(schema.logs.isExample, 1)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  resetAll: defineAction({
    description: "清空全部学习数据（档案、记录、错题、自选句），恢复到首次使用状态。",
    request: z.object({}),
    response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.delete(schema.profile),
        db.delete(schema.attempts),
        db.delete(schema.logs),
        db.delete(schema.mistakes),
        db.delete(schema.customItems),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generatePractice: defineAction({
    description: "按等级和主题用 AI 生成一句新的英语练习句，含中文翻译与朗读提示。",
    request: z.object({ level: level, topic: z.string().trim().min(1).max(40) }),
    response: z.object({
      sentence: z.string(), translation: z.string(), tip: z.string(),
      keywords: z.array(z.string()).max(6),
    }),
    async handler(ctx, args) {
      return ctx.inference.complete(
        `为中文母语学习者生成一句 CEFR ${args.level} 水平的英语口语练习句，主题：${args.topic}。句子要自然、适合朗读跟读，长度与该等级匹配。给出准确的中文翻译、一条简短的中文朗读/发音提示（连读、重音或易错音），以及 2-4 个关键词或短语（含中文释义，格式如 "look forward to 期待"）。`,
        {
          schema: z.object({
            sentence: z.string().min(3).max(300),
            translation: z.string().min(1).max(300),
            tip: z.string().min(1).max(300),
            keywords: z.array(z.string().max(80)).max(6),
          }),
          timeout_secs: 60,
        },
      );
    },
  }),

  coachFeedback: defineAction({
    description: "AI 教练点评：对比目标句与跟读识别文本，给出中文改进建议。",
    request: z.object({
      target: z.string().min(1).max(400),
      transcript: z.string().min(1).max(400),
      level: level.default("A2"),
    }),
    response: z.object({
      summary: z.string(), tips: z.array(z.string()).max(4), focusWords: z.array(z.string()).max(6),
    }),
    async handler(ctx, args) {
      return ctx.inference.complete(
        `你是英语口语教练，学员水平 CEFR ${args.level}，母语中文。目标句：${JSON.stringify(args.target)}。语音识别到的学员朗读：${JSON.stringify(args.transcript)}。请用中文简短点评：先一句话肯定并指出主要问题，再给 2-3 条具体可操作的改进建议（漏读/误读的词、连读、重音、语调），并列出最值得重练的词。注意识别文本可能有识别误差，不要断言发音细节，只基于文本差异。`,
        {
          schema: z.object({
            summary: z.string().min(1).max(300),
            tips: z.array(z.string().max(200)).min(1).max(4),
            focusWords: z.array(z.string().max(40)).max(6),
          }),
          timeout_secs: 60,
        },
      );
    },
  }),
} satisfies ActionsModule;
