import { describe, expect, it } from 'vitest';
import { listeningMistakes, listeningTodaySummary } from '@/domain/listening';
import { firstPackWithMistakes, needsOfflineAudio, type ListeningDownloadStatus, type ListeningPack } from '@/domain/listening-packs';
import type { ListeningKey, ListeningQuestion, ListeningSession } from '@/domain/schema';

const question = (n: number, correct: ListeningKey = 'A'): ListeningQuestion => ({
  id: `L2-${String(n).padStart(3, '0')}`, version: 1, status: 'approved', prompt: `Q${n}`,
  options: { A: 'a', B: 'b', C: 'c' }, correct_key: correct, explanation_zh: '解析', explanation_en: 'why', tag: '資訊問答',
});
const qs = [1, 2, 3, 4].map(n => question(n));

let serial = 0;
function session(answers: [number, ListeningKey, string][], opts: Partial<ListeningSession> = {}): ListeningSession {
  const at = '2026-11-28T01:00:00.000Z';
  return {
    id: `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}`, created_at: at, updated_at: at,
    mode: 'answer', minutes: 5, status: 'completed', revision: 0, question_snapshot: qs, position: qs.length, audio_position: 0,
    answers: answers.map(([n, selected, answered_at]) => ({ question_id: qs[n - 1].id, selected, answered_at })),
    ...opts,
  };
}

describe('今日頁聽力摘要', () => {
  it('只計今日（台北日界線）作答；跨日前一秒不算', () => {
    const s = session([
      [1, 'A', '2026-11-27T15:59:59.000Z'], // 台北 11-27 23:59:59
      [2, 'A', '2026-11-27T16:00:00.000Z'], // 台北 11-28 00:00
      [3, 'B', '2026-11-28T02:00:00.000Z'],
    ]);
    expect(listeningTodaySummary([s], '2026-11-28')).toMatchObject({ answered: 2, correct: 1, inProgress: null });
  });

  it('連續收聽不計作答，也不算錯題', () => {
    const listen = session([], { mode: 'listen', status: 'in_progress', position: 1 });
    const summary = listeningTodaySummary([listen], '2026-11-28');
    expect(summary).toMatchObject({ answered: 0, correct: 0, mistakes: 0 });
    expect(summary.inProgress).toEqual({ mode: 'listen', position: 1, total: 4 });
  });

  it('回報進行中的練習進度', () => {
    const active = session([[1, 'A', '2026-11-28T01:00:00.000Z']], { status: 'in_progress', position: 1 });
    expect(listeningTodaySummary([active], '2026-11-28').inProgress).toEqual({ mode: 'answer', position: 1, total: 4 });
  });

  it('錯題數與聽力頁一致：以最近一次作答為準', () => {
    const first = session([[1, 'B', '2026-11-27T01:00:00.000Z'], [2, 'C', '2026-11-27T01:00:00.000Z']]);
    const retry = session([[1, 'A', '2026-11-28T01:00:00.000Z']]);
    const summary = listeningTodaySummary([first, retry], '2026-11-28');
    expect(summary.mistakes).toBe(listeningMistakes([first, retry]).size);
    expect(summary.mistakes).toBe(1);
  });
});

describe('題包挑選與離線提醒', () => {
  const file = { path: 'x.mp3', bytes: 1, sha256: 'x' };
  const pack = (id: string, nums: number[]): ListeningPack => ({
    id, version: 1, title: id, description: '', question_ids: nums.map(n => qs[n - 1].id),
    questions: nums.map(n => ({ id: qs[n - 1].id, version: 1, file })), playlists: [], files: [file],
  });

  it('預選第一個含錯題的題包；沒有錯題時回傳 null', () => {
    const packs = [pack('p1', [1, 2]), pack('p2', [3, 4])];
    expect(firstPackWithMistakes(packs, qs, new Set([qs[3].id]))?.id).toBe('p2');
    expect(firstPackWithMistakes(packs, qs, new Set())).toBeNull();
  });

  it('可保存但沒有任何一包完整下載時才提醒', () => {
    const st = (ready: boolean, available = true, count = 0): ListeningDownloadStatus => ({ ready, available, count, total: 2, bytes: 0 });
    expect(needsOfflineAudio([st(false), st(false, true, 1)])).toBe(true);
    expect(needsOfflineAudio([st(false), st(true)])).toBe(false);
    expect(needsOfflineAudio([st(false, false), st(false, false)])).toBe(false);
  });
});
