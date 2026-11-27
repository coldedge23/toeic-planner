import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { backupReminder } from "@/domain/backup-reminder";
import { createDeviceMeta, type KeyValueStore } from "@/storage/device-meta";
import { ToeicDB } from "@/storage/dexie/db";
import { createDexieRepositories } from "@/storage/dexie/DexieRepositories";
import { buildPlanRecords, generatePlanTasks } from "@/domain/planner";
import { defaultSettingsInput } from "@/domain/settings";

/** 回傳固定同一份記憶體儲存的 factory。 */
function memoryStore(): () => KeyValueStore {
  const map = new Map<string, string>();
  const store: KeyValueStore = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  return () => store;
}

describe("備份提醒判斷", () => {
  it("沒有學習紀錄時不提醒", () => {
    expect(backupReminder(null, false, "2026-11-27").show).toBe(false);
  });

  it("有學習紀錄但從未備份時提醒", () => {
    expect(backupReminder(null, true, "2026-11-27")).toEqual({ show: true, lastDate: null, daysSince: null });
  });

  it("滿 7 天才提醒，6 天不提醒", () => {
    expect(backupReminder("2026-11-21T04:00:00.000Z", true, "2026-11-27")).toMatchObject({ show: false, daysSince: 6 });
    expect(backupReminder("2026-11-20T04:00:00.000Z", true, "2026-11-27")).toMatchObject({ show: true, daysSince: 7 });
  });

  it("以台北日界線換算備份日", () => {
    // UTC 11-20 16:00 = 台北 11-21 00:00
    expect(backupReminder("2026-11-20T16:00:00.000Z", true, "2026-11-27")).toMatchObject({ lastDate: "2026-11-21", daysSince: 6, show: false });
    expect(backupReminder("2026-11-20T15:59:59.000Z", true, "2026-11-27")).toMatchObject({ lastDate: "2026-11-20", daysSince: 7, show: true });
  });

  it("無法解析的時間視同從未備份", () => {
    expect(backupReminder("not-a-date", true, "2026-11-27")).toMatchObject({ show: true, lastDate: null });
  });
});

describe("裝置備份紀錄", () => {
  it("記錄後可讀回；沒有儲存空間時回傳 null 且不報錯", () => {
    const meta = createDeviceMeta(memoryStore());
    expect(meta.lastBackupAt()).toBeNull();
    meta.markBackup(new Date("2026-11-27T02:00:00.000Z"));
    expect(meta.lastBackupAt()).toBe("2026-11-27T02:00:00.000Z");
    const none = createDeviceMeta(() => null);
    expect(() => none.markBackup(new Date())).not.toThrow();
    expect(none.lastBackupAt()).toBeNull();
  });

  it("儲存被封鎖（存取拋錯）時不影響呼叫端", () => {
    const blocked = createDeviceMeta(() => ({
      getItem: () => { throw new Error("SecurityError"); },
      setItem: () => { throw new Error("QuotaExceededError"); },
    }));
    expect(blocked.lastBackupAt()).toBeNull();
    expect(() => blocked.markBackup(new Date())).not.toThrow();
  });
});

describe("BackupsRepository 備份提醒", () => {
  let db: ToeicDB;
  afterEach(async () => { await db.delete(); });

  it("建立計畫後才算有學習紀錄；還原備份不改變裝置備份時間", async () => {
    db = new ToeicDB(`test-${crypto.randomUUID()}`);
    const repos = createDexieRepositories(db, memoryStore());
    expect(await repos.backups.hasStudyData()).toBe(false);

    const settings = { ...defaultSettingsInput(new Date("2026-11-27T02:00:00.000Z")), exam_date: "2027-01-31" };
    await repos.settings.save(settings);
    const planned = generatePlanTasks(settings, "2026-11-27");
    if (!planned.ok) throw new Error("計畫產生失敗");
    const { plan, tasks } = buildPlanRecords({ settings, startDate: "2026-11-27", tasks: planned.tasks, version: 1, now: new Date().toISOString(), newId: () => crypto.randomUUID() });
    await repos.plans.createPlan(plan, tasks);
    expect(await repos.backups.hasStudyData()).toBe(true);

    const backup = await repos.backups.exportAll();
    repos.backups.markBackup(new Date("2026-11-27T02:00:00.000Z"));
    await repos.backups.importAll(backup);
    expect(repos.backups.lastBackupAt()).toBe("2026-11-27T02:00:00.000Z");
  });
});
