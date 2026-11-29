// エントリー状況の列（trades の 2026-11-28 追加分）と成績の関係を集計する。
// 手順書: dashboard_trades_entry_analysis_handoff.md
//
// 集計の単位は「建玉」= (ticker, entry_date, entry_price)。trades は決済ロット単位なので、
// 行のまま数えると分割決済した買いを何回も数えてしまう。
//   対象       = status = 'closed' かつ物差しが null でない行
//   建玉の成績 = Σ(物差し × shares) ÷ Σ shares
//   状況の列   = 建玉内の最初の行の値（全行同じ）

import { Trade } from '@/types/trades'

export type Metric = 'r_atr' | 'sim_r_daylow_stop_9ema_exit' | 'mfe_r'

export const METRICS: { key: Metric; label: string; note: string }[] = [
  { key: 'r_atr', label: '実際の結果', note: '損益 ÷ 株数 ÷ 買う前日の ATR14' },
  { key: 'sim_r_daylow_stop_9ema_exit', label: '出口を揃えた R', note: '当日安値割れ、またはその前に終値が 9EMA を割ったら売った場合' },
  { key: 'mfe_r', label: '最大含み益', note: '保有中の最高値 − 買値。同日決済は除外' },
]

export type NumFeature = {
  key: keyof Trade
  label: string
  unit: string
  /** 3 分割カードの見出し（低 / 中 / 高 か 近い / 中 / 遠） */
  bins: [string, string, string]
  note?: string
}

const LMH: [string, string, string] = ['低', '中', '高']
const NMF: [string, string, string] = ['近い', '中', '遠い']

export const NUM_FEATURES: NumFeature[] = [
  { key: 'dist_ema9_adr', label: '9EMA 距離', unit: ' ADR', bins: NMF },
  { key: 'dist_ema21_adr', label: '21EMA 距離', unit: ' ADR', bins: NMF },
  { key: 'dist_ema50_adr', label: '50EMA 距離', unit: ' ADR', bins: NMF },
  { key: 'dist_ema21_at_entry', label: '21EMA 乖離%', unit: '%', bins: NMF },
  { key: 'ema9_touch_n', label: '9EMA タッチ回数', unit: '回', bins: ['少ない', '中', '多い'] },
  { key: 'rise_from_63d_low_pct', label: '63日安値からの上昇率', unit: '%', bins: LMH },
  { key: 'days_since_63d_high', label: '63日高値からの日数', unit: '日', bins: ['短い', '中', '長い'] },
  { key: 'pullback_from_63d_high_pct', label: '63日高値からの押し', unit: '%', bins: ['浅い', '中', '深い'] },
  { key: 'days_since_52w_high', label: '52週高値からの日数', unit: '日', bins: ['短い', '中', '長い'] },
  { key: 'vol_5d_vs_50d', label: '出来高 5日÷50日', unit: '倍', bins: ['少ない', '中', '多い'] },
  { key: 'rs_at_entry', label: 'RS', unit: '', bins: LMH },
  { key: 'rvol_at_entry', label: 'RVOL', unit: '倍', bins: LMH },
  { key: 'adr_at_entry', label: 'ADR%', unit: '%', bins: LMH },
  // 地合い（2026-11-29。買う前日の終値時点。Market Regime と同じ値）
  { key: 'mkt_topix_ext_ema9', label: 'TOPIX 9EMA 距離', unit: 'R', bins: NMF },
  { key: 'mkt_topix_ext_ema21', label: 'TOPIX 21EMA 距離', unit: 'R', bins: NMF },
  { key: 'mkt_growth_ext_ema9', label: 'グロース 9EMA 距離', unit: 'R', bins: NMF },
  { key: 'mkt_growth_ext_ema21', label: 'グロース 21EMA 距離', unit: 'R', bins: NMF },
  { key: 'mkt_pct_above_sma50', label: '50日線上の割合', unit: '%', bins: LMH },
  { key: 'mkt_pct_above_sma50_chg5d', label: '50日線上の割合 5日差', unit: 'pt', bins: LMH },
  { key: 'mkt_pct_above_ema150', label: '150EMA 上の割合', unit: '%', bins: LMH },
  { key: 'mkt_ad_ratio_25', label: '騰落レシオ25日', unit: '', bins: LMH },
  { key: 'mkt_nh_nl_diff', label: '新高値−新安値', unit: '', bins: LMH },
  { key: 'sec_ext_ema9', label: '業種 9EMA 距離', unit: 'R', bins: NMF, note: '買った銘柄の業種 (sector_s33) の業種指数' },
  { key: 'sec_ext_ema21', label: '業種 21EMA 距離', unit: 'R', bins: NMF, note: '買った銘柄の業種 (sector_s33) の業種指数' },
  { key: 'entry_above_day_low_r', label: '当日安値からの幅', unit: 'R', bins: NMF, note: '当日安値は買った後に決まる値。「安値から離れて買うと悪い」は「買った後に下げた」をなぞっている面がある' },
  { key: 'days_since_ll', label: 'LL からの日数', unit: '日', bins: NMF },
  { key: 'r_from_ll', label: 'LL からの幅', unit: 'R', bins: NMF },
  { key: 'days_since_hl', label: 'HL からの日数', unit: '日', bins: NMF },
  { key: 'r_from_hl', label: 'HL からの幅', unit: 'R', bins: NMF },
  { key: 'days_since_hh', label: 'HH からの日数', unit: '日', bins: NMF },
  { key: 'r_from_hh', label: 'HH からの幅', unit: 'R', bins: LMH, note: 'マイナス = HH より下で買った' },
  { key: 'days_since_lh', label: 'LH からの日数', unit: '日', bins: NMF },
  { key: 'r_from_lh', label: 'LH からの幅', unit: 'R', bins: LMH },
  { key: 'r_to_pivot_long', label: 'ピボットから', unit: 'R', bins: NMF, note: 'HL の状態のときだけ値あり' },
  { key: 'r_to_pivot_short', label: 'ショートのピボットから', unit: 'R', bins: NMF, note: 'LH の状態のときだけ値あり' },
]

