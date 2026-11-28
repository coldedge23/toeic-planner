import { addDays, toTaipeiDate, weekdayOf } from "./dates";
import type { Attempt, ListeningSession, Session } from "./schema";

/** 每週題數少於此值時不顯示正確率。 */
export const TREND_MIN_QUESTIONS = 10;
export const TREND_WEEKS = 8;

export interface TrendScore {
  total: number;
  correct: number;
  /** 題數不足 TREND_MIN_QUESTIONS 時為 null */
  accuracy: number | null;
}

export interface WeeklyTrend {
  /** 週一（台北） */
  start: string;
  /** 週日（台北） */
  end: string;
  reading: TrendScore;
  listening: TrendScore;
  vocabularyReviews: number;
}

/** 該日所在週的週一（YYYY-MM-DD）。 */
export function weekStart(date: string): string {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

function score(total: number, correct: number): TrendScore {
  return { total, correct, accuracy: total >= TREND_MIN_QUESTIONS ? correct / total : null };
}

/**
 * 最近 weeks 週（含本週，舊到新）的閱讀、聽力與單字練習量。
 * - 閱讀：已交卷測驗的作答紀錄（含錯題重考），依交卷時間分週
 * - 聽力：只算搭車作答模式，依每題作答時間分週；連續收聽不計
 * - 單字：每次複習算一次，依複習日期分週
 */
export function weeklyTrends(
  input: {
    reading: readonly { session: Session; attempts: readonly Attempt[] }[];
    listening: readonly ListeningSession[];
    vocabularyReviewDates: readonly string[];
  },
  today: string,
  weeks = TREND_WEEKS,
): WeeklyTrend[] {
  const current = weekStart(today);
  const starts = Array.from({ length: weeks }, (_, i) => addDays(current, (i - weeks + 1) * 7));
  const acc = new Map(starts.map((s) => [s, { rt: 0, rc: 0, lt: 0, lc: 0, v: 0 }]));
  const bucket = (date: string) => (date > today ? undefined : acc.get(weekStart(date)));

  for (const { session, attempts } of input.reading) {
    if (session.status !== "submitted") continue;
    for (const a of attempts) {
      if (a.session_id !== session.id) continue;
      const b = bucket(toTaipeiDate(new Date(a.submitted_at)));
      if (!b) continue;
      b.rt++;
      if (a.is_correct) b.rc++;
    }
  }
  for (const s of input.listening) {
    if (s.mode !== "answer") continue;
    for (const a of s.answers) {
      const q = s.question_snapshot.find((q) => q.id === a.question_id);
      const b = q && bucket(toTaipeiDate(new Date(a.answered_at)));
      if (!b) continue;
      b.lt++;
      if (a.selected === q.correct_key) b.lc++;
    }
  }
  for (const date of input.vocabularyReviewDates) {
    const b = bucket(date);
    if (b) b.v++;
  }

  return starts.map((start) => {
    const b = acc.get(start)!;
    return { start, end: addDays(start, 6), reading: score(b.rt, b.rc), listening: score(b.lt, b.lc), vocabularyReviews: b.v };
  });
}
