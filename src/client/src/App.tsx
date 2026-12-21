import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { GOALS, LESSONS, LEVELS, LEVEL_INFO, TEST_QUESTIONS, TOPICS, type Lesson, type Level } from "./data";
import {
BookOpenCheck, Brain, Check, ChevronRight, ClipboardList, Ear, GraduationCap,
Home, Mic, MicOff, Play, RotateCcw, Sparkles, Square, Trash2, Trophy,
UserRound, Volume2, X,
} from "lucide-react";

const FIELDS = actionFields<typeof Actions>();
type State = ApiResponse<typeof api, "getState">;
type Tab = "home" | "test" | "practice" | "mistakes" | "me";
type Mode = "跟读" | "听力" | "口语";

interface Target { title: string; sentence: string; translation: string; tip: string; level: Level; keywords: string[]; prompt?: string }
const toTarget = (l: Lesson): Target => ({ title: l.title, sentence: l.sentence, translation: l.translation, tip: l.tip, level: l.level, keywords: l.keywords, prompt: l.prompt });

function speak(text: string, accent: string, rate = 0.95, onEnd?: () => void) {
  if (!("speechSynthesis" in window)) { onEnd?.(); return false; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = accent; u.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang === accent) ?? voices.find((x) => x.lang.startsWith(accent.slice(0, 2)));
  if (v) u.voice = v;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  window.speechSynthesis.speak(u);
  return true;
}

const normWords = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean);
function similarity(target: string, heard: string) {
  const t = normWords(target); const h = normWords(heard);
  if (!t.length || !h.length) return 0;
  const hSet = [...h]; let hit = 0;
  for (const w of t) { const i = hSet.indexOf(w); if (i >= 0) { hit++; hSet.splice(i, 1); } }
  const coverage = hit / t.length;
  const extraPenalty = Math.max(0, h.length - t.length) / Math.max(t.length, 1) * 0.15;
  return Math.max(0, Math.min(100, Math.round((coverage - extraPenalty) * 100)));
}

interface RecogResult { results: ArrayLike<ArrayLike<{ transcript: string }>> }
interface Recog { lang: string; interimResults: boolean; continuous: boolean; onresult: ((e: RecogResult) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void }
function getRecognition(): Recog | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

function Wave({ active }: { active: boolean }) {
  const heights = [14, 26, 40, 22, 48, 32, 56, 28, 44, 18, 38, 52, 24, 42, 30, 16, 36, 46, 20, 34];
  return (
    <div className={`flex h-14 items-center gap-1 ${active ? "" : "wave-idle"}`} aria-hidden>
      {heights.map((h, i) => (
        <span key={i} className="wave-bar w-1.5 rounded-full" style={{ height: h, background: i % 5 === 3 ? "var(--amber)" : "var(--teal)", animationDelay: `${i * 70}ms` }} />
      ))}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const [tab, setTab] = useState<Tab>("home");
  const [notice, setNotice] = useState("");
  const fail = (msg: string) => () => setNotice(msg);

  const data: State | undefined = state.data;
  const profile = data?.profile ?? null;
  const accent = profile?.accent ?? "en-US";
  const myLevel = ((profile?.testedLevel ?? profile?.selfLevel ?? "A2") as Level);

  // onboarding / profile form
  const [skipped, setSkipped] = useState(false);
  const [nickname, setNickname] = useState("");
  const [goal, setGoal] = useState(GOALS[0] ?? "日常交流");
  const [daily, setDaily] = useState(15);
  const [accentSel, setAccentSel] = useState<"en-US" | "en-GB">("en-US");
  const [selfLevel, setSelfLevel] = useState<Level>("A2");
  const saveProfile = useMutation({
    mutationFn: () => api.saveProfile({ nickname, goal, dailyMinutes: daily, accent: accentSel, selfLevel }),
    onSuccess: () => { setNotice("档案已保存"); invalidate(); },
    onError: fail("保存失败，请重试"),
  });

  // practice
  const [levelFilter, setLevelFilter] = useState<Level | "全部">("全部");
  const [mode, setMode] = useState<Mode>("跟读");
  const [target, setTarget] = useState<Target>(() => toTarget(LESSONS.find((l) => l.level === "A2") ?? LESSONS[0]!));
  const [speaking, setSpeaking] = useState(false);
  const [showTrans, setShowTrans] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [shadowScore, setShadowScore] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [recogError, setRecogError] = useState("");
  const [listenChoice, setListenChoice] = useState<number | null>(null);
  const [listenChecked, setListenChecked] = useState(false);
  const [dictation, setDictation] = useState("");
  const [dictScore, setDictScore] = useState<number | null>(null);
  const [speakAnswer, setSpeakAnswer] = useState("");
  const [speakScore, setSpeakScore] = useState<number | null>(null);
  const [showModel, setShowModel] = useState(false);
  const recogRef = useRef<Recog | null>(null);
  const [ownAudio, setOwnAudio] = useState<string>("");
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const logPractice = useMutation({ mutationFn: (a: Parameters<typeof api.logPractice>[0]) => api.logPractice(a), onSuccess: invalidate, onError: fail("成绩保存失败") });

  const play = (text: string, rate = 0.95) => {
    setSpeaking(true);
    const ok = speak(text, accent, rate, () => setSpeaking(false));
    if (!ok) { setSpeaking(false); setNotice("当前浏览器不支持语音朗读"); }
  };

  const pickTarget = (t: Target, m?: Mode) => {
    setTarget(t); if (m) setMode(m);
    setTranscript(""); setShadowScore(null); setListenChoice(null); setListenChecked(false);
    setDictation(""); setDictScore(null); setSpeakAnswer(""); setSpeakScore(null);
    setShowTrans(false); setShowModel(false); setRecogError(""); setOwnAudio("");
    setTab("practice");
  };

  const startRecognize = (onText: (s: string) => void) => {
    const rec = getRecognition();
    if (!rec) { setRecogError("当前浏览器不支持语音识别，请在下方手动输入你读的内容，同样可以评分。"); return; }
    setRecogError(""); setListening(true);
    rec.lang = "en-US"; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i]?.[0]?.transcript ?? "";
      onText(text);
    };
    rec.onerror = () => { setListening(false); setRecogError("没听清或麦克风未授权，请重试或手动输入。"); };
    rec.onend = () => setListening(false);
    recogRef.current = rec;
    try { rec.start(); } catch { setListening(false); setRecogError("识别启动失败，请手动输入。"); }
  };

