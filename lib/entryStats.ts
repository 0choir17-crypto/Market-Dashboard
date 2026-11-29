// エントリー分析の統計・ルール検証・サイズの集計（画面から呼ぶ純粋関数）。
// 計算方法は分析スクリプト（s3_uni.py / s5_rules.py / s6_size.py）に合わせている:
//   並べ替え p   … 順位相関の符号を無視した両側。乱数は固定シードなので毎回同じ値になる
//   FDR q        … Benjamini-Hochberg（値のある列の数で補正）
//   大負け AUC   … 大負け（BIG_LOSS_R 以下）の建玉のほうが列の値が大きい確率。0.5 = 差なし
//   前半 / 後半  … 建玉を買った日順に並べて半分に分ける（奇数なら後半が 1 件多い）
//   拡張ウィンドウ … その建玉を買った日より前に決済が済んだ建玉だけで閾値を決め、その建玉に当てる

import {
  BIG_LOSS_R, Bucket, CAT_FEATURES, LOW_N, METRICS, Metric, NUM_FEATURES, NumFeature, Position,
  catBuckets, median, numOf, ranks, rangeText, spearman, summarize, tertiles, pointsFor, tieTertileIndex,
} from '@/lib/entryFeatures'

// ── 乱数（固定シード）────────────────────────────────────────────────

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffleInPlace(a: number[], rnd: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    const t = a[i]; a[i] = a[j]; a[j] = t
  }
}

// ── 並べ順・前半後半・DD ─────────────────────────────────────────────

export function byEntry(ps: Position[]): Position[] {
  return [...ps].sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.id - b.id)
}

export function byExit(ps: Position[]): Position[] {
  return [...ps].sort((a, b) => (a.exitDate ?? '').localeCompare(b.exitDate ?? '') || a.id - b.id)
}

/** 買った日順で前半なら true（前半 = 先頭 floor(n/2) 件） */
export function firstHalfIds(ps: Position[]): Set<number> {
  const s = byEntry(ps)
  return new Set(s.slice(0, Math.floor(s.length / 2)).map(p => p.id))
}

/** 並び順どおりに足したときの最大ドローダウン（0 以下） */
export function maxDrawdown(vals: number[]): number {
  let eq = 0, peak = 0, dd = 0
  for (const v of vals) {
    eq += v
    peak = Math.max(peak, eq)
    dd = Math.min(dd, eq - peak)
  }
  return dd
}

export function profitFactor(vals: number[]): number | null {
  const pos = vals.filter(v => v > 0).reduce((a, b) => a + b, 0)
  const neg = -vals.filter(v => v < 0).reduce((a, b) => a + b, 0)
  return neg > 0 ? pos / neg : null
}

// ── 効き方の一覧の統計 ───────────────────────────────────────────────

export type FeatureStat = {
  f: NumFeature
  n: number
  rho: number | null
  p: number | null
  q: number | null
  rhoH1: number | null
  nH1: number
  rhoH2: number | null
  nH2: number
  /** 大負けの建玉のほうが値が大きい確率（0.5 = 差なし）。大負けが 0 件なら null */
  auc: number | null
  pAuc: number | null
  qAuc: number | null
  nBig: number
  medBig: number | null
  medRest: number | null
}

const MIN_N = 8

function permP(x: number[], y: number[], nperm: number, rnd: () => number): { rho: number; p: number } | null {
  const rx = ranks(x), ry = ranks(y)
  const n = rx.length
  const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n
  const cx = rx.map(v => v - mx), cy = ry.map(v => v - my)
  const d = Math.sqrt(cx.reduce((a, v) => a + v * v, 0) * cy.reduce((a, v) => a + v * v, 0))
  if (!(d > 0)) return null
  let obs = 0
  for (let i = 0; i < n; i++) obs += cx[i] * cy[i]
  obs /= d
  const perm = [...cy]
  let hit = 0
  for (let k = 0; k < nperm; k++) {
    shuffleInPlace(perm, rnd)
    let s = 0
    for (let i = 0; i < n; i++) s += cx[i] * perm[i]
    if (Math.abs(s / d) >= Math.abs(obs) - 1e-12) hit++
  }
  return { rho: obs, p: (hit + 1) / (nperm + 1) }
}

