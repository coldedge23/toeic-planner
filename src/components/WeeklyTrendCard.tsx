import { useLiveQuery } from "dexie-react-hooks";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { repos } from "@/storage";
import { addDays } from "@/domain/dates";
import { formatPercent } from "@/domain/exam-engine";
import { TREND_MIN_QUESTIONS, TREND_WEEKS, weekStart, weeklyTrends, type TrendScore } from "@/domain/trends";
import type { Attempt, Session } from "@/domain/schema";

/* 兩條線的顏色已用 dataviz validate_palette 對卡片底色 #faf7ef 驗證；另以實線／虛線區分，不只靠顏色。 */
const SERIES = {
  reading: { label: "閱讀", color: "#2a78d6", dash: undefined },
  listening: { label: "聽力", color: "#d95926", dash: "6 4" },
} as const;
const INK_MUTED = "#5F6A73";
const GRID = "#DCD5C8";

const shortDate = (date: string) => { const [, m, d] = date.split("-"); return `${Number(m)}/${Number(d)}`; };
const pct = (s: TrendScore) => (s.accuracy === null ? null : Math.round(s.accuracy * 1000) / 10);
const scoreText = (s: TrendScore) => (s.total === 0 ? "—" : s.accuracy === null ? "資料不足" : formatPercent(s.accuracy));

function Swatch({ color, dash }: { color: string; dash?: string }) {
  return (
    <svg width="28" height="10" aria-hidden="true" className="trend-swatch">
      <line x1="1" y1="5" x2="27" y2="5" stroke={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap="round" />
      <circle cx="14" cy="5" r="3" fill={color} />
    </svg>
  );
}

/** 弱點分析頁的每週趨勢：閱讀／聽力正確率折線圖與每週練習量表格。 */
export function WeeklyTrendCard({ today, records }: { today: string; records: { session: Session; attempts: Attempt[] }[] }) {
  const since = addDays(weekStart(today), -(TREND_WEEKS - 1) * 7);
  const extra = useLiveQuery(
    async () => ({ listening: await repos.listening.list(), reviewDates: await repos.vocabulary.reviewDates(since) }),
    [since],
  );
  if (!extra) return <section className="card"><h2>每週趨勢</h2><p className="loading">讀取中…</p></section>;

  const rows = weeklyTrends({ reading: records, listening: extra.listening, vocabularyReviewDates: extra.reviewDates }, today);
  const data = rows.map((r) => ({ name: shortDate(r.start), range: `${shortDate(r.start)}–${shortDate(r.end)}`, reading: pct(r.reading), listening: pct(r.listening) }));
  const hasPoints = data.some((d) => d.reading !== null || d.listening !== null);
  const hasAny = rows.some((r) => r.reading.total || r.listening.total || r.vocabularyReviews);
  const lastIndex = (key: "reading" | "listening") => data.reduce((last, d, i) => (d[key] !== null ? i : last), -1);

  /** 只在每條線最後一個點旁標出名稱（直接標示），其餘點不標數字。 */
  const endLabel = (key: "reading" | "listening") => (props: { index?: number; x?: number | string; y?: number | string }) =>
    props.index === lastIndex(key) && props.x !== undefined && props.y !== undefined ? (
      <text x={Number(props.x) + 8} y={Number(props.y) + 4} textAnchor="start" fontSize={12} fill={INK_MUTED}>
        {SERIES[key].label}
      </text>
    ) : null;

  return (
    <section className="card">
      <h2>每週趨勢</h2>
      <p className="card-desc">最近 {TREND_WEEKS} 週（週一至週日，台北時間），不受上方分析期間影響。</p>
      {!hasAny ? (
        <p className="notice">最近 {TREND_WEEKS} 週還沒有練習紀錄。完成閱讀、聽力或單字練習後會出現在這裡。</p>
      ) : (
        <>
          <ul className="trend-legend" aria-label="圖例">
            {(["reading", "listening"] as const).map((k) => (
              <li key={k}><Swatch color={SERIES[k].color} dash={SERIES[k].dash} />{SERIES[k].label}正確率{k === "listening" ? "（虛線）" : "（實線）"}</li>
            ))}
          </ul>
          {hasPoints ? (
            <div className="chart-box" role="img" aria-label={`最近 ${TREND_WEEKS} 週閱讀與聽力正確率折線圖；數值見下方表格`}>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={data} margin={{ top: 10, right: 40, bottom: 0, left: -12 }}>
                  <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: INK_MUTED }} stroke={GRID} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: INK_MUTED }} stroke={GRID} />
                  <Tooltip
                    itemStyle={{ color: "#202A32" }}
                    itemSorter={(item) => (item.dataKey === "reading" ? 0 : 1)}
                    formatter={(v, key) => [v === null || v === undefined ? "資料不足" : `${Number(v).toFixed(1)}%`, `${SERIES[key as "reading" | "listening"].label}正確率`]}
                    labelFormatter={(_, payload) => (payload?.[0]?.payload.range ? `${payload[0].payload.range} 週` : "")}
                  />
                  {(["reading", "listening"] as const).map((k) => (
                    <Line key={k} dataKey={k} name={k} stroke={SERIES[k].color} strokeWidth={2} strokeDasharray={SERIES[k].dash}
                      dot={{ r: 4, strokeWidth: 0, fill: SERIES[k].color }} activeDot={{ r: 5 }} connectNulls={false}
                      isAnimationActive={false} label={endLabel(k)} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="notice">每週需作答滿 {TREND_MIN_QUESTIONS} 題才畫出正確率；目前各週題數都還不足。</p>
          )}
          <div className="table-wrap">
            <table className="table weakness-table trend-table">
              <thead>
                <tr><th scope="col">週</th><th scope="col">閱讀題數</th><th scope="col">閱讀正確率</th><th scope="col">聽力題數</th><th scope="col">聽力正確率</th><th scope="col">單字複習次數</th></tr>
              </thead>
              <tbody>
                {[...rows].reverse().map((r) => (
                  <tr key={r.start}>
                    <th scope="row">{shortDate(r.start)}–{shortDate(r.end)}{r.start === weekStart(today) && <span className="field-hint">（本週）</span>}</th>
                    <td className="num" data-label="閱讀題數">{r.reading.total}</td>
                    <td className="num" data-label="閱讀正確率">{scoreText(r.reading)}</td>
                    <td className="num" data-label="聽力題數">{r.listening.total}</td>
                    <td className="num" data-label="聽力正確率">{scoreText(r.listening)}</td>
                    <td className="num" data-label="單字複習次數">{r.vocabularyReviews}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-hint">
            每週作答少於 {TREND_MIN_QUESTIONS} 題顯示「資料不足」，圖上該週不畫點。閱讀含錯題重考；聽力只計搭車作答，連續收聽不計。正確率僅反映練習結果，不換算成多益分數。
          </p>
        </>
      )}
    </section>
  );
}
