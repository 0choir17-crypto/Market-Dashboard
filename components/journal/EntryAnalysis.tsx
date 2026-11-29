'use client'

// エントリー分析: どんな状況で買ったときに成績が良かった / 悪かったか。
//   A. 効き方の一覧 … 状況の列ごとに、建玉単位のスピアマン順位相関（列の値 vs 物差し）を |rho| の大きい順に
//   B. 列の中身     … A で選んだ列について、順位で 3 等分したカード + 散布図（区分の列は strip plot）
// 集計は lib/entryFeatures.ts（建玉 = ticker × entry_date × entry_price に束ねてから数える）。

import { useMemo, useState } from 'react'
import { Trade } from '@/types/trades'
import { todayJST } from '@/lib/dates'
import {
  Bucket, CAT_FEATURES, CatFeature, CatPt, LOW_N, METRICS, Metric, NUM_FEATURES, NumFeature, Position, Pt,
  catBuckets, correlations, exportForChat, median, pointsFor, quantile, tertiles, toPositions,
} from '@/lib/entryFeatures'

const WIN = 'var(--sem-focus-fg)'
const LOSS = 'var(--negative)'

type Period = 'all' | '6m' | '3m'
const PERIODS: { key: Period; label: string; months: number | null }[] = [
  { key: 'all', label: '全期間', months: null },
  { key: '6m', label: '直近 6 か月', months: 6 },
  { key: '3m', label: '直近 3 か月', months: 3 },
]
const NO_SETUP = '（未設定）'

type Sel = { kind: 'num'; key: string } | { kind: 'cat'; key: string }