function aucBig(x: number[], big: boolean[], nperm: number, rnd: () => number): { auc: number; p: number } | null {
  const r = ranks(x)
  const n1 = big.filter(Boolean).length, n0 = x.length - n1
  if (n1 === 0 || n0 === 0) return null
  const u = (rs: number) => (rs - (n1 * (n1 + 1)) / 2) / (n1 * n0)
  const auc = u(r.reduce((a, v, i) => a + (big[i] ? v : 0), 0))
  const idx = r.map((_, i) => i)
  let hit = 0
  for (let k = 0; k < nperm; k++) {
    shuffleInPlace(idx, rnd)
    let s = 0
    for (let i = 0; i < n1; i++) s += r[idx[i]]
    if (Math.abs(u(s) - 0.5) >= Math.abs(auc - 0.5) - 1e-12) hit++
  }
  return { auc, p: (hit + 1) / (nperm + 1) }
}

/** Benjamini-Hochberg。null は補正の数に入れない */
export function bhQ(ps: (number | null)[]): (number | null)[] {
  const idx = ps.map((p, i) => [p, i] as const).filter((t): t is readonly [number, number] => t[0] != null)
  const m = idx.length
  const out: (number | null)[] = ps.map(() => null)
  if (m === 0) return out
  idx.sort((a, b) => a[0] - b[0])
  let run = 1
  for (let k = m - 1; k >= 0; k--) {
    run = Math.min(run, (idx[k][0] * m) / (k + 1))
    out[idx[k][1]] = Math.min(run, 1)
  }
  return out
}

export function featureStats(ps: Position[], metric: Metric, nperm = 2000): FeatureStat[] {
  const rnd = mulberry32(20261129)
  const h1 = firstHalfIds(ps)
  const res: FeatureStat[] = NUM_FEATURES.map(f => {
    const pts = pointsFor(ps, f, metric)
    const xs = pts.map(q => q.x), ys = pts.map(q => q.y)
    const base: FeatureStat = {
      f, n: pts.length, rho: null, p: null, q: null, rhoH1: null, nH1: 0, rhoH2: null, nH2: 0,
      auc: null, pAuc: null, qAuc: null, nBig: 0, medBig: null, medRest: null,
    }
    if (pts.length < MIN_N || new Set(xs).size < 3) return { ...base, rho: spearman(xs, ys) }
    const pr = permP(xs, ys, nperm, rnd)
    const a = pts.filter(q => h1.has(q.p.id)), b = pts.filter(q => !h1.has(q.p.id))
    const half = (g: typeof pts) =>
      g.length >= 5 && new Set(g.map(q => q.x)).size > 1 ? spearman(g.map(q => q.x), g.map(q => q.y)) : null
    const big = ys.map(y => y <= BIG_LOSS_R)
    const au = aucBig(xs, big, Math.floor(nperm / 2), rnd)
    return {
      ...base,
      rho: pr?.rho ?? null,
      p: pr?.p ?? null,
      rhoH1: half(a), nH1: a.length,
      rhoH2: half(b), nH2: b.length,
      auc: au?.auc ?? null,
      pAuc: au?.p ?? null,
      nBig: big.filter(Boolean).length,
      medBig: median(xs.filter((_, i) => big[i])),
      medRest: median(xs.filter((_, i) => !big[i])),
    }
  })
  const q = bhQ(res.map(r => r.p))
  const qa = bhQ(res.map(r => r.pAuc))
  return res.map((r, i) => ({ ...r, q: q[i], qAuc: qa[i] }))
}

export type SortMode = 'rho' | 'auc'

export function sortStats(st: FeatureStat[], mode: SortMode): FeatureStat[] {
  const key = (s: FeatureStat) => (mode === 'rho' ? Math.abs(s.rho ?? 0) : Math.abs((s.auc ?? 0.5) - 0.5))
  return [...st].sort((a, b) => key(b) - key(a))
}

// ── 見送りルール ─────────────────────────────────────────────────────

export type RuleAction = 'skip' | 'half'
export type Rule = {
  key: string
  op: '>=' | '<='
  t: number
  action: RuleAction
  /** 拡張ウィンドウの検証で閾値を学習し直すか（false なら t のまま） */
  learn: boolean
}

export function featureByKey(key: string): NumFeature | undefined {
  return NUM_FEATURES.find(f => String(f.key) === key)
}

function hits(p: Position, rule: Rule, t: number): boolean {
  const f = featureByKey(rule.key)
  if (!f) return false
  const x = numOf(p, f)
  if (x == null) return false // 値が無ければ当てない（見送らない）
  return rule.op === '>=' ? x >= t : x <= t
}

