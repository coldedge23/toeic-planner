/**
 * 只屬於這台裝置的小型紀錄（例如上次備份時間）。
 * 存在 localStorage：不進 IndexedDB、不升級資料庫版本，也不會被備份還原覆蓋。
 * 瀏覽器封鎖儲存時讀取回傳 null、寫入靜默失敗，不影響主要功能。
 */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const LAST_BACKUP_KEY = "toeic-planner:last-backup-at";

export function createDeviceMeta(store: () => KeyValueStore | null) {
  return {
    lastBackupAt(): string | null {
      try {
        const value = store()?.getItem(LAST_BACKUP_KEY) ?? null;
        return value && !Number.isNaN(Date.parse(value)) ? value : null;
      } catch {
        return null;
      }
    },
    markBackup(at: Date): void {
      try {
        store()?.setItem(LAST_BACKUP_KEY, at.toISOString());
      } catch {
        // 私密瀏覽或儲存被封鎖：不記錄，下次仍會提醒。
      }
    },
  };
}

export const browserStore = (): KeyValueStore | null =>
  typeof localStorage === "undefined" ? null : localStorage;
