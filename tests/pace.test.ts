import { describe, expect, it } from "vitest";
import { analyzePace, formatPaceDelta, sessionPace } from "@/domain/pace";
import { buildSession } from "@/domain/exam-engine";
import { demoQuestions } from "@/fixtures/demo-bank";
import type { ReadingPart, Session } from "@/domain/schema";

let serial = 0;
const id = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, "0")}`;

/** parts 依序指定每題的 Part；seconds 為實際作答秒數（不含暫停）。 */
function session(parts: ReadingPart[], seconds: number, submittedAt = "2026-11-27T02:00:00.000Z", pausedMs = 0): Session {
  const base = demoQuestions.slice(0, parts.length).map((q, i) => ({ question: { ...q, part: parts[i] }, group: null }));
  const end = Date.parse(submittedAt);
  const started = new Date(end - seconds * 1000 - pausedMs);
  const built = buildSession({ source: "bank", parts: [...new Set(parts)], count: parts.length, secondsPerQuestion: null }, base, started, id);
  return { ...built, status: "submitted", submitted_at: submittedAt, paused_ms: pausedMs };
}

describe("答題速度", () => {
  it("單場速度扣除暫停時間，混合 Part 依各題估算加總", () => {
    const pace = sessionPace(session([5, 5, 7], 270, undefined, 60_000))!;
    // 估算 45+45+90 = 180 秒；實際 270 秒
    expect(pace.count).toBe(3);
    expect(pace.secondsPerQuestion).toBe(90);
    expect(pace.benchmarkSecondsPerQuestion).toBe(60);
    expect(pace.deltaRatio).toBeCloseTo(0.5);
    expect(pace.status).toBe("slow");
  });

  it("剛好慢 10% 不標示偏慢，超過才標示", () => {
    const parts = Array<ReadingPart>(10).fill(5);
    expect(sessionPace(session(parts, 495))!.status).toBe("ok");
    expect(sessionPace(session(parts, 496))!.status).toBe("slow");
  });

  it("未交卷或用時為 0 不計算", () => {
    expect(sessionPace({ ...session([5], 30), status: "in_progress", submitted_at: null })).toBeNull();
    expect(sessionPace(session([5], 0))).toBeNull();
  });

  it("各 Part 只採計單一 Part 場次；全部場次含混合；題數不足不判讀", () => {
    const p5 = session(Array<ReadingPart>(10).fill(5), 600);
    const mixed = session([5, 7], 200);
    const p7 = session([7, 7], 180);
    const metrics = analyzePace([p5, mixed, p7], "2026-11-27", "all");
    const part5 = metrics.find((m) => m.part === 5)!;
    expect(part5.sessions).toBe(1);
    expect(part5.summary).toMatchObject({ count: 10, secondsPerQuestion: 60, status: "slow" });
    expect(metrics.find((m) => m.part === 6)).toMatchObject({ sessions: 0, summary: null });
    expect(metrics.find((m) => m.part === 7)!.summary!.status).toBe("insufficient");
    const all = metrics.find((m) => m.part === null)!;
    expect(all.sessions).toBe(3);
    expect(all.summary!.count).toBe(14);
  });

  it("最近 30 天以台北日界線計算，排除未來紀錄", () => {
    const before = session([5], 40, "2026-10-28T15:59:59.000Z");
    const boundary = session([5], 40, "2026-10-28T16:00:00.000Z");
    const future = session([5], 40, "2026-11-27T16:00:00.000Z");
    const all = (range: "30" | "all") => analyzePace([before, boundary, future], "2026-11-27", range).find((m) => m.part === null)!.sessions;
    expect(all("30")).toBe(1);
    expect(all("all")).toBe(2);
  });

  it("差距文字保留一位小數", () => {
    expect(formatPaceDelta(0.25)).toBe("慢 25.0%");
    expect(formatPaceDelta(-0.0833)).toBe("快 8.3%");
    expect(formatPaceDelta(0)).toBe("與估算相同");
  });
});