/** 1 = 全部取る、0.5 = 半分、0 = 見送り。見送りが 1 つでも当たれば 0 */
export function weightOf(p: Position, rules: Rule[], ts?: (number | null)[]): number {
  let w = 1
  rules.forEach((r, i) => {
    const t = ts ? ts[i] : r.t
    if (t == null || !Number.isFinite(t) || !hits(p, r, t)) return
    w = Math.min(w, r.action === 'skip' ? 0 : 0.5)
  })
  return w
}

export type PosLite = { p: Position; r: number; w: number }

export type RuleResult = {
  n: number
  nSkip: number
  nHalf: number
  sumR: number
  pf: number | null
  medianKept: number | null
  winRateKept: number | null
  bigLeft: number
  worst: number | null
  maxDD: number
  h1: number
  h2: number
  yen: number
  bigAvoided: PosLite[]
  bigHalved: PosLite[]
  winsLost: PosLite[]
  winsHalved: PosLite[]
}

export const BIG_WIN_R = 2

export function evalWeights(items: PosLite[], h1Ids: Set<number>): RuleResult {
  const eff = items.map(x => x.r * x.w)
  const kept = items.filter(x => x.w > 0).map(x => x.r)
  const exitOrder = [...items].sort((a, b) => (a.p.exitDate ?? '').localeCompare(b.p.exitDate ?? '') || a.p.id - b.p.id)
  return {
    n: items.length,
    nSkip: items.filter(x => x.w === 0).length,
    nHalf: items.filter(x => x.w === 0.5).length,
    sumR: eff.reduce((a, b) => a + b, 0),
    pf: profitFactor(eff),
    medianKept: median(kept),
    winRateKept: kept.length ? kept.filter(r => r > 0).length / kept.length : null,
    bigLeft: eff.filter(v => v <= BIG_LOSS_R).length,
    worst: eff.length ? Math.min(...eff) : null,
    maxDD: maxDrawdown(exitOrder.map(x => x.r * x.w)),
    h1: items.filter(x => h1Ids.has(x.p.id)).reduce((a, x) => a + x.r * x.w, 0),
    h2: items.filter(x => !h1Ids.has(x.p.id)).reduce((a, x) => a + x.r * x.w, 0),
    yen: items.reduce((a, x) => a + (x.p.pnl ?? 0) * x.w, 0),
    bigAvoided: items.filter(x => x.w === 0 && x.r <= BIG_LOSS_R),
    bigHalved: items.filter(x => x.w === 0.5 && x.r <= BIG_LOSS_R),
    winsLost: items.filter(x => x.w === 0 && x.r >= BIG_WIN_R),
    winsHalved: items.filter(x => x.w === 0.5 && x.r >= BIG_WIN_R),
  }
}

/** 実際の R（r_atr）のある建玉にルールを当てる */
export function applyRules(ps: Position[], rules: Rule[]): { all: RuleResult; rule: RuleResult } {
  const base = byEntry(ps.filter(p => p.m.r_atr != null))
  const h1 = firstHalfIds(base)
  const all = evalWeights(base.map(p => ({ p, r: p.m.r_atr as number, w: 1 })), h1)
  const rule = evalWeights(base.map(p => ({ p, r: p.m.r_atr as number, w: weightOf(p, rules) })), h1)
  return { all, rule }
}

/** 負けを 2 倍に数えた合計 R（閾値探しの目的関数） */
function lossTwice(rs: number[]): number {
  return rs.reduce((a, r) => a + (r < 0 ? 2 * r : r), 0)
}

/** 1 本のルールだけで、学習データの「負け 2 倍の合計 R」が最大になる閾値。見送りは 10〜50% に限る */
export function fitThreshold(train: Position[], rule: Rule): number | null {
  const f = featureByKey(rule.key)
  if (!f) return null
  const xs = train.map(p => numOf(p, f))
  const cands = [...new Set(xs.filter((v): v is number => v != null))].sort((a, b) => a - b)
  if (cands.length < 3) return null
  const rs = train.map(p => p.m.r_atr as number)
  let best: { v: number; k: number; t: number } | null = null
  for (const t of cands) {
    const skip = xs.map(x => x != null && (rule.op === '>=' ? x >= t : x <= t))
    const k = skip.filter(Boolean).length
    const frac = k / train.length
    if (frac < 0.1 || frac > 0.5) continue
    const v = lossTwice(rs.filter((_, i) => !skip[i]))
    if (!best || v > best.v || (v === best.v && k < best.k)) best = { v, k, t }
  }
  return best?.t ?? null
}

