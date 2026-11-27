import { daysBetween, toTaipeiDate } from "./dates";

/** 距上次備份滿幾天提醒。 */
export const BACKUP_REMINDER_DAYS = 7;

export interface BackupReminder {
  show: boolean;
  /** 上次備份日（Asia/Taipei）；從未備份為 null */
  lastDate: string | null;
  daysSince: number | null;
}

/**
 * 有學習紀錄且「從未備份」或「距上次備份滿 BACKUP_REMINDER_DAYS 天」時提醒。
 * lastBackupAt 為 ISO 時間；無法解析時視同從未備份。
 */
export function backupReminder(lastBackupAt: string | null, hasStudyData: boolean, today: string): BackupReminder {
  const time = lastBackupAt ? Date.parse(lastBackupAt) : NaN;
  const lastDate = Number.isNaN(time) ? null : toTaipeiDate(new Date(time));
  const daysSince = lastDate === null ? null : Math.max(0, daysBetween(lastDate, today));
  const due = daysSince === null || daysSince >= BACKUP_REMINDER_DAYS;
  return { show: hasStudyData && due, lastDate, daysSince };
}
