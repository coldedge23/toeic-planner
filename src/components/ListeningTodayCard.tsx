import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { repos } from "@/storage";
import { useTaipeiToday } from "@/hooks/useTaipeiToday";
import { listeningTodaySummary } from "@/domain/listening";
import { listeningPackKey, needsOfflineAudio } from "@/domain/listening-packs";

/** 今日頁的通勤聽力卡片：未完成練習、今日作答、錯題與離線音訊提醒。 */
export function ListeningTodayCard() {
  const today = useTaipeiToday();
  const sessions = useLiveQuery(() => repos.listening.list(), []);
  const [offlineMissing, setOfflineMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const packs = await repos.listening.packs();
      const statuses = await Promise.all([
        ...packs.map((p) => repos.listening.audio.status(listeningPackKey(p))),
        repos.listening.audio.legacyStatus(),
      ]);
      if (alive) setOfflineMissing(needsOfflineAudio(statuses));
    })().catch((err) => console.error("無法檢查離線音訊", err));
    return () => { alive = false; };
  }, []);

  const summary = sessions ? listeningTodaySummary(sessions, today) : null;
  const active = summary?.inProgress ?? null;

  return (
    <section className="card">
      <h2>通勤聽力</h2>
      {summary === null ? (
        <p className="loading">讀取聽力紀錄…</p>
      ) : (
        <>
          <p className="card-desc num">
            {active
              ? active.mode === "answer"
                ? `上次練到第 ${Math.min(active.position + 1, active.total)}／${active.total} 題（搭車作答）。`
                : `上次的連續收聽還沒結束（${active.total} 題）。`
              : summary.answered > 0
                ? `今日已作答 ${summary.answered} 題・答對 ${summary.correct} 題。`
                : "今天還沒練聽力。用 5／10／15 分鐘練習 Part 2；搭車作答或連續收聽。"}
            {summary.mistakes > 0 && ` 聽力錯題 ${summary.mistakes} 題。`}
          </p>
          <div className="actions">
            <Link className="btn btn-primary" to="/listening">
              {active ? "繼續上次聽力" : "開始聽力練習"}
            </Link>
            {!active && summary.mistakes > 0 && (
              <Link className="btn" to="/listening?source=mistakes">練習聽力錯題</Link>
            )}
            {offlineMissing && <Link className="btn" to="/listening">下載題包</Link>}
          </div>
          {offlineMissing && (
            <p className="field-hint">尚未下載離線音訊，開車或沒有網路時無法播放。出門前請先下載題包。</p>
          )}
        </>
      )}
    </section>
  );
}