export type CatFeature = {
  key: keyof Trade
  label: string
  /** 表示の順（値そのもの） */
  order: string[]
  /** 値 → 表示名。無ければ値をそのまま出す */
  names?: Record<string, string>
}

const SIGNAL_ORDER = ['green', 'yellow', 'red']
const SIGNAL_NAMES: Record<string, string> = { green: '緑', yellow: '黄', red: '赤' }

// broke_day_low_within_5d は結果側の列なので載せない（手順書 §6）
export const CAT_FEATURES: CatFeature[] = [
  { key: 'sp_long_state', label: 'ロング構造', order: ['HL', 'LL'] },
  { key: 'sp_short_state', label: 'ショート構造', order: ['LH', 'HH'] },
  { key: 'day_low_stop_wider_than_adr', label: '当日安値ストップ > 1ADR', order: ['true', 'false'] },
  // 地合いの色（買う前日。lib/trendState.ts classifyTrend / lib/breadthState.ts classifyBreadth と同じ判定）
  { key: 'mkt_topix_signal', label: 'TOPIX の地合い', order: SIGNAL_ORDER, names: SIGNAL_NAMES },
  { key: 'mkt_growth_signal', label: 'グロースの地合い', order: SIGNAL_ORDER, names: SIGNAL_NAMES },
  { key: 'mkt_breadth_signal', label: 'Market Breadth', order: SIGNAL_ORDER, names: SIGNAL_NAMES },
  { key: 'sec_signal', label: '業種の地合い', order: SIGNAL_ORDER, names: SIGNAL_NAMES },
]

/** 件数がこれ未満の列は「件数が少ない」扱い */
export const LOW_N = 30

export type Position = {
  /** 建玉内の最初の行（クリックでここへ飛ぶ） */
  id: number
  ticker: string
  /** 銘柄名（無ければ null） */
  companyName: string | null
  entryDate: string
  exitDate: string | null
  setup: string | null
  sameDay: boolean
  first: Trade
  /** 物差しごとの株数加重平均 */
  m: Record<Metric, number | null>
}

function weighted(rows: Trade[], k: Metric): number | null {
  let num = 0, den = 0
  for (const r of rows) {
    const v = r[k]
    if (v == null || !Number.isFinite(v)) continue
    const w = r.shares > 0 ? r.shares : 0
    num += v * w
    den += w
  }
  return den > 0 ? num / den : null
}

export function toPositions(trades: Trade[]): Position[] {
  const groups = new Map<string, Trade[]>()
  for (const t of trades) {
    if (t.status !== 'closed') continue
    const key = `${t.ticker}|${t.entry_date}|${t.entry_price}`
    const g = groups.get(key)
    if (g) g.push(t)
    else groups.set(key, [t])
  }
  const out: Position[] = []
  for (const rows of groups.values()) {
    rows.sort((a, b) => a.id - b.id)
    const first = rows[0]
    const exitDate = rows.map(r => r.exit_date).filter((d): d is string => !!d).sort().at(-1) ?? null
    out.push({
      id: first.id,
      ticker: first.ticker,
      companyName: rows.find(r => r.company_name)?.company_name ?? null,
      entryDate: first.entry_date,
      exitDate,
      setup: rows.find(r => r.screen_name)?.screen_name ?? null,
      sameDay: rows.every(r => r.exit_date === r.entry_date),
      first,
      m: {
        r_atr: weighted(rows, 'r_atr'),
        sim_r_daylow_stop_9ema_exit: weighted(rows, 'sim_r_daylow_stop_9ema_exit'),
        mfe_r: weighted(rows, 'mfe_r'),
      },
    })
  }
  return out
}

