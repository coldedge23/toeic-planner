import { addDays, toTaipeiDate } from "./dates";
import { activeElapsedMs } from "./exam-engine";
import { READING_PARTS, type ReadingPart, type Session } from "./schema";

/** 每題估算秒數；是練習量估算，不是官方配速。 */
export const PACE_BENCHMARK_SECONDS: Record<ReadingPart, number> = { 5: 45, 6: 60, 7: 90 };
/** 實際用時超過估算 10% 以上標示「偏慢」。 */
export const PACE_SLOW_RATIO = 1.1;
/** 題數少於此值時只顯示數字，不判讀快慢。 */
export const PACE_MIN_QUESTIONS = 10;

export type PaceStatus = "insufficient" | "slow" | "ok";

export interface PaceSummary {
  /** 實際作答時間（已扣除暫停） */
  totalMs: number;
  /** 本場題數（含未作答） */
  count: number;
  /** 依各題 Part 加總的估算時間 */
  benchmarkMs: number;
  secondsPerQuestion: number;
  benchmarkSecondsPerQuestion: number;
  /** 實際 ÷ 估算 − 1；正值代表比估算慢 */
  deltaRatio: number;
  status: PaceStatus;
}

function summarize(totalMs: number, count: number, benchmarkMs: number, minCount: number): PaceSummary | null {
  if (count === 0 || benchmarkMs === 0 || totalMs <= 0) return null;
  const ratio = totalMs / benchmarkMs;
  return {
    totalMs,
    count,
    benchmarkMs,
    secondsPerQuestion: totalMs / 1000 / count,
    benchmarkSecondsPerQuestion: benchmarkMs / 1000 / count,
    deltaRatio: ratio - 1,
    status: count < minCount ? "insufficient" : ratio > PACE_SLOW_RATIO ? "slow" : "ok",
  };
}

function readingParts(session: Session): ReadingPart[] {
  return session.question_snapshot
    .map(({ question }) => question.part)
    .filter((p): p is ReadingPart => (READING_PARTS as readonly number[]).includes(p));
}

/** 單場已交卷測驗的整體速度；混合 Part 時估算時間依各題 Part 加總。單場不設最低題數。 */
export function sessionPace(session: Session): PaceSummary | null {
  if (session.status !== "submitted" || !session.submitted_at) return null;
  const parts = readingParts(session);
  const benchmarkMs = parts.reduce((sum, p) => sum + PACE_BENCHMARK_SECONDS[p] * 1000, 0);
  return summarize(activeElapsedMs(session, new Date(session.submitted_at)), parts.length, benchmarkMs, 1);
}

export interface PaceMetric {
  /** null = 全部場次（含混合 Part） */
  part: ReadingPart | null;
  sessions: number;
  summary: PaceSummary | null;
}

/**
 * 期間內的答題速度。單一 Part 統計只採計「整場都是該 Part」的場次，
 * 因為混合場次的時間無法準確拆到各 Part。
 */
export function analyzePace(sessions: readonly Session[], today: string, range: "30" | "all"): PaceMetric[] {
  const start = range === "30" ? addDays(today, -29) : null;
  const acc = new Map<ReadingPart | null, { sessions: number; totalMs: number; count: number; benchmarkMs: number }>();
  const add = (key: ReadingPart | null, s: PaceSummary) => {
    const b = acc.get(key) ?? { sessions: 0, totalMs: 0, count: 0, benchmarkMs: 0 };
    b.sessions++; b.totalMs += s.totalMs; b.count += s.count; b.benchmarkMs += s.benchmarkMs;
    acc.set(key, b);
  };
  for (const session of sessions) {
    const pace = sessionPace(session);
    if (!pace) continue;
    const date = toTaipeiDate(new Date(session.submitted_at!));
    if (date > today || (start && date < start)) continue;
    add(null, pace);
    const parts = new Set(readingParts(session));
    if (parts.size === 1) add([...parts][0], pace);
  }
  return [...READING_PARTS, null].map((part) => {
    const b = acc.get(part);
    return {
      part,
      sessions: b?.sessions ?? 0,
      summary: b ? summarize(b.totalMs, b.count, b.benchmarkMs, PACE_MIN_QUESTIONS) : null,
    };
  });
}

/** 例：「52 秒」；不足 1 秒顯示「1 秒」 */
export function formatSeconds(seconds: number): string {
  return `${Math.max(1, Math.round(seconds))} 秒`;
}

/** 例：「慢 25.0%」「快 8.3%」「與估算相同」 */
export function formatPaceDelta(deltaRatio: number): string {
  const pct = Math.abs(deltaRatio * 100);
  if (pct < 0.05) return "與估算相同";
  return `${deltaRatio > 0 ? "慢" : "快"} ${pct.toFixed(1)}%`;
}