  const checkShadow = () => {
    if (!transcript.trim()) { setRecogError("先跟读识别，或手动输入你读的内容再评分。"); return; }
    const s = similarity(target.sentence, transcript);
    setShadowScore(s);
    logPractice.mutate({
      kind: "跟读", level: target.level, title: target.title, score: s, detail: transcript.slice(0, 200),
      mistake: s < 80 ? { source: "跟读", question: `跟读：${target.sentence}`, correctAnswer: target.sentence, userAnswer: transcript, explanation: target.tip, level: target.level } : null,
    });
  };

  const listenOptions = useMemo(() => {
    const others = LESSONS.filter((l) => l.translation !== target.translation);
    const seed = target.sentence.length;
    const picks = [others[seed % others.length], others[(seed + 7) % others.length], others[(seed + 13) % others.length]]
      .filter((x): x is Lesson => !!x).map((l) => l.translation);
    const all = [...picks, target.translation];
    return all.sort((a, b) => ((a.length * 7 + seed) % 13) - ((b.length * 7 + seed) % 13));
  }, [target]);

  const checkListening = () => {
    if (listenChoice === null) { setNotice("先选一个意思再检查"); return; }
    const correct = listenOptions[listenChoice] === target.translation;
    setListenChecked(true);
    logPractice.mutate({
      kind: "听力", level: target.level, title: target.title, score: correct ? 100 : 0,
      detail: correct ? "选对意思" : `选了：${listenOptions[listenChoice]}`,
      mistake: correct ? null : { source: "听力", question: `听力句：${target.sentence}`, correctAnswer: target.translation, userAnswer: listenOptions[listenChoice] ?? "", explanation: target.tip, level: target.level },
    });
  };

  const checkDictation = () => {
    if (!dictation.trim()) { setNotice("先写下你听到的英文"); return; }
    const s = similarity(target.sentence, dictation);
    setDictScore(s);
    logPractice.mutate({
      kind: "听力", level: target.level, title: `${target.title} · 听写`, score: s, detail: dictation.slice(0, 200),
      mistake: s < 80 ? { source: "听力", question: `听写：${target.sentence}`, correctAnswer: target.sentence, userAnswer: dictation, explanation: target.tip, level: target.level } : null,
    });
  };

  const checkSpeaking = () => {
    const ans = speakAnswer.trim();
    if (!ans) { setNotice("先开口说或输入你的回答"); return; }
    const words = normWords(ans);
    const kwHits = target.keywords.filter((k) => {
      const en = k.replace(/[\u4e00-\u9fff].*$/, "").trim().toLowerCase();
      return en && ans.toLowerCase().includes(en.split(" ")[0] ?? "");
    }).length;
    const s = Math.min(100, Math.round(Math.min(words.length, 18) / 18 * 60 + (target.keywords.length ? kwHits / target.keywords.length * 40 : 40)));
    setSpeakScore(s); setShowModel(true);
    logPractice.mutate({ kind: "口语", level: target.level, title: target.title, score: s, detail: ans.slice(0, 200), mistake: null });
  };