export const WF_MIN_TRAIN = 15

export type WalkForward = {
  testN: number
  testFrom: string | null
  all: RuleResult
  rule: RuleResult
  /** ルールごとに、検証で使った閾値（多い順に最大 3 つ） */
  thresholds: { value: number | null; count: number }[][]
}

export function walkForward(ps: Position[], rules: Rule[]): WalkForward | null {
  const base = byEntry(ps.filter(p => p.m.r_atr != null))
  const test: PosLite[] = []
  const used: Map<string, number>[] = rules.map(() => new Map())
  for (const p of base) {
    const train = base.filter(q => q.exitDate != null && q.exitDate < p.entryDate)
    if (train.length < WF_MIN_TRAIN) continue
    const ts = rules.map(r => (r.learn ? fitThreshold(train, r) : r.t))
    ts.forEach((t, i) => {
      const k = t == null ? 'なし' : String(t)
      used[i].set(k, (used[i].get(k) ?? 0) + 1)
    })
    test.push({ p, r: p.m.r_atr as number, w: weightOf(p, rules, ts) })
  }
  if (test.length === 0) return null
  const h1 = firstHalfIds(test.map(x => x.p))
  return {
    testN: test.length,
    testFrom: test[0].p.entryDate,
    all: evalWeights(test.map(x => ({ ...x, w: 1 })), h1),
    rule: evalWeights(test, h1),
    thresholds: used.map(m => [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, c]) => ({ value: k === 'なし' ? null : Number(k), count: c }))),
  }
}

// ── 2 列の掛け合わせ ─────────────────────────────────────────────────

export type CrossCell = { n: number; median: number | null; sum: number; nBig: number; ids: number[] }
export type Cross = { rows: string[]; cols: string[]; cells: CrossCell[][]; n: number }

export function crossTable(ps: Position[], fa: NumFeature, fb: NumFeature, metric: Metric): Cross | null {
  const pts = ps
    .map(p => ({ p, a: numOf(p, fa), b: numOf(p, fb), y: p.m[metric] }))
    .filter((q): q is { p: Position; a: number; b: number; y: number } => q.a != null && q.b != null && q.y != null)
  const ta = tieTertileIndex(pts.map(q => q.a))
  const tb = tieTertileIndex(pts.map(q => q.b))
  if (!ta || !tb) return null
  const lbl = (t: NonNullable<typeof ta>, f: NumFeature) =>
    t.ranges.map(([lo, hi], i) => rangeText(lo, hi, i, t.ranges.length - 1, f.unit))
  const cells: CrossCell[][] = ta.ranges.map((_, i) => tb.ranges.map((__, j) => {
    const g = pts.filter((_q, k) => ta.lab[k] === i && tb.lab[k] === j)
    const ys = g.map(q => q.y)
    return {
      n: g.length,
      median: median(ys),
      sum: ys.reduce((a, b) => a + b, 0),
      nBig: ys.filter(y => y <= BIG_LOSS_R).length,
      ids: g.map(q => q.p.id),
    }
  }))
  return { rows: lbl(ta, fa), cols: lbl(tb, fb), cells, n: pts.length }
}

// ── サイズ（1R の円）──────────────────────────────────────────────────

export type SizeRow = { p: Position; r: number; k: number; yen: number; effect: number; h1: boolean }

export type SizeStats = {
  rows: SizeRow[] // 決済日順
  n: number
  sumR: number
  yen: number
  meanK: number
  medianK: number
  minK: number
  maxK: number
  /** 全部を同じ 1R（= 平均の 1R の円）で張った場合の円 */
  equalSizeYen: number
  /** 実際の円 − 同じ 1R の円 = Σ R ×（1R の円 − 平均） */
  sizeEffect: number
  /** 1R の円と R の順位相関 */
  rhoKR: number | null
  byK: Bucket[]
}

