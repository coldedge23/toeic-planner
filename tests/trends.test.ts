import { describe, expect, it } from "vitest";
import { weekStart, weeklyTrends } from "@/domain/trends";
import type { Attempt, ListeningKey, ListeningQuestion, ListeningSession, Session } from "@/domain/schema";

let serial = 0;
const uid = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;

function reading(times: string[], correctCount: number, status: Session["status"] = "submitted") {
  const session = { id: uid(), status } as Session;
  const attempts = times.map((t, i) => ({
    id: uid(), session_id: session.id, question_id: uid(), is_correct: i < correctCount, submitted_at: t,
  }) as Attempt);
  return { session, attempts };
}

const lq = (n: number): ListeningQuestion => ({
  id: `L2-${String(n).padStart(3, "0")}`, version: 1, status: "approved", prompt: "p",
  options: { A: "a", B: "b", C: "c" }, correct_key: "A", explanation_zh: "z", explanation_en: "e", tag: "t",
});
function listening(mode: "answer" | "listen", answers: [ListeningKey, string][]): ListeningSession {
  const qs = answers.map((_, i) => lq(i + 1));
  return {
    id: uid(), created_at: "x", updated_at: "x", mode, minutes: 15, status: "completed", revision: 0,
    question_snapshot: qs, position: qs.length, audio_position: 0,
    answers: mode === "answer" ? answers.map(([selected, at], i) => ({ question_id: qs[i].id, selected, answered_at: at })) : [],
  };
}

// 2026-11-28 為週六，本週一為 11-23
const TODAY = "2026-11-28";

describe("每週趨勢", () => {
  it("以週一為一週開始", () => {
    expect(weekStart("2026-11-23")).toBe("2026-11-23");
    expect(weekStart("2026-11-29")).toBe("2026-11-23");
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
  });

  it("回傳 8 週、舊到新，空週為 0 且正確率為 null", () => {
    const rows = weeklyTrends({ reading: [], listening: [], vocabularyReviewDates: [] }, TODAY);
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ start: "2026-10-05", end: "2026-10-11" });
    expect(rows[7]).toMatchObject({ start: "2026-11-23", end: "2026-11-29", vocabularyReviews: 0 });
    expect(rows[7].reading).toEqual({ total: 0, correct: 0, accuracy: null });
  });

  it("台北週一 00:00 跨週；題數 10 題才顯示正確率", () => {
    // UTC 11-22 15:59:59 = 台北週日 23:59:59（上週）；UTC 11-22 16:00 = 台北週一 00:00（本週）
    const lastWeek = reading(Array(9).fill("2026-11-22T15:59:59.000Z"), 9);
    const thisWeek = reading(Array(10).fill("2026-11-22T16:00:00.000Z"), 7);
    const rows = weeklyTrends({ reading: [lastWeek, thisWeek], listening: [], vocabularyReviewDates: [] }, TODAY);
    expect(rows[6].reading).toEqual({ total: 9, correct: 9, accuracy: null });
    expect(rows[7].reading).toEqual({ total: 10, correct: 7, accuracy: 0.7 });
  });

  it("排除未交卷測驗與 8 週以前的紀錄", () => {
    const old = reading(Array(10).fill("2026-10-04T02:00:00.000Z"), 10);
    const draft = reading(Array(10).fill("2026-11-24T02:00:00.000Z"), 10, "in_progress");
    const rows = weeklyTrends({ reading: [old, draft], listening: [], vocabularyReviewDates: [] }, TODAY);
    expect(rows.every((r) => r.reading.total === 0)).toBe(true);
  });

  it("聽力只算搭車作答，連續收聽不計；單字每次複習算一次", () => {
    const answers: [ListeningKey, string][] = Array.from({ length: 10 }, (_, i) => [i < 8 ? "A" : "B", "2026-11-24T01:00:00.000Z"]);
    const rows = weeklyTrends({
      reading: [],
      listening: [listening("answer", answers), listening("listen", answers)],
      vocabularyReviewDates: ["2026-11-23", "2026-11-23", "2026-11-16", "2026-12-01"],
    }, TODAY);
    expect(rows[7].listening).toEqual({ total: 10, correct: 8, accuracy: 0.8 });
    expect(rows[7].vocabularyReviews).toBe(2);
    expect(rows[6].vocabularyReviews).toBe(1);
  });
});