  const toggleRecord = async () => {
    if (recording) { recorderRef.current?.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => { setOwnAudio(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }))); stream.getTracks().forEach((t) => t.stop()); };
      recorderRef.current = rec; rec.start(); setRecording(true);
    } catch { setNotice("无法使用麦克风录音，请检查权限"); }
  };

  // AI
  const [aiTopic, setAiTopic] = useState(TOPICS[0] ?? "旅行出行");
  const [aiLevel, setAiLevel] = useState<Level>("A2");
  const [aiResult, setAiResult] = useState<ApiResponse<typeof api, "generatePractice"> | null>(null);
  const genAI = useMutation({
    mutationFn: () => api.generatePractice({ level: aiLevel, topic: aiTopic }),
    onSuccess: (r) => setAiResult(r),
    onError: fail("AI 生成失败，请稍后重试"),
  });
  const [coach, setCoach] = useState<ApiResponse<typeof api, "coachFeedback"> | null>(null);
  const coachMut = useMutation({
    mutationFn: () => api.coachFeedback({ target: target.sentence, transcript, level: target.level }),
    onSuccess: (r) => setCoach(r),
    onError: fail("AI 点评失败，请稍后重试"),
  });

  // custom
  const [customSentence, setCustomSentence] = useState("");
  const [customTrans, setCustomTrans] = useState("");
  const addCustom = useMutation({
    mutationFn: (a: { sentence: string; translation: string; level: Level; topic: string }) => api.addCustom(a),
    onSuccess: () => { setCustomSentence(""); setCustomTrans(""); setNotice("已加入自选句"); invalidate(); },
    onError: fail("添加失败"),
  });
  const deleteCustom = useMutation({ mutationFn: (id: number) => api.deleteCustom({ id }), onSuccess: invalidate, onError: fail("删除失败") });
  const toggleMastered = useMutation({ mutationFn: (a: { id: number; mastered: boolean }) => api.toggleMastered(a), onSuccess: invalidate, onError: fail("操作失败") });
  const deleteMistake = useMutation({ mutationFn: (id: number) => api.deleteMistake({ id }), onSuccess: invalidate, onError: fail("删除失败") });
  const clearExamples = useMutation({ mutationFn: () => api.clearExamples({}), onSuccess: () => { setNotice("示例已清空"); invalidate(); }, onError: fail("清空失败") });
  const resetAll = useMutation({ mutationFn: () => api.resetAll({}), onSuccess: () => { setNotice("已清空全部数据"); setSkipped(false); invalidate(); }, onError: fail("清空失败") });
  const [confirmReset, setConfirmReset] = useState(false);
  const [mistakeFilter, setMistakeFilter] = useState<"待复习" | "已掌握" | "全部">("待复习");

  // test
  const [testIdx, setTestIdx] = useState(-1);
  const [answers, setAnswers] = useState<number[]>([]);
  const [testDone, setTestDone] = useState<{ level: Level; score: number; breakdown: Record<string, { ok: number; total: number }> } | null>(null);
  const completeTest = useMutation({ mutationFn: (a: Parameters<typeof api.completeTest>[0]) => api.completeTest(a), onSuccess: invalidate, onError: fail("测评结果保存失败") });

  const finishTest = (finalAnswers: number[]) => {
    const weights: Record<Level, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5 };
    let got = 0, totalW = 0, score = 0;
    const breakdown: Record<string, { ok: number; total: number }> = {};
    const mistakes: { source: string; question: string; correctAnswer: string; userAnswer: string; explanation: string; level: Level }[] = [];
    TEST_QUESTIONS.forEach((q, i) => {
      totalW += weights[q.level];
      breakdown[q.skill] = breakdown[q.skill] ?? { ok: 0, total: 0 };
      breakdown[q.skill]!.total++;
      if (finalAnswers[i] === q.answer) { got += weights[q.level]; score++; breakdown[q.skill]!.ok++; }
      else mistakes.push({
        source: "水平测试",
        question: q.listenText ? `听力：${q.listenText}` : q.question,
        correctAnswer: q.options[q.answer] ?? "",
        userAnswer: q.options[finalAnswers[i] ?? -1] ?? "未作答",
        explanation: q.explanation, level: q.level,
      });
    });
    const ratio = got / totalW;
    const level: Level = ratio < 0.25 ? "A1" : ratio < 0.45 ? "A2" : ratio < 0.62 ? "B1" : ratio < 0.8 ? "B2" : "C1";
    setTestDone({ level, score, breakdown });
    completeTest.mutate({ score, total: TEST_QUESTIONS.length, level, breakdown: JSON.stringify(breakdown), mistakes });
  };

  const stats = useMemo(() => {
    const logs = (data?.logs ?? []).filter((l) => !l.isExample);
    const today = new Date().toDateString();
    const todayCount = logs.filter((l) => new Date(l.createdAt).toDateString() === today).length;
    const avg = logs.length ? Math.round(logs.reduce((s, l) => s + l.score, 0) / logs.length) : 0;
    const days = new Set(logs.map((l) => new Date(l.createdAt).toDateString()));
    let streak = 0; const d = new Date();
    if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
    while (days.has(d.toDateString())) { streak++; d.setDate(d.getDate() - 1); }
    return { total: logs.length, todayCount, avg, streak };
  }, [data]);

  const dailyLesson = useMemo(() => {
    const pool = LESSONS.filter((l) => l.level === myLevel);
    const day = Math.floor(Date.now() / 86400000);
    return pool[day % pool.length] ?? LESSONS[0]!;
  }, [myLevel]);

  if (state.isPending) return <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-[var(--dim)]">加载中…</div>;
  if (state.error) return <div className="min-h-screen bg-[var(--bg)] p-8 text-center text-[var(--rose)]">加载失败，请重新打开。</div>;

  const showOnboarding = !profile && !skipped;
  const hasExamples = (data?.mistakes.some((m) => m.isExample) || data?.custom.some((c) => c.isExample)) ?? false;
  const pendingMistakes = (data?.mistakes ?? []).filter((m) => !m.mastered).length;

  const profileForm = (
    <div className="space-y-4">
      <div>
        <label htmlFor="nickname" className="text-sm font-medium">怎么称呼你（可留空）</label>
        <input id="nickname" {...FIELDS.saveProfile.nickname} value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="例如：小明" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5" />
      </div>
      <div>
        <span className="text-sm font-medium">学习目标</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {GOALS.map((g) => (
            <button key={g} type="button" onClick={() => setGoal(g)} aria-pressed={goal === g}
              className={`rounded-full px-4 py-2 text-sm ${goal === g ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{g}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="daily" className="text-sm font-medium">每天练习（分钟）</label>
          <input id="daily" {...FIELDS.saveProfile.dailyMinutes} value={daily} onChange={(e) => setDaily(Number(e.target.value) || 15)} className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5" />
        </div>
        <div>
          <span className="text-sm font-medium">朗读口音</span>
          <div className="mt-1 flex gap-2">
            {(["en-US", "en-GB"] as const).map((a) => (
              <button key={a} type="button" onClick={() => setAccentSel(a)} aria-pressed={accentSel === a}
                className={`flex-1 rounded-xl px-3 py-2.5 text-sm ${accentSel === a ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{a === "en-US" ? "美音" : "英音"}</button>
            ))}
          </div>
        </div>
      </div>
      <div>
        <span className="text-sm font-medium">自评水平（测评后会自动更新）</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEVELS.map((l) => (
            <button key={l} type="button" onClick={() => setSelfLevel(l)} aria-pressed={selfLevel === l}
              className={`rounded-xl px-3.5 py-2 text-sm ${selfLevel === l ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{l} {LEVEL_INFO[l].name}</button>
          ))}
        </div>
      </div>
      <button type="button" disabled={saveProfile.isPending} onClick={() => saveProfile.mutate()}
        className="w-full rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)] disabled:opacity-50">
        {saveProfile.isPending ? "保存中…" : "保存并开始学习"}
      </button>
    </div>
  );

  if (showOnboarding) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-xl px-5 pb-16 pt-8">
          <div className="rounded-3xl p-6 text-white" style={{ background: "var(--navy)" }}>
            <Wave active={speaking} />
            <p className="font-en mt-3 text-2xl leading-snug">Speak English with confidence, one sentence at a time.</p>
            <p className="mt-2 text-sm text-white/70">先花 3 分钟测出你的水平，再按等级跟读、听力、口语练习。</p>
            <button type="button" onClick={() => play("Speak English with confidence, one sentence at a time.")}
              className="mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-[#04241f]" style={{ background: "var(--teal)" }}>
              <Volume2 size={16} /> 试听朗读
            </button>
          </div>
          <h1 className="mt-7 text-xl font-bold">先填一下你的学习档案</h1>
          <p className="mb-5 mt-1 text-sm text-[var(--dim)]">只保存在这个空间里，随时可在「我的」里修改。</p>
          {profileForm}
          <button type="button" onClick={() => setSkipped(true)} className="mt-4 w-full py-2 text-sm text-[var(--dim)]">先逛逛，稍后再填</button>
          {notice && <p role="status" className="mt-3 text-center text-sm text-[var(--accent)]">{notice}</p>}
        </main>
      </div>
    );
  }

  const scoreBadge = (s: number) => (
    <span className="rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: s >= 80 ? "#0d9488" : s >= 60 ? "var(--amber)" : "var(--rose)" }}>{s} 分</span>
  );

  const wordHighlight = shadowScore !== null && (
    <p className="font-en text-lg leading-relaxed">
      {normWords(target.sentence).map((w, i) => {
        const heard = normWords(transcript);
        const okWord = heard.includes(w);
        return <span key={i} className={okWord ? "text-[var(--accent)]" : "text-[var(--rose)] underline decoration-dotted"}>{w} </span>;
      })}
    </p>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-32 pt-4 sm:px-6">
        {notice && (
          <div role="status" className="mb-3 flex items-center justify-between rounded-xl bg-[var(--surface2)] px-4 py-2.5 text-sm">
            <span>{notice}</span>
            <button type="button" aria-label="关闭提示" onClick={() => setNotice("")}><X size={16} /></button>
          </div>
        )}

        {tab === "home" && (
          <div className="space-y-5">
            <section className="rounded-3xl p-6 text-white" style={{ background: "var(--navy)" }}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-white/60">{profile?.nickname ? `${profile.nickname}，` : ""}今日一句 · {myLevel} {LEVEL_INFO[myLevel].name}</p>
                  <p className="font-en mt-2 text-[26px] leading-snug">{dailyLesson.sentence}</p>
                  <p className="mt-2 text-sm text-white/70">{dailyLesson.translation}</p>
                </div>
                <div className="shrink-0 rounded-2xl bg-white/10 px-3 py-2 text-center">
                  <p className="text-2xl font-bold" style={{ color: "var(--teal)" }}>{myLevel}</p>
                  <p className="text-xs text-white/60">{profile?.testedLevel ? "测评等级" : "自评等级"}</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3">
                <Wave active={speaking} />
              </div>
              <div className="mt-2 flex gap-3">
                <button type="button" onClick={() => play(dailyLesson.sentence)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 font-semibold text-[#04241f]" style={{ background: "var(--teal)" }}>
                  <Play size={18} /> 朗读
                </button>
                <button type="button" onClick={() => play(dailyLesson.sentence, 0.65)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 font-semibold">
                  <Volume2 size={18} /> 慢速
                </button>
                <button type="button" onClick={() => pickTarget(toTarget(dailyLesson), "跟读")} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 font-semibold text-[#2a1a00]" style={{ background: "var(--amber)" }}>
                  <Mic size={18} /> 跟读
                </button>
              </div>
            </section>

            <section className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: "今日练习", value: `${stats.todayCount} 次` },
                { label: "累计练习", value: `${stats.total} 次` },
                { label: "平均分", value: stats.total ? `${stats.avg}` : "—" },
                { label: "连续天数", value: `${stats.streak} 天` },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-[var(--surface)] px-2 py-3.5">
                  <p className="text-lg font-bold">{s.value}</p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">{s.label}</p>
                </div>
              ))}
            </section>

            {!profile?.testedLevel && (
              <button type="button" onClick={() => setTab("test")} className="flex w-full items-center gap-3 rounded-3xl bg-[var(--surface)] p-5 text-left">
                <span className="rounded-2xl p-3 text-[var(--on-accent)]" style={{ background: "var(--accent)" }}><GraduationCap size={24} /></span>
                <span className="flex-1">
                  <span className="block font-bold">还没测过水平？</span>
                  <span className="text-sm text-[var(--dim)]">15 题约 3 分钟，测出 CEFR 等级并生成专属练习路径。</span>
                </span>
                <ChevronRight className="text-[var(--dim)]" />
              </button>
            )}

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">按等级练习</h2>
                <button type="button" onClick={() => setTab("practice")} className="text-sm font-medium text-[var(--accent)]">全部课程</button>
              </div>
              <div className="space-y-2">
                {LEVELS.map((l) => (
                  <button key={l} type="button" onClick={() => { setLevelFilter(l); setTab("practice"); }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-[var(--surface)] px-4 py-3.5 text-left">
                    <span className={`rounded-xl px-2.5 py-1.5 font-bold ${l === myLevel ? "text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`} style={l === myLevel ? { background: "var(--accent)" } : undefined}>{l}</span>
                    <span className="flex-1">
                      <span className="font-semibold">{LEVEL_INFO[l].name}{l === myLevel ? " · 你的等级" : ""}</span>
                      <span className="block text-sm text-[var(--dim)]">{LEVEL_INFO[l].desc}</span>
                    </span>
                    <span className="text-sm text-[var(--dim)]">{LESSONS.filter((x) => x.level === l).length} 课</span>
                  </button>
                ))}
              </div>
            </section>

            {pendingMistakes > 0 && (
              <button type="button" onClick={() => setTab("mistakes")} className="flex w-full items-center gap-3 rounded-3xl bg-[var(--surface)] p-5 text-left">
                <span className="rounded-2xl p-3 text-white" style={{ background: "var(--rose)" }}><BookOpenCheck size={24} /></span>
                <span className="flex-1">
                  <span className="block font-bold">错题本有 {pendingMistakes} 道待复习</span>
                  <span className="text-sm text-[var(--dim)]">复习错题是提分最快的方式，点这里开始。</span>
                </span>
                <ChevronRight className="text-[var(--dim)]" />
              </button>
            )}
          </div>
        )}

        {tab === "test" && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl font-bold">英语水平测试</h2>
              <p className="mt-1 text-sm text-[var(--dim)]">15 题覆盖词汇、语法、听力、阅读，难度从 A1 到 C1 递增。听力题点播放后作答。</p>
            </div>
            {testIdx === -1 && !testDone && (
              <div className="rounded-3xl bg-[var(--surface)] p-6">
                {profile?.testedLevel && <p className="mb-3 text-sm">上次测评等级：<b>{profile.testedLevel} {LEVEL_INFO[profile.testedLevel as Level]?.name}</b>，可以随时重测。</p>}
                <div className="mb-5 grid grid-cols-5 gap-2 text-center">
                  {LEVELS.map((l) => (
                    <div key={l} className="rounded-xl bg-[var(--surface2)] py-2.5">
                      <p className="font-bold">{l}</p><p className="text-xs text-[var(--dim)]">{LEVEL_INFO[l].name}</p>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => { setTestIdx(0); setAnswers([]); }} className="w-full rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">开始测试</button>
              </div>
            )}
            {testIdx >= 0 && testIdx < TEST_QUESTIONS.length && (() => {
              const q = TEST_QUESTIONS[testIdx]!;
              return (
                <div className="rounded-3xl bg-[var(--surface)] p-6">
                  <div className="mb-4 flex items-center justify-between text-sm text-[var(--dim)]">
                    <span>第 {testIdx + 1} / {TEST_QUESTIONS.length} 题</span>
                    <span className="rounded-full bg-[var(--surface2)] px-2.5 py-1">{q.skill} · {q.level}</span>
                  </div>
                  <div className="mb-5 h-2 overflow-hidden rounded-full bg-[var(--surface2)]">
                    <div className="h-full rounded-full transition-all" style={{ width: `${(testIdx / TEST_QUESTIONS.length) * 100}%`, background: "var(--accent)" }} />
                  </div>
                  <p className="text-lg font-semibold leading-relaxed">{q.question}</p>
                  {q.listenText && (
                    <button type="button" onClick={() => play(q.listenText!)} className="mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-white" style={{ background: "var(--navy)" }}>
                      <Volume2 size={18} /> 播放听力
                    </button>
                  )}
                  <div className="mt-5 space-y-2.5">
                    {q.options.map((opt, i) => (
                      <button key={i} type="button" onClick={() => {
                        const next = [...answers]; next[testIdx] = i; setAnswers(next);
                        if (testIdx + 1 >= TEST_QUESTIONS.length) { setTestIdx(-1); finishTest(next); }
                        else setTestIdx(testIdx + 1);
                      }} className="w-full rounded-2xl border border-[var(--border)] px-4 py-3.5 text-left hover:border-[var(--accent)]">
                        <span className="mr-2 font-bold text-[var(--accent)]">{"ABCD"[i]}</span>{opt}
                      </button>
                    ))}
                  </div>
                  {testIdx > 0 && (
                    <button type="button" onClick={() => setTestIdx(testIdx - 1)} className="mt-4 text-sm text-[var(--dim)]">← 上一题</button>
                  )}
                </div>
              );
            })()}
            {testDone && (
              <div className="space-y-4">
                <div className="rounded-3xl p-6 text-center text-white" style={{ background: "var(--navy)" }}>
                  <Trophy className="mx-auto" style={{ color: "var(--amber)" }} size={32} />
                  <p className="mt-2 text-sm text-white/60">你的英语水平</p>
                  <p className="text-5xl font-bold" style={{ color: "var(--teal)" }}>{testDone.level}</p>
                  <p className="mt-1 font-medium">{LEVEL_INFO[testDone.level].name} · {LEVEL_INFO[testDone.level].desc}</p>
                  <p className="mt-2 text-sm text-white/70">答对 {testDone.score} / {TEST_QUESTIONS.length} 题，错题已收入错题本</p>
                </div>
                <div className="rounded-3xl bg-[var(--surface)] p-5">
                  <h3 className="mb-3 font-bold">技能分布</h3>
                  {Object.entries(testDone.breakdown).map(([skill, b]) => (
                    <div key={skill} className="mb-2.5 flex items-center gap-3 text-sm">
                      <span className="w-10">{skill}</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface2)]">
                        <div className="h-full rounded-full" style={{ width: `${(b.ok / b.total) * 100}%`, background: "var(--accent)" }} />
                      </div>
                      <span className="w-12 text-right text-[var(--dim)]">{b.ok}/{b.total}</span>
                    </div>
                  ))}
                  <p className="mt-3 text-sm text-[var(--dim)]">建议从 {testDone.level} 等级的跟读开始，每天 {profile?.dailyMinutes ?? 15} 分钟，弱项技能多练一轮。</p>
                </div>
                <div className="flex gap-3">
                  <button type="button" onClick={() => { setLevelFilter(testDone.level); setTab("practice"); }} className="flex-1 rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">去练 {testDone.level} 课程</button>
                  <button type="button" onClick={() => { setTestDone(null); setAnswers([]); }} className="inline-flex items-center gap-1.5 rounded-2xl bg-[var(--surface)] px-5 py-3.5 font-medium"><RotateCcw size={16} /> 重测</button>
                </div>
              </div>
            )}
            {(data?.attempts.length ?? 0) > 0 && (
              <section className="rounded-3xl bg-[var(--surface)] p-5">
                <h3 className="mb-3 font-bold">测评历史</h3>
                <ul className="space-y-2 text-sm">
                  {data!.attempts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between">
                      <span className="text-[var(--dim)]">{new Date(a.createdAt).toLocaleDateString("zh-CN")} {new Date(a.createdAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })}</span>
                      <span>答对 {a.score}/{a.total}</span>
                      <span className="rounded-lg bg-[var(--surface2)] px-2 py-0.5 font-bold">{a.level}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {tab === "practice" && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              {(["全部", ...LEVELS] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLevelFilter(l)} aria-pressed={levelFilter === l}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${levelFilter === l ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
                  {l === "全部" ? "全部" : `${l} ${LEVEL_INFO[l].name}`}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {LESSONS.filter((l) => levelFilter === "全部" || l.level === levelFilter).map((l) => (
                <button key={l.id} type="button" onClick={() => pickTarget(toTarget(l), l.category === "情景" ? "跟读" : l.category)}
                  className={`rounded-2xl p-4 text-left ${target.sentence === l.sentence ? "ring-2 ring-[var(--accent)] bg-[var(--surface)]" : "bg-[var(--surface)]"}`}>
                  <span className="mb-1.5 flex items-center gap-2 text-xs">
                    <span className="rounded-md bg-[var(--surface2)] px-1.5 py-0.5 font-bold">{l.level}</span>
                    <span className="text-[var(--accent)] font-medium">{l.category}</span>
                    <span className="font-semibold text-sm">{l.title}</span>
                  </span>
                  <span className="font-en block leading-snug">{l.sentence}</span>
                  <span className="mt-1 block text-sm text-[var(--dim)]">{l.translation}</span>
                </button>
              ))}
            </div>

            <section className="rounded-3xl p-6 text-white" style={{ background: "var(--navy)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-white/60">{target.level} · {target.title}</p>
                <div className="flex rounded-full bg-white/10 p-1">
                  {(["跟读", "听力", "口语"] as Mode[]).map((m) => (
                    <button key={m} type="button" onClick={() => setMode(m)} aria-pressed={mode === m}
                      className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium ${mode === m ? "text-[#04241f]" : "text-white/80"}`}
                      style={mode === m ? { background: "var(--teal)" } : undefined}>
                      {m === "跟读" ? <Mic size={14} /> : m === "听力" ? <Ear size={14} /> : <Brain size={14} />}{m}
                    </button>
                  ))}
                </div>
              </div>
              {mode !== "听力" ? (
                <>
                  <p className="font-en mt-4 text-[24px] leading-snug">{target.sentence}</p>
                  {showTrans ? <p className="mt-2 text-white/75">{target.translation}</p> : (
                    <button type="button" onClick={() => setShowTrans(true)} className="mt-2 text-sm text-white/60 underline">显示中文翻译</button>
                  )}
                </>
              ) : (
                <p className="mt-4 text-white/75">先听录音，不要看原文。听完后选意思，或把听到的英文写下来听写。</p>
              )}
              <div className="mt-4"><Wave active={speaking || listening || recording} /></div>
              <div className="flex gap-3">
                <button type="button" onClick={() => play(target.sentence)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 font-semibold text-[#04241f]" style={{ background: "var(--teal)" }}>
                  <Play size={18} /> 朗读
                </button>
                <button type="button" onClick={() => play(target.sentence, 0.6)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 font-semibold">
                  <Volume2 size={18} /> 慢速
                </button>
                <button type="button" onClick={() => { window.speechSynthesis?.cancel(); setSpeaking(false); }} className="inline-flex items-center justify-center gap-1 rounded-2xl bg-white/10 px-4 py-3 font-semibold" aria-label="停止朗读">
                  <Square size={16} />
                </button>
              </div>
              <p className="mt-3 text-sm text-white/60">发音提示：{target.tip}</p>
              {target.keywords.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {target.keywords.map((k) => <span key={k} className="rounded-full bg-white/10 px-2.5 py-1 text-xs">{k}</span>)}
                </div>
              )}
            </section>

            {mode === "跟读" && (
              <section className="rounded-3xl bg-[var(--surface)] p-5">
                <h3 className="font-bold">跟读评分</h3>
                <p className="mt-1 text-sm text-[var(--dim)]">点「开始跟读」朗读这句话，系统会识别并对比评分；不支持识别的浏览器可手动输入。</p>
                <div className="mt-4 flex gap-3">
                  <button type="button" onClick={() => listening ? recogRef.current?.stop() : startRecognize(setTranscript)}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl py-3.5 font-semibold text-[#2a1a00]" style={{ background: listening ? "var(--rose)" : "var(--amber)", color: listening ? "#fff" : undefined }}>
                    {listening ? <MicOff size={18} /> : <Mic size={18} />}{listening ? "停止识别" : "开始跟读"}
                  </button>
                  <button type="button" onClick={toggleRecord} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--surface2)] py-3.5 font-medium">
                    {recording ? <Square size={16} /> : <Mic size={16} />}{recording ? "停止录音" : "录下我的声音"}
                  </button>
                </div>
                {ownAudio && (
                  <div className="mt-3">
                    <p className="mb-1 text-sm text-[var(--dim)]">回放我的录音，和原声对比：</p>
                    <audio controls src={ownAudio} className="w-full" aria-label="我的跟读录音" />
                  </div>
                )}
                {recogError && <p className="mt-3 text-sm" style={{ color: "var(--rose)" }}>{recogError}</p>}
                <label htmlFor="transcript" className="mt-4 block text-sm font-medium">识别结果（可修改）</label>
                <textarea id="transcript" {...FIELDS.coachFeedback.transcript} value={transcript} onChange={(e) => setTranscript(e.target.value)} rows={2}
                  placeholder="识别到的英文会出现在这里，也可以手动输入…" className="font-en mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
                <button type="button" onClick={checkShadow} className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">评分</button>
                {shadowScore !== null && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-center gap-3">{scoreBadge(shadowScore)}
                      <span className="text-sm text-[var(--dim)]">{shadowScore >= 90 ? "非常接近原句！" : shadowScore >= 80 ? "很好，再注意标红的词。" : shadowScore >= 60 ? "已收入错题本，慢速听一遍再跟读。" : "已收入错题本，先慢速跟读几遍。"}</span>
                    </div>
                    {wordHighlight}
                    <button type="button" disabled={coachMut.isPending || !transcript.trim()} onClick={() => coachMut.mutate()}
                      className="inline-flex items-center gap-2 rounded-full bg-[var(--surface2)] px-4 py-2.5 text-sm font-medium disabled:opacity-50">
                      <Sparkles size={16} />{coachMut.isPending ? "AI 点评中…" : "AI 教练点评"}
                    </button>
                    {coach && (
                      <div className="rounded-2xl bg-[var(--surface2)] p-4 text-sm">
                        <p className="font-medium">{coach.summary}</p>
                        <ul className="mt-2 list-disc space-y-1 pl-5">
                          {coach.tips.map((t, i) => <li key={i}>{t}</li>)}
                        </ul>
                        {coach.focusWords.length > 0 && <p className="mt-2">重点重练：<span className="font-en font-semibold">{coach.focusWords.join(" · ")}</span></p>}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {mode === "听力" && (
              <section className="rounded-3xl bg-[var(--surface)] p-5">
                <h3 className="font-bold">听力理解：这句话是什么意思？</h3>
                <div className="mt-3 space-y-2.5">
                  {listenOptions.map((opt, i) => {
                    const isCorrect = opt === target.translation;
                    const chosen = listenChoice === i;
                    return (
                      <button key={i} type="button" disabled={listenChecked} onClick={() => setListenChoice(i)}
                        className={`w-full rounded-2xl border px-4 py-3.5 text-left ${listenChecked && isCorrect ? "border-[var(--accent)] bg-[var(--surface2)]" : chosen ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                        {opt}{listenChecked && isCorrect ? " ✓" : listenChecked && chosen ? " ✗" : ""}
                      </button>
                    );
                  })}
                </div>
                {!listenChecked ? (
                  <button type="button" onClick={checkListening} className="mt-4 w-full rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">检查答案</button>
                ) : (
                  <div className="mt-4 space-y-2">
                    <p className="font-en text-lg">{target.sentence}</p>
                    <p className="text-sm text-[var(--dim)]">{target.translation} · {target.tip}</p>
                  </div>
                )}
                <div className="mt-6 border-t border-[var(--border)] pt-5">
                  <h3 className="font-bold">听写挑战</h3>
                  <p className="mt-1 text-sm text-[var(--dim)]">把听到的英文原句写下来，再评分。</p>
                  <label htmlFor="dictation" className="sr-only">听写输入</label>
                  <textarea id="dictation" value={dictation} onChange={(e) => setDictation(e.target.value)} rows={2}
                    placeholder="Type what you hear…" className="font-en mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
                  <button type="button" onClick={checkDictation} className="mt-3 w-full rounded-2xl bg-[var(--surface2)] py-3.5 font-semibold">听写评分</button>
                  {dictScore !== null && (
                    <div className="mt-3 flex items-center gap-3">{scoreBadge(dictScore)}
                      <span className="font-en text-sm">{target.sentence}</span>
                    </div>
                  )}
                </div>
              </section>
            )}

            {mode === "口语" && (
              <section className="rounded-3xl bg-[var(--surface)] p-5">
                <h3 className="font-bold">开口说</h3>
                <p className="mt-1 text-[var(--dim)]">{target.prompt ?? `围绕「${target.title}」用英语说一两句，尽量用上关键词。`}</p>
                <button type="button" onClick={() => listening ? recogRef.current?.stop() : startRecognize(setSpeakAnswer)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-semibold" style={{ background: listening ? "var(--rose)" : "var(--amber)", color: listening ? "#fff" : "#2a1a00" }}>
                  {listening ? <MicOff size={18} /> : <Mic size={18} />}{listening ? "停止识别" : "开始说话"}
                </button>
                {recogError && <p className="mt-3 text-sm" style={{ color: "var(--rose)" }}>{recogError}</p>}
                <label htmlFor="speakAnswer" className="mt-4 block text-sm font-medium">你的回答（识别结果，可修改）</label>
                <textarea id="speakAnswer" value={speakAnswer} onChange={(e) => setSpeakAnswer(e.target.value)} rows={3}
                  placeholder="Say something in English…" className="font-en mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
                <button type="button" onClick={checkSpeaking} className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)]">提交并看参考句</button>
                {speakScore !== null && showModel && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center gap-3">{scoreBadge(speakScore)}
                      <span className="text-sm text-[var(--dim)]">按表达长度与关键词覆盖估算，参考句如下，点朗读跟读一遍。</span>
                    </div>
                    <p className="font-en text-lg">{target.sentence}</p>
                    <p className="text-sm text-[var(--dim)]">{target.translation}</p>
                  </div>
                )}
              </section>
            )}

            <section className="rounded-3xl bg-[var(--surface)] p-5">
              <h3 className="inline-flex items-center gap-2 font-bold"><Sparkles size={18} className="text-[var(--accent)]" /> AI 生成新练习句</h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {TOPICS.map((t) => (
                  <button key={t} type="button" onClick={() => setAiTopic(t)} aria-pressed={aiTopic === t}
                    className={`rounded-full px-3.5 py-2 text-sm ${aiTopic === t ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{t}</button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                {LEVELS.map((l) => (
                  <button key={l} type="button" onClick={() => setAiLevel(l)} aria-pressed={aiLevel === l}
                    className={`flex-1 rounded-xl py-2.5 text-sm font-medium ${aiLevel === l ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface2)]"}`}>{l}</button>
                ))}
              </div>
              <button type="button" disabled={genAI.isPending} onClick={() => genAI.mutate()}
                className="mt-4 w-full rounded-2xl bg-[var(--navy)] py-3.5 font-semibold text-white disabled:opacity-50">
                {genAI.isPending ? "生成中…" : `生成一句 ${aiLevel} · ${aiTopic}`}
              </button>
              {aiResult && (
                <div className="mt-4 rounded-2xl bg-[var(--surface2)] p-4">
                  <p className="font-en text-lg leading-snug">{aiResult.sentence}</p>
                  <p className="mt-1 text-sm">{aiResult.translation}</p>
                  <p className="mt-1 text-sm text-[var(--dim)]">{aiResult.tip}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {aiResult.keywords.map((k) => <span key={k} className="rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs">{k}</span>)}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => play(aiResult.sentence)} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--surface)] py-2.5 text-sm font-medium"><Volume2 size={16} /> 朗读</button>
                    <button type="button" onClick={() => pickTarget({ title: `AI · ${aiTopic}`, sentence: aiResult.sentence, translation: aiResult.translation, tip: aiResult.tip, level: aiLevel, keywords: aiResult.keywords }, "跟读")}
                      className="flex-1 rounded-xl bg-[var(--accent)] py-2.5 text-sm font-semibold text-[var(--on-accent)]">跟读这句</button>
                    <button type="button" onClick={() => addCustom.mutate({ sentence: aiResult.sentence, translation: aiResult.translation, level: aiLevel, topic: `AI · ${aiTopic}` })}
                      className="flex-1 rounded-xl bg-[var(--surface)] py-2.5 text-sm font-medium">保存</button>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-3xl bg-[var(--surface)] p-5">
              <h3 className="font-bold">我的自选句</h3>
              <p className="mt-1 text-sm text-[var(--dim)]">把想练的英文句加进来，随时朗读跟读。带「示例」标记的可一键清空。</p>
              <label htmlFor="customSentence" className="mt-3 block text-sm font-medium">英文句</label>
              <input id="customSentence" {...FIELDS.addCustom.sentence} value={customSentence} onChange={(e) => setCustomSentence(e.target.value)}
                placeholder="e.g. Practice makes perfect." className="font-en mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
              <label htmlFor="customTrans" className="mt-3 block text-sm font-medium">中文翻译（可留空）</label>
              <input id="customTrans" {...FIELDS.addCustom.translation} value={customTrans} onChange={(e) => setCustomTrans(e.target.value)}
                placeholder="熟能生巧" className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5" />
              <button type="button" disabled={!customSentence.trim() || addCustom.isPending}
                onClick={() => addCustom.mutate({ sentence: customSentence.trim(), translation: customTrans.trim(), level: myLevel, topic: "自选" })}
                className="mt-3 w-full rounded-2xl bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50">加入自选句</button>
              <ul className="mt-4 space-y-2">
                {(data?.custom ?? []).map((c) => (
                  <li key={c.id} className="flex items-center gap-2 rounded-2xl bg-[var(--surface2)] px-4 py-3">
                    <button type="button" className="flex-1 text-left" onClick={() => pickTarget({ title: c.topic, sentence: c.sentence, translation: c.translation, tip: "注意连读与句子重音，先慢速听一遍。", level: (LEVELS.includes(c.level as Level) ? c.level : "A2") as Level, keywords: [] }, "跟读")}>
                      <span className="font-en block leading-snug">{c.sentence}</span>
                      <span className="text-sm text-[var(--dim)]">{c.translation} · {c.level} · {c.topic}{c.isExample ? " · 示例" : ""}</span>
                    </button>
                    <button type="button" aria-label={`朗读 ${c.sentence}`} onClick={() => play(c.sentence)} className="rounded-full bg-[var(--surface)] p-2.5"><Volume2 size={16} /></button>
                    <button type="button" aria-label={`删除 ${c.sentence}`} onClick={() => deleteCustom.mutate(c.id)} className="rounded-full bg-[var(--surface)] p-2.5 text-[var(--rose)]"><Trash2 size={16} /></button>
                  </li>
                ))}
                {(data?.custom.length ?? 0) === 0 && <li className="py-3 text-center text-sm text-[var(--dim)]">还没有自选句，添加第一句吧。</li>}
              </ul>
            </section>
          </div>
        )}

        {tab === "mistakes" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold">错题本</h2>
              {hasExamples && (
                <button type="button" onClick={() => clearExamples.mutate()} className="rounded-full bg-[var(--surface)] px-4 py-2 text-sm font-medium">清空示例</button>
              )}
            </div>
            <div className="flex gap-2">
              {(["待复习", "已掌握", "全部"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setMistakeFilter(f)} aria-pressed={mistakeFilter === f}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${mistakeFilter === f ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
                  {f}（{(data?.mistakes ?? []).filter((m) => f === "全部" || (f === "已掌握") === m.mastered).length}）
                </button>
              ))}
            </div>
            <ul className="space-y-3">
              {(data?.mistakes ?? [])
                .filter((m) => mistakeFilter === "全部" || (mistakeFilter === "已掌握") === m.mastered)
                .map((m) => (
                  <li key={m.id} className="rounded-3xl bg-[var(--surface)] p-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-[var(--surface2)] px-2 py-1 font-bold">{m.level}</span>
                      <span className="rounded-md bg-[var(--surface2)] px-2 py-1">{m.source}</span>
                      {m.isExample && <span className="rounded-md px-2 py-1 font-medium text-[#2a1a00]" style={{ background: "var(--amber)" }}>示例</span>}
                      {m.mastered && <span className="rounded-md bg-[var(--accent)] px-2 py-1 font-medium text-[var(--on-accent)]">已掌握</span>}
                      <span className="ml-auto text-[var(--dim)]">{new Date(m.createdAt).toLocaleDateString("zh-CN")}</span>
                    </div>
                    <p className="mt-3 font-medium leading-relaxed">{m.question}</p>
                    <p className="mt-2 text-sm">正确答案：<span className="font-semibold text-[var(--accent)]">{m.correctAnswer}</span></p>
                    {m.userAnswer && <p className="mt-1 text-sm text-[var(--dim)]">你的答案：{m.userAnswer}</p>}
                    {m.explanation && <p className="mt-2 rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm">{m.explanation}</p>}
                    <div className="mt-3 flex gap-2">
                      {/[a-zA-Z]{3,}/.test(m.correctAnswer) && (
                        <button type="button" onClick={() => play(m.correctAnswer)} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-medium"><Volume2 size={15} /> 朗读正确答案</button>
                      )}
                      <button type="button" onClick={() => toggleMastered.mutate({ id: m.id, mastered: !m.mastered })}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface2)] px-4 py-2 text-sm font-medium">
                        <Check size={15} />{m.mastered ? "取消掌握" : "标记已掌握"}
                      </button>
                      <button type="button" aria-label="删除这道错题" onClick={() => deleteMistake.mutate(m.id)} className="ml-auto rounded-full bg-[var(--surface2)] p-2.5 text-[var(--rose)]"><Trash2 size={15} /></button>
                    </div>
                  </li>
                ))}
              {(data?.mistakes ?? []).filter((m) => mistakeFilter === "全部" || (mistakeFilter === "已掌握") === m.mastered).length === 0 && (
                <li className="rounded-3xl bg-[var(--surface)] p-8 text-center text-[var(--dim)]">
                  {mistakeFilter === "待复习" ? "没有待复习的错题，太棒了。去测评或练习，错题会自动收进来。" : "这里还没有错题。"}
                </li>
              )}
            </ul>
          </div>
        )}

        {tab === "me" && (
          <div className="space-y-5">
            <section className="rounded-3xl p-6 text-white" style={{ background: "var(--navy)" }}>
              <div className="flex items-center gap-4">
                <span className="rounded-2xl bg-white/10 p-3.5"><UserRound size={28} /></span>
                <div>
                  <p className="text-lg font-bold">{profile?.nickname || "英语学习者"}</p>
                  <p className="text-sm text-white/65">
                    {profile ? `${profile.goal} · 每天 ${profile.dailyMinutes} 分钟 · ${profile.accent === "en-GB" ? "英音" : "美音"}` : "尚未填写档案"}
                  </p>
                </div>
                <div className="ml-auto text-center">
                  <p className="text-3xl font-bold" style={{ color: "var(--teal)" }}>{myLevel}</p>
                  <p className="text-xs text-white/60">{LEVEL_INFO[myLevel].name}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center text-sm">
                <div className="rounded-xl bg-white/10 py-2.5"><p className="font-bold">{stats.todayCount}</p><p className="text-xs text-white/60">今日</p></div>
                <div className="rounded-xl bg-white/10 py-2.5"><p className="font-bold">{stats.total}</p><p className="text-xs text-white/60">累计</p></div>
                <div className="rounded-xl bg-white/10 py-2.5"><p className="font-bold">{stats.total ? stats.avg : "—"}</p><p className="text-xs text-white/60">平均分</p></div>
                <div className="rounded-xl bg-white/10 py-2.5"><p className="font-bold">{stats.streak}</p><p className="text-xs text-white/60">连续天</p></div>
              </div>
            </section>

            <section className="rounded-3xl bg-[var(--surface)] p-5">
              <h3 className="mb-4 font-bold">{profile ? "修改学习档案" : "填写学习档案"}</h3>
              {profileForm}
            </section>

            <section className="rounded-3xl bg-[var(--surface)] p-5">
              <h3 className="mb-3 inline-flex items-center gap-2 font-bold"><ClipboardList size={18} /> 练习记录</h3>
              {(data?.logs ?? []).filter((l) => !l.isExample).length === 0 ? (
                <p className="text-sm text-[var(--dim)]">还没有练习记录。去跟读一句，成绩会出现在这里。</p>
              ) : (
                <ul className="space-y-2.5">
                  {(data?.logs ?? []).filter((l) => !l.isExample).slice(0, 30).map((l) => (
                    <li key={l.id} className="flex items-center gap-3 text-sm">
                      <span className="rounded-md bg-[var(--surface2)] px-2 py-1 text-xs font-medium">{l.kind}</span>
                      <span className="flex-1 truncate">{l.title}<span className="text-[var(--dim)]"> · {l.level} · {new Date(l.createdAt).toLocaleDateString("zh-CN")}</span></span>
                      {scoreBadge(l.score)}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-3xl bg-[var(--surface)] p-5">
              <h3 className="font-bold">数据管理</h3>
              <p className="mt-1 text-sm text-[var(--dim)]">示例数据与你的记录分开标记，清空示例不会影响你的进度。</p>
              <div className="mt-4 flex flex-col gap-2.5">
                <button type="button" disabled={!hasExamples || clearExamples.isPending} onClick={() => clearExamples.mutate()}
                  className="rounded-2xl bg-[var(--surface2)] py-3 font-medium disabled:opacity-40">清空示例数据</button>
                {!confirmReset ? (
                  <button type="button" onClick={() => setConfirmReset(true)} className="rounded-2xl py-3 font-medium text-white" style={{ background: "var(--rose)" }}>清空全部数据</button>
                ) : (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { resetAll.mutate(); setConfirmReset(false); }} className="flex-1 rounded-2xl py-3 font-semibold text-white" style={{ background: "var(--rose)" }}>确认清空，无法恢复</button>
                    <button type="button" onClick={() => setConfirmReset(false)} className="flex-1 rounded-2xl bg-[var(--surface2)] py-3 font-medium">取消</button>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-10 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur" aria-label="主导航">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {([
            { key: "home", label: "首页", icon: Home },
            { key: "test", label: "测评", icon: GraduationCap },
            { key: "practice", label: "练习", icon: Mic },
            { key: "mistakes", label: "错题", icon: BookOpenCheck },
            { key: "me", label: "我的", icon: UserRound },
          ] as const).map(({ key, label, icon: Icon }) => (
            <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${tab === key ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}>
              <Icon size={22} />
              {label}
              {key === "mistakes" && pendingMistakes > 0 && (
                <span className="absolute right-[calc(50%-20px)] top-1 rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: "var(--rose)" }}>{pendingMistakes}</span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