export function sizeStats(ps: Position[]): SizeStats | null {
  const base = ps.filter(p => p.m.r_atr != null && p.yenPerR != null)
  if (base.length < 3) return null
  const h1 = firstHalfIds(base)
  const ks = base.map(p => p.yenPerR as number)
  const meanK = ks.reduce((a, b) => a + b, 0) / ks.length
  const rows = byExit(base).map(p => {
    const r = p.m.r_atr as number, k = p.yenPerR as number
    return { p, r, k, yen: r * k, effect: r * (k - meanK), h1: h1.has(p.id) }
  })
  const sumR = rows.reduce((a, x) => a + x.r, 0)
  const yen = rows.reduce((a, x) => a + x.yen, 0)
  const equalSizeYen = sumR * meanK
  // 1R の円で 3 分割したときの R の成績
  const t = tieTertileIndex(rows.map(x => x.k))
  const byK = t
    ? t.ranges.map(([lo, hi], g) => {
        const part = rows.filter((_, i) => t.lab[i] === g)
        const range = rangeText(Math.round(lo / 1000), Math.round(hi / 1000), g, t.ranges.length - 1, '千円')
        return summarize(['小', '中', '大'][t.ranges.length === 3 ? g : g * 2], range, part.map(x => x.r), [])
      })
    : []
  return {
    rows,
    n: rows.length,
    sumR,
    yen,
    meanK,
    medianK: median(ks) as number,
    minK: Math.min(...ks),
    maxK: Math.max(...ks),
    equalSizeYen,
    sizeEffect: yen - equalSizeYen,
    rhoKR: spearman(rows.map(x => x.k), rows.map(x => x.r)),
    byK,
  }
}

/** 1R を k 円に固定したときの成績（weights があれば見送り・半分も当てる） */
export function fixedSizeRun(rows: SizeRow[], k: number, weights?: Map<number, number>) {
  const yen = rows.map(x => x.r * k * (weights?.get(x.p.id) ?? 1))
  return {
    total: yen.reduce((a, b) => a + b, 0),
    pf: profitFactor(yen),
    maxDD: maxDrawdown(yen),
    worst: Math.min(...yen),
    h1: yen.filter((_, i) => rows[i].h1).reduce((a, b) => a + b, 0),
    h2: yen.filter((_, i) => !rows[i].h1).reduce((a, b) => a + b, 0),
  }
}

// ── チャット用の書き出し ─────────────────────────────────────────────

function r2(v: number | null): string {
  return v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}`
}
function r3(v: number | null): string {
  return v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(3)}`
}
function pct(v: number | null): string {
  return v == null ? '—' : `${Math.round(v * 100)}%`
}
function p3(v: number | null): string {
  return v == null ? '—' : v < 0.001 ? '<0.001' : v.toFixed(3)
}
function bucketText(b: Bucket): string {
  return `${b.label}(${b.range}) n=${b.n} 勝率${pct(b.winRate)} 中央${r2(b.median)}R 合計${r2(b.sum)}R 大負け${b.nBig}`
}

