/** 側欄順序：每日常用在前，題庫管理與設定在後。 */
export const NAV_ITEMS = [
  { path: "/today", label: "今日" },
  { path: "/plan", label: "計畫" },
  { path: "/mock", label: "模擬考" },
  { path: "/listening", label: "聽力練習" },
  { path: "/vocabulary", label: "單字本" },
  { path: "/mistakes", label: "錯題本" },
  { path: "/weakness", label: "弱點分析" },
  { path: "/bank", label: "題庫" },
  { path: "/settings", label: "設定" },
] as const;