export function numOf(p: Position, f: NumFeature): number | null {
  const v = p.first[f.key]
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

export function catOf(p: Position, f: CatFeature): string | null {
  const v = p.first[f.key]
  if (v == null) return null
  return f.names?.[String(v)] ?? String(v)
}

/** 平均順位（同順位は平均） */
function ranks(xs: number[]): number[] {
  const idx = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0])
  const r = new Array<number>(xs.length)
  let i = 0
  while (i < idx.length) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    const avg = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) r[idx[k][1]] = avg
    i = j + 1
  }
  return r
}

export function spearman(xs: number[], ys: number[]): number | null {
  const n = xs.length
  if (n < 3) return null
  const rx = ranks(xs), ry = ranks(ys)
  const mx = rx.reduce((a, b) => a + b, 0) / n
  const my = ry.reduce((a, b) => a + b, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (rx[i] - mx) * (ry[i] - my)
    sxx += (rx[i] - mx) ** 2
    syy += (ry[i] - my) ** 2
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** 線形補間の分位点（q = 0..1） */
export function quantile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null
  const s = [...xs].sort((a, b) => a - b)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return s[lo] + (s[hi] - s[lo]) * (pos - lo)
}

export type Pt = { p: Position; x: number; y: number }

export function pointsFor(ps: Position[], f: NumFeature, metric: Metric): Pt[] {
  const out: Pt[] = []
  for (const p of ps) {
    const x = numOf(p, f)
    const y = p.m[metric]
    if (x == null || y == null) continue
    out.push({ p, x, y })
  }
  return out
}

export type Corr = { f: NumFeature; n: number; rho: number | null }

export function correlations(ps: Position[], metric: Metric): Corr[] {
  return NUM_FEATURES.map(f => {
    const pts = pointsFor(ps, f, metric)
    return { f, n: pts.length, rho: spearman(pts.map(q => q.x), pts.map(q => q.y)) }
  }).sort((a, b) => Math.abs(b.rho ?? 0) - Math.abs(a.rho ?? 0))
}

export type Bucket = {
  label: string
  range: string
  n: number
  winRate: number | null
  median: number | null
  mean: number | null
  pts: Pt[]
}

function summarize(label: string, range: string, ys: number[], pts: Pt[]): Bucket {
  return {
    label,
    range,
    n: ys.length,
    winRate: ys.length ? ys.filter(y => y > 0).length / ys.length : null,
    median: median(ys),
    mean: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null,
    pts,
  }
}

function fmtV(v: number, unit: string): string {
  const abs = Math.abs(v)
  const s = abs >= 100 ? v.toFixed(0) : abs >= 10 ? v.toFixed(1) : v.toFixed(2)
  return `${s}${unit}`
}

/** 順位で件数がほぼ 3 等分になるように分ける */
export function tertiles(pts: Pt[], f: NumFeature): Bucket[] {
  const s = [...pts].sort((a, b) => a.x - b.x)
  const n = s.length
  if (n < 3) return []
  const c1 = Math.round(n / 3), c2 = Math.round((2 * n) / 3)
  const parts = [s.slice(0, c1), s.slice(c1, c2), s.slice(c2)]
  return parts.map((part, i) => {
    const lo = part[0].x, hi = part[part.length - 1].x
    const range = i === 0 ? `≤ ${fmtV(hi, f.unit)}` : i === 2 ? `≥ ${fmtV(lo, f.unit)}` : `${fmtV(lo, f.unit)}〜${fmtV(hi, f.unit)}`
    return summarize(f.bins[i], range, part.map(q => q.y), part)
  })
}

export type CatPt = { p: Position; cat: string; y: number }

export function catBuckets(ps: Position[], f: CatFeature, metric: Metric): { buckets: Bucket[]; pts: CatPt[] } {
  const pts: CatPt[] = []
  for (const p of ps) {
    const c = catOf(p, f)
    const y = p.m[metric]
    if (c == null || y == null) continue
    pts.push({ p, cat: c, y })
  }
  const order = f.order.map(o => f.names?.[o] ?? o)
  const cats = [...order, ...[...new Set(pts.map(q => q.cat))].filter(c => !order.includes(c))]
  const buckets = cats
    .map(c => {
      const g = pts.filter(q => q.cat === c)
      return summarize(c, '', g.map(q => q.y), g.map(q => ({ p: q.p, x: 0, y: q.y })))
    })
    .filter(b => b.n > 0)
  return { buckets, pts }
}