function fmtR(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}R`
}
function fmtPct(v: number | null): string {
  return v == null ? '—' : `${Math.round(v * 100)}%`
}
function fmtX(v: number, unit: string): string {
  const a = Math.abs(v)
  return `${a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2)}${unit}`
}
function monthsAgo(today: string, m: number): string {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - m)
  return d.toISOString().slice(0, 10)
}

function Seg<T extends string>({ value, options, onChange }: {
  value: T
  options: { key: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-lg border border-[var(--border)] overflow-hidden">
      {options.map(o => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          aria-pressed={value === o.key}
          className={`px-2.5 py-1 text-caption transition-colors ${
            value === o.key
              ? 'bg-[var(--sem-focus-bg)] text-[var(--sem-focus-fg)] font-medium'
              : 'bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function EntryAnalysis({ trades, onSelect }: {
  trades: Trade[]
  onSelect?: (tradeId: number) => void
}) {
  const [metric, setMetric] = useState<Metric>('r_atr')
  const [period, setPeriod] = useState<Period>('all')
  const [setup, setSetup] = useState<string>('')
  const [excludeSameDay, setExcludeSameDay] = useState(false)
  const [sel, setSel] = useState<Sel | null>(null)

  const all = useMemo(() => toPositions(trades), [trades])
  const setupOptions = useMemo(() => {
    const s = new Set(all.map(p => p.setup ?? NO_SETUP))
    return [...s].sort()
  }, [all])

  const ps = useMemo(() => {
    const months = PERIODS.find(p => p.key === period)?.months ?? null
    const from = months != null ? monthsAgo(todayJST(), months) : null
    return all.filter(p =>
      p.m[metric] != null
      && (from == null || p.entryDate >= from)
      && (!setup || (p.setup ?? NO_SETUP) === setup)
      && (!excludeSameDay || !p.sameDay),
    )
  }, [all, metric, period, setup, excludeSameDay])

  const corrs = useMemo(() => correlations(ps, metric), [ps, metric])
  const ys = ps.map(p => p.m[metric] as number)
  const sameDayCount = all.filter(p => p.sameDay).length

  const current: Sel = sel ?? { kind: 'num', key: String((corrs.find(c => c.rho != null && c.n >= LOW_N) ?? corrs.find(c => c.rho != null))?.f.key ?? NUM_FEATURES[0].key) }
  const metricDef = METRICS.find(m => m.key === metric)!

  return (
    <div className="space-y-4">
      {/* 絞り込み */}
      <div className="flex flex-wrap items-center gap-2">
        <Seg value={metric} options={METRICS} onChange={setMetric} />
        <Seg value={period} options={PERIODS} onChange={setPeriod} />
        <select
          value={setup}
          onChange={e => setSetup(e.target.value)}
          className="text-caption px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)]"
          aria-label="Setup で絞り込み"
        >
          <option value="">Setup: すべて</option>
          {setupOptions.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="inline-flex items-center gap-1 text-caption text-[var(--text-secondary)] cursor-pointer">
          <input type="checkbox" checked={excludeSameDay} onChange={e => setExcludeSameDay(e.target.checked)} />
          同日決済を除く（{sameDayCount}）
        </label>
      </div>

      <p className="text-caption text-[var(--text-secondary)] num">
        建玉 <strong className="text-[var(--text-primary)]">{ps.length}</strong> 件 ・
        勝率 <strong className="text-[var(--text-primary)]">{fmtPct(ys.length ? ys.filter(y => y > 0).length / ys.length : null)}</strong> ・
        中央 <strong className="text-[var(--text-primary)]">{fmtR(median(ys))}</strong> ・
        平均 {fmtR(ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null)}
        <span className="ml-2 text-[var(--text-muted)]">物差し = {metricDef.label}（{metricDef.note}）。1R = 買う前日の ATR14</span>
      </p>

      {ps.length === 0 ? (
        <p className="text-small text-[var(--text-muted)]">対象の建玉がありません。</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <ListA
            corrs={corrs} ps={ps} metric={metric} current={current} onPick={setSel}
            exportText={() => exportForChat(ps, metric, [
              PERIODS.find(p => p.key === period)!.label,
              setup ? `Setup = ${setup}` : 'Setup すべて',
              excludeSameDay ? '同日決済を除く' : '同日決済を含む',
            ])}
          />
          <DetailB ps={ps} metric={metric} current={current} onSelect={onSelect} />
        </div>
      )}

      <p className="text-caption text-[var(--text-muted)]">
        件数が少ないうちは傾向の目安。100 件を超えたら見直す。{NUM_FEATURES.length} 列を同時に見ているので、偶然でも 1〜2 本は強く見える（p 値は出していない）。
      </p>
    </div>
  )
}

// ── A. 効き方の一覧 ─────────────────────────────────────────────────

function ListA({ corrs, ps, metric, current, onPick, exportText }: {
  corrs: ReturnType<typeof correlations>
  ps: Position[]
  metric: Metric
  current: Sel
  onPick: (s: Sel) => void
  exportText: () => string
}) {
  // コピーできなかった環境（権限なし・http など）では本文を出して手でコピーしてもらう
  const [copy, setCopy] = useState<{ state: 'idle' | 'done' } | { state: 'manual'; text: string }>({ state: 'idle' })
  async function doCopy() {
    const text = exportText()
    try {
      await navigator.clipboard.writeText(text)
      setCopy({ state: 'done' })
      setTimeout(() => setCopy(c => (c.state === 'done' ? { state: 'idle' } : c)), 2000)
    } catch {
      setCopy({ state: 'manual', text })
    }
  }
  const maxAbs = Math.max(0.3, ...corrs.map(c => Math.abs(c.rho ?? 0)))
  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="text-small font-medium text-[var(--text-primary)]">効き方の一覧</h3>
        <button
          onClick={doCopy}
          title="列の中身・n・rho・3 分割の成績を Markdown でコピー（AI チャットに貼って分析させる用）"
          className="text-caption px-2 py-0.5 rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-primary)]"
        >
          {copy.state === 'done' ? 'コピーしました' : 'チャット用にコピー'}
        </button>
      </div>
      {copy.state === 'manual' && (
        <div className="mb-3">
          <p className="text-caption text-[var(--text-muted)] mb-1">自動でコピーできませんでした。下を全選択してコピーしてください。</p>
          <textarea
            readOnly
            value={copy.text}
            rows={8}
            onFocus={e => e.currentTarget.select()}
            className="w-full text-caption font-mono border border-[var(--border-strong)] rounded-lg p-2 bg-[var(--bg-primary)]"
          />
          <button onClick={() => setCopy({ state: 'idle' })} className="text-caption text-[var(--text-secondary)] underline">閉じる</button>
        </div>
      )}
      <p className="text-caption text-[var(--text-muted)] mb-3">
        順位相関 rho。<span style={{ color: LOSS }}>赤</span> = 値が大きいほど悪い、<span style={{ color: WIN }}>青</span> = 大きいほど良い。クリックで右に中身。
      </p>
      <ul className="space-y-0.5">
        {corrs.map(c => {
          const active = current.kind === 'num' && current.key === c.f.key
          const low = c.n < LOW_N
          const w = c.rho != null ? (Math.abs(c.rho) / maxAbs) * 50 : 0
          return (
            <li key={String(c.f.key)}>
              <button
                onClick={() => onPick({ kind: 'num', key: String(c.f.key) })}
                className={`w-full grid grid-cols-[7.5rem_1fr_6.5rem] items-center gap-2 px-1.5 py-1 rounded text-left text-caption ${
                  active ? 'bg-[var(--sem-focus-bg)]' : 'hover:bg-[var(--bg-primary)]'
                }`}
                style={{ opacity: low ? 0.55 : 1 }}
                aria-pressed={active}
              >
                <span className="truncate text-[var(--text-primary)]" title={String(c.f.key)}>{c.f.label}</span>
                <span className="relative h-3">
                  <span className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
                  {c.rho != null && (
                    <span
                      className="absolute inset-y-0 rounded-sm"
                      style={{
                        background: c.rho < 0 ? LOSS : WIN,
                        width: `${w}%`,
                        left: c.rho < 0 ? `${50 - w}%` : '50%',
                      }}
                    />
                  )}
                </span>
                <span className="num text-right text-[var(--text-secondary)] whitespace-nowrap">
                  {c.rho != null ? `${c.rho > 0 ? '+' : ''}${c.rho.toFixed(3)}` : '—'}
                  <span className="text-[var(--text-muted)]"> n={c.n}</span>
                  {low && <span className="block text-[10px] text-[var(--text-muted)]">件数が少ない</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <h4 className="text-caption font-medium text-[var(--text-primary)] mt-4 mb-1">区分</h4>
      <div className="space-y-2">
        {CAT_FEATURES.map(f => {
          const { buckets } = catBuckets(ps, f, metric)
          const active = current.kind === 'cat' && current.key === f.key
          return (
            <button
              key={String(f.key)}
              onClick={() => onPick({ kind: 'cat', key: String(f.key) })}
              aria-pressed={active}
              className={`w-full text-left rounded-lg border px-2 py-1.5 ${
                active ? 'border-[var(--sem-focus-fg)] bg-[var(--sem-focus-bg)]' : 'border-[var(--border)] hover:bg-[var(--bg-primary)]'
              }`}
            >
              <div className="text-caption text-[var(--text-primary)] mb-0.5">{f.label}</div>
              {buckets.length === 0 ? (
                <div className="text-caption text-[var(--text-muted)]">値なし</div>
              ) : (
                <table className="w-full text-caption num">
                  <tbody>
                    {buckets.map(b => (
                      <tr key={b.label} className="text-[var(--text-secondary)]">
                        <td className="w-16">{b.label}</td>
                        <td>n={b.n}</td>
                        <td>勝率 {fmtPct(b.winRate)}</td>
                        <td className="text-right">中央 {fmtR(b.median)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── B. 列の中身 ─────────────────────────────────────────────────────

function Cards({ buckets }: { buckets: Bucket[] }) {
  if (buckets.length === 0) return null
  // 一番悪いカード: 中央 R が最小（同値なら勝率が低いほう）
  let worst = -1
  if (buckets.length > 1) {
    worst = 0
    buckets.forEach((b, i) => {
      const w = buckets[worst]
      if ((b.median ?? Infinity) < (w.median ?? Infinity)
        || (b.median === w.median && (b.winRate ?? 1) < (w.winRate ?? 1))) worst = i
    })
  }
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(buckets.length, 3)}, minmax(0, 1fr))` }}>
      {buckets.map((b, i) => (
        <div
          key={b.label}
          className="rounded-lg border px-3 py-2"
          style={i === worst
            ? { background: 'var(--sem-weak-bg)', borderColor: 'var(--sem-weak-bd, var(--border))' }
            : { background: 'var(--bg-card)', borderColor: 'var(--border)' }}
        >
          <div className="text-caption text-[var(--text-secondary)] num">
            <span className="font-medium text-[var(--text-primary)]">{b.label}</span>{b.range && ` ${b.range}`} ・ {b.n} 件
          </div>
          <div className="text-title font-medium text-[var(--text-primary)] num">勝率 {fmtPct(b.winRate)}</div>
          <div className="text-caption text-[var(--text-secondary)] num">
            中央 {fmtR(b.median)}
            <span className="ml-2 text-[var(--text-muted)]">平均 {fmtR(b.mean)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

const W = 640
const H = 280
const PAD = { l: 44, r: 12, t: 12, b: 34 }

function niceTicks(min: number, max: number, count = 5): number[] {
  const span = max - min
  if (!(span > 0)) return [min]
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? raw
  const out: number[] = []
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(10)))
  return out
}

function Mark({ cx, cy, win, active }: { cx: number; cy: number; win: boolean; active: boolean }) {
  const s = active ? 6.5 : 5
  // 勝ち = 青い丸、負け = 赤い三角（色だけで区別しない）
  return win ? (
    <circle cx={cx} cy={cy} r={s - 0.5} style={{ fill: WIN, fillOpacity: 0.8, stroke: 'var(--bg-card)', strokeWidth: 1.5 }} />
  ) : (
    <path
      d={`M${cx},${cy - s} L${cx + s * 0.95},${cy + s * 0.7} L${cx - s * 0.95},${cy + s * 0.7} Z`}
      style={{ fill: LOSS, fillOpacity: 0.8, stroke: 'var(--bg-card)', strokeWidth: 1.5 }}
    />
  )
}

type Hover = { p: Position; sx: number; sy: number; xLabel: string; y: number }

function Tooltip({ h }: { h: Hover }) {
  return (
    <div
      className="absolute pointer-events-none bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-md shadow-sm px-2 py-1 text-caption num text-[var(--text-primary)] whitespace-nowrap"
      style={{
        left: `${(h.sx / W) * 100}%`,
        top: `${(h.sy / H) * 100}%`,
        transform: `translate(${h.sx > W * 0.65 ? 'calc(-100% - 10px)' : '10px'}, -50%)`,
      }}
    >
      <span className="font-medium">{h.p.companyName ?? h.p.ticker}</span>
      <span className="text-[var(--text-muted)] ml-1">{h.p.entryDate}</span>
      <div>{h.xLabel} → {fmtR(h.y)}</div>
    </div>
  )
}

function yScale(ys: number[]) {
  const yMin = Math.min(-1, ...ys)
  const yMax = Math.max(1, ...ys)
  const pad = (yMax - yMin) * 0.05
  const lo = yMin - pad, hi = yMax + pad
  return { lo, hi, y: (v: number) => H - PAD.b - (v - lo) / (hi - lo) * (H - PAD.t - PAD.b) }
}

function YAxis({ lo, hi, y }: ReturnType<typeof yScale>) {
  return (
    <>
      {niceTicks(lo, hi).map(v => (
        <g key={`y${v}`}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--border)', strokeWidth: 0.5 }} />
          <text x={PAD.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" style={{ fill: 'var(--text-muted)' }}>{v}R</text>
        </g>
      ))}
      {/* 縦軸 0 の基準線 */}
      <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} style={{ stroke: 'var(--text-secondary)', strokeWidth: 1.25 }} />
    </>
  )
}

function Scatter({ pts, f, metricLabel, onSelect }: {
  pts: Pt[]
  f: NumFeature
  metricLabel: string
  onSelect?: (id: number) => void
}) {
  const [hover, setHover] = useState<Hover | null>(null)
  const xs = pts.map(p => p.x)
  // 外れ値で軸が潰れないよう 1〜99 パーセンタイルで切り、はみ出した点は端に寄せる
  let xLo = quantile(xs, 0.01) ?? 0
  let xHi = quantile(xs, 0.99) ?? 1
  if (!(xHi > xLo)) { xLo -= 1; xHi += 1 }
  const xPad = (xHi - xLo) * 0.04
  const lo = xLo - xPad, hi = xHi + xPad
  const x = (v: number) => PAD.l + (Math.min(Math.max(v, xLo), xHi) - lo) / (hi - lo) * (W - PAD.l - PAD.r)
  const ys = yScale(pts.map(p => p.y))
  const med = median(xs)
  const clipped = pts.filter(p => p.x < xLo || p.x > xHi).length

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${f.label} と ${metricLabel} の散布図`}>
        <YAxis {...ys} />
        {niceTicks(lo, hi).map(v => (
          <g key={`x${v}`}>
            <line x1={x(v)} x2={x(v)} y1={PAD.t} y2={H - PAD.b} style={{ stroke: 'var(--border)', strokeWidth: 0.5 }} />
            <text x={x(v)} y={H - PAD.b + 14} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>{fmtX(v, f.unit)}</text>
          </g>
        ))}
        {med != null && (
          <>
            <line x1={x(med)} x2={x(med)} y1={PAD.t} y2={H - PAD.b} style={{ stroke: 'var(--text-muted)', strokeWidth: 1, strokeDasharray: '4 3' }} />
            <text x={x(med) + 4} y={PAD.t + 10} fontSize="10" style={{ fill: 'var(--text-muted)' }}>中央 {fmtX(med, f.unit)}</text>
          </>
        )}
        <text x={(W + PAD.l) / 2} y={H - 4} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-secondary)' }}>{f.label}（{String(f.key)}）</text>
        <text x={10} y={(H - PAD.b + PAD.t) / 2} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-secondary)' }}
              transform={`rotate(-90 10 ${(H - PAD.b + PAD.t) / 2})`}>{metricLabel}</text>
        {pts.map(q => {
          const cx = x(q.x), cy = ys.y(q.y)
          const active = hover?.p.id === q.p.id
          return (
            <g key={q.p.id}
               onMouseEnter={() => setHover({ p: q.p, sx: cx, sy: cy, xLabel: fmtX(q.x, f.unit), y: q.y })}
               onMouseLeave={() => setHover(h => (h?.p.id === q.p.id ? null : h))}
               onClick={() => onSelect?.(q.p.id)}
               style={{ cursor: onSelect ? 'pointer' : undefined }}>
              <circle cx={cx} cy={cy} r={10} style={{ fill: 'transparent' }} />
              <Mark cx={cx} cy={cy} win={q.y > 0} active={active} />
            </g>
          )
        })}
      </svg>
      {hover && <Tooltip h={hover} />}
      {clipped > 0 && (
        <p className="text-caption text-[var(--text-muted)]">横軸は 1〜99 パーセンタイルで切っています（はみ出した {clipped} 件は端に寄せて表示）。</p>
      )}
    </div>
  )
}

function Strip({ pts, cats, metricLabel, onSelect }: {
  pts: CatPt[]
  cats: string[]
  metricLabel: string
  onSelect?: (id: number) => void
}) {
  const [hover, setHover] = useState<Hover | null>(null)
  const ys = yScale(pts.map(p => p.y))
  const band = (W - PAD.l - PAD.r) / Math.max(cats.length, 1)
  // 同じ区分の点は id から決まる横ずれで散らす（再描画で動かない）
  const jitter = (id: number) => (((id * 2654435761) % 1000) / 1000 - 0.5) * band * 0.5
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`区分ごとの ${metricLabel}`}>
        <YAxis {...ys} />
        {cats.map((c, i) => {
          const cx0 = PAD.l + band * (i + 0.5)
          const g = pts.filter(p => p.cat === c).map(p => p.y)
          const m = median(g)
          return (
            <g key={c}>
              <text x={cx0} y={H - PAD.b + 14} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-secondary)' }}>{c}</text>
              {m != null && (
                <line x1={cx0 - band * 0.32} x2={cx0 + band * 0.32} y1={ys.y(m)} y2={ys.y(m)}
                      style={{ stroke: 'var(--text-primary)', strokeWidth: 2 }} />
              )}
            </g>
          )
        })}
        <text x={10} y={(H - PAD.b + PAD.t) / 2} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-secondary)' }}
              transform={`rotate(-90 10 ${(H - PAD.b + PAD.t) / 2})`}>{metricLabel}</text>
        {pts.map(q => {
          const i = cats.indexOf(q.cat)
          const cx = PAD.l + band * (i + 0.5) + jitter(q.p.id)
          const cy = ys.y(q.y)
          return (
            <g key={q.p.id}
               onMouseEnter={() => setHover({ p: q.p, sx: cx, sy: cy, xLabel: q.cat, y: q.y })}
               onMouseLeave={() => setHover(h => (h?.p.id === q.p.id ? null : h))}
               onClick={() => onSelect?.(q.p.id)}
               style={{ cursor: onSelect ? 'pointer' : undefined }}>
              <circle cx={cx} cy={cy} r={10} style={{ fill: 'transparent' }} />
              <Mark cx={cx} cy={cy} win={q.y > 0} active={hover?.p.id === q.p.id} />
            </g>
          )
        })}
      </svg>
      {hover && <Tooltip h={hover} />}
      <p className="text-caption text-[var(--text-muted)]">横線 = 区分ごとの中央値。</p>
    </div>
  )
}

function DetailB({ ps, metric, current, onSelect }: {
  ps: Position[]
  metric: Metric
  current: Sel
  onSelect?: (id: number) => void
}) {
  const metricLabel = `${METRICS.find(m => m.key === metric)!.label} (R)`

  if (current.kind === 'cat') {
    const f = CAT_FEATURES.find(c => c.key === current.key) as CatFeature
    const { buckets, pts } = catBuckets(ps, f, metric)
    return (
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-3">
        <h3 className="text-small font-medium text-[var(--text-primary)]">
          {f.label}<span className="ml-2 text-caption font-normal text-[var(--text-muted)]">{String(f.key)} ・ n={pts.length}</span>
        </h3>
        <Cards buckets={buckets} />
        {pts.length > 0 && <Strip pts={pts} cats={buckets.map(b => b.label)} metricLabel={metricLabel} onSelect={onSelect} />}
        <Legend onSelect={!!onSelect} />
      </div>
    )
  }

  const f = NUM_FEATURES.find(n => n.key === current.key) as NumFeature
  const pts = pointsFor(ps, f, metric)
  const buckets = tertiles(pts, f)
  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-3">
      <h3 className="text-small font-medium text-[var(--text-primary)]">
        {f.label}<span className="ml-2 text-caption font-normal text-[var(--text-muted)]">{String(f.key)} ・ n={pts.length}{pts.length < LOW_N ? '（件数が少ない）' : ''}</span>
      </h3>
      {pts.length < 3 ? (
        <p className="text-small text-[var(--text-muted)]">値のある建玉が少なすぎて分けられません。</p>
      ) : (
        <>
          <Cards buckets={buckets} />
          {f.note && <p className="text-caption text-[var(--sem-watch-fg)]">注意: {f.note}</p>}
          <Scatter pts={pts} f={f} metricLabel={metricLabel} onSelect={onSelect} />
        </>
      )}
      <Legend onSelect={!!onSelect} />
    </div>
  )
}

function Legend({ onSelect }: { onSelect: boolean }) {
  return (
    <p className="text-caption text-[var(--text-muted)]">
      <span style={{ color: WIN }}>●</span> 勝ち（&gt; 0）　<span style={{ color: LOSS }}>▲</span> 負け（≤ 0）。
      件数がほぼ 3 等分になるよう順位で分けています。平均は大勝ち 1 件で大きく動くので中央 R を見てください。
      {onSelect && ' 点をクリックで決済済み一覧のその建玉へ。'}
    </p>
  )
}
