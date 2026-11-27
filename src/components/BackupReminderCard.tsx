import { useState } from "react";
import { Link } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { repos } from "@/storage";
import { useTaipeiToday } from "@/hooks/useTaipeiToday";
import { backupReminder, BACKUP_REMINDER_DAYS } from "@/domain/backup-reminder";
import { downloadBackup } from "./BackupCard";

/** 有學習紀錄、且從未備份或距上次備份滿 7 天時，在今日頁提醒。 */
export function BackupReminderCard() {
  const today = useTaipeiToday();
  const hasStudyData = useLiveQuery(() => repos.backups.hasStudyData(), []);
  const [lastBackup, setLastBackup] = useState(() => repos.backups.lastBackupAt());
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (hasStudyData === undefined) return null;
  const reminder = backupReminder(lastBackup, hasStudyData, today);
  if (!reminder.show && message?.kind !== "ok") return null;

  const onBackup = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await downloadBackup();
      setLastBackup(repos.backups.lastBackupAt());
      setMessage({ kind: "ok", text: "已匯出備份檔，請確認檔案已存到雲端硬碟或電腦。" });
    } catch (err) {
      console.error(err);
      setMessage({ kind: "err", text: "匯出失敗，請再試一次，或到設定頁匯出。" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card card-emphasis" aria-labelledby="backup-reminder-title">
      <h2 id="backup-reminder-title">備份提醒</h2>
      <p className="card-desc num">
        {reminder.lastDate === null
          ? "這台裝置尚未匯出過備份。"
          : `上次備份：${reminder.lastDate}（${reminder.daysSince === 0 ? "今天" : `${reminder.daysSince} 天前`}）。`}
        學習紀錄只存在這個瀏覽器，建議每 {BACKUP_REMINDER_DAYS} 天匯出一次。
      </p>
      <div className="actions" style={{ marginTop: 0 }}>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void onBackup()}>
          {busy ? "匯出中…" : "立即備份"}
        </button>
        <Link className="btn" to="/settings">到設定頁還原或查看</Link>
        {message && (
          <span role="status" className={`status-msg ${message.kind}`}>
            {message.text}
          </span>
        )}
      </div>
    </section>
  );
}