/** 効き方の一覧を、そのまま AI チャットに貼れる Markdown にする */
export function exportForChat(ps: Position[], metric: Metric, conditions: string[], stats: FeatureStat[]): string {
  const m = METRICS.find(x => x.key === metric)!
  const ys = ps.map(p => p.m[metric]).filter((v): v is number => v != null)
  const L: string[] = []
  L.push('# 自分の売買: エントリー状況と成績の関係（効き方の一覧）')
  L.push('')
  L.push('## 前提')
  L.push('- 日本株の裁量トレード。集計の単位は建玉（同じ買いの分割決済は 1 件にまとめ、成績は株数加重平均）')
  L.push(`- 物差し: ${m.label}（${m.key}）= ${m.note}。1R = 買う前日の ATR14 (Wilder)`)
  L.push('- 状況の列は「買った日の前営業日の終値」時点の値。ただし（先読み）と書いた列は買った後に決まる値を含む')
  L.push('- rho = 列の値と物差しのスピアマン順位相関。マイナス = 値が大きいほど成績が悪い')
  L.push(`- p = 並べ替え検定（両側）、q = 値のある ${stats.filter(x => x.p != null).length} 列で BH 補正した FDR。前半 / 後半 = 建玉を買った日順に半分に分けた rho`)
  L.push(`- 大負け = 物差し ${BIG_LOSS_R}R 以下。AUC = 大負けの建玉のほうが値が大きい確率（0.5 = 差なし、0.5 未満 = 大負けのほうが値が小さい）`)
  L.push('- 3 分割 = 列の値の順位で件数をほぼ 3 等分（同じ値は同じ区分）。勝率 = 物差し > 0 の割合')
  if (conditions.length) L.push(`- 絞り込み: ${conditions.join(' / ')}`)
  L.push('')
  L.push('## 全体')
  L.push(`建玉 ${ys.length} 件 / 勝率 ${pct(ys.length ? ys.filter(y => y > 0).length / ys.length : null)} / 中央 ${r2(median(ys))}R / 平均 ${r2(ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null)}R / 合計 ${r2(ys.reduce((a, b) => a + b, 0))}R / 大負け ${ys.filter(y => y <= BIG_LOSS_R).length} 件`)
  L.push('')
  L.push('## 数値の列（|rho| の大きい順）')
  L.push('| 列 | 表示名 | 中身 | n | rho | p | q | 前半 rho | 後半 rho | 大負け AUC | AUC q | 低い側 | 中 | 高い側 |')
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
  for (const s of sortStats(stats, 'rho')) {
    const t = tertiles(pointsFor(ps, s.f, metric), s.f)
    const cells = t.length === 3 ? t.map(bucketText) : t.length === 2 ? [bucketText(t[0]), '—', bucketText(t[1])] : ['—', '—', '—']
    const note = [s.f.note, s.f.lookahead ? '先読み' : '', s.n < LOW_N ? `件数が少ない（n<${LOW_N}）` : ''].filter(Boolean).join('。')
    L.push(`| ${String(s.f.key)} | ${s.f.label} | ${s.f.desc}${note ? `（${note}）` : ''} | ${s.n} | ${r3(s.rho)} | ${p3(s.p)} | ${p3(s.q)} | ${r3(s.rhoH1)} (n=${s.nH1}) | ${r3(s.rhoH2)} (n=${s.nH2}) | ${s.auc == null ? '—' : s.auc.toFixed(2)} | ${p3(s.qAuc)} | ${cells.join(' | ')} |`)
  }
  L.push('')
  L.push('## 区分の列')
  for (const f of CAT_FEATURES) {
    const { buckets } = catBuckets(ps, f, metric)
    L.push(`- ${f.label}（${String(f.key)}）: ${buckets.length ? buckets.map(b => `${b.label} n=${b.n} 勝率${pct(b.winRate)} 中央${r2(b.median)}R 合計${r2(b.sum)}R 大負け${b.nBig}`).join(' / ') : '値なし'}`)
  }
  return L.join('\n')
}

// ── 効き方の一覧の並べ替え（見出しクリック）────────────────────────

export type ListSortKey = 'label' | 'strength' | 'rho' | 'n' | 'q' | 'h1' | 'h2' | 'auc' | 'qAuc'
export type SortDir = 'asc' | 'desc'

/** 最初にクリックしたときの向き。q は小さい（偶然らしくない）順、列名は五十音、それ以外は大きい順 */
export const FIRST_DIR: Record<ListSortKey, SortDir> = {
  label: 'asc', strength: 'desc', rho: 'asc', n: 'desc', q: 'asc', h1: 'asc', h2: 'asc', auc: 'desc', qAuc: 'asc',
}

function sortValue(s: FeatureStat, key: ListSortKey): number | string | null {
  switch (key) {
    case 'label': return s.f.label
    case 'strength': return s.rho == null ? null : Math.abs(s.rho)
    case 'rho': return s.rho
    case 'n': return s.n
    case 'q': return s.q
    case 'h1': return s.rhoH1
    case 'h2': return s.rhoH2
    case 'auc': return s.auc
    case 'qAuc': return s.qAuc
  }
}

/** 値の無い列は向きに関係なく最後。同じ値なら |rho| の大きい順 */
export function sortFeatureStats(st: FeatureStat[], key: ListSortKey, dir: SortDir): FeatureStat[] {
  const sign = dir === 'asc' ? 1 : -1
  return [...st].sort((a, b) => {
    const va = sortValue(a, key), vb = sortValue(b, key)
    if (va == null && vb == null) return Math.abs(b.rho ?? 0) - Math.abs(a.rho ?? 0)
    if (va == null) return 1
    if (vb == null) return -1
    const c = typeof va === 'string' ? va.localeCompare(vb as string, 'ja') : (va as number) - (vb as number)
    return c !== 0 ? sign * c : Math.abs(b.rho ?? 0) - Math.abs(a.rho ?? 0)
  })
}
