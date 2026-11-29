'use client'

// サイズの歪み: R（ATR 基準）では勝っているのに円で負ける、を見える形にする。
//   1R の円 = 株数 × 買う前日の ATR14。建玉ごとにこれがばらばらだと、R の成績と円の成績がずれる。
//   実際の円 = 全部を同じ 1R（平均）で張った場合の円 + サイズの配り方の効果 Σ R ×（1R の円 − 平均）
// 集計は lib/entryStats.ts の sizeStats / fixedSizeRun。

import { useMemo, useState } from 'react'
import { Trade } from '@/types/trades'
import { toPositions } from '@/lib/entryFeatures'
import { SizeRow, fixedSizeRun, sizeStats } from '@/lib/entryStats'

const WIN = 'var(--sem-focus-fg)'
const LOSS = 'var(--negative)'
const YEN_LINE = 'var(--sem-watch-fg)'

function yen(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}¥${Math.abs(Math.round(v)).toLocaleString('ja-JP')}`
}
function yenPlain(v: number): string {
  return `¥${Math.round(v).toLocaleString('ja-JP')}`
}
function rr(v: number | null, d = 2): string {
  return v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}R`
}
function nameOf(x: SizeRow): string {
  return `${x.p.companyName ?? x.p.ticker} ${x.p.entryDate.slice(2)}`
}

const W = 640
const PAD = { l: 52, r: 60, t: 12, b: 8 }

function niceStep(span: number, count = 4): number {
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? raw
}
function ticks(lo: number, hi: number, count = 4): number[] {
  if (!(hi > lo)) return [lo]
  const st = niceStep(hi - lo, count)
  const out: number[] = []
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(Number(v.toFixed(10)))
  return out
}

/** 決済日順の累積 R（左軸）と累積円（右軸）、その下に 1R の円の棒 */
function CumulativeChart({ rows, onSelect }: { rows: SizeRow[]; onSelect?: (id: number) => void }) {
  const [hover, setHover] = useState<number | null>(null)
  const H1 = 220, H2 = 90, GAP = 18, H = H1 + GAP + H2 + 22
  const cumR: number[] = [], cumY: number[] = []
  rows.reduce((a, x) => { cumR.push(a + x.r); return a + x.r }, 0)
  rows.reduce((a, x) => { cumY.push(a + x.yen); return a + x.yen }, 0)
  const n = rows.length
  const x = (i: number) => PAD.l + (n <= 1 ? 0.5 : i / (n - 1)) * (W - PAD.l - PAD.r)
  // 左右の軸は 0 の位置を揃える（同じ高さの線で「0 より上か下か」を比べられるように）
  const rLo = Math.min(0, ...cumR), rHi = Math.max(0, ...cumR)
  const yLo = Math.min(0, ...cumY), yHi = Math.max(0, ...cumY)
  const negFrac = Math.max(rLo / (rLo - rHi || 1), yLo / (yLo - yHi || 1))
  const rSpan = (Math.max(rHi / (1 - negFrac || 1), -rLo / (negFrac || 1)) || 1) * 1.06
  const ySpan = (Math.max(yHi / (1 - negFrac || 1), -yLo / (negFrac || 1)) || 1) * 1.06
  const R0 = -negFrac * rSpan, R1 = (1 - negFrac) * rSpan
  const Y0 = -negFrac * ySpan, Y1 = (1 - negFrac) * ySpan
  const yR = (v: number) => PAD.t + (R1 - v) / (R1 - R0) * (H1 - PAD.t)
  const yY = (v: number) => PAD.t + (Y1 - v) / (Y1 - Y0) * (H1 - PAD.t)
  const kMax = Math.max(...rows.map(r => r.k))
  const top2 = H1 + GAP
  const yK = (v: number) => top2 + H2 - (v / kMax) * H2
  const bw = Math.max(2, (W - PAD.l - PAD.r) / Math.max(n, 1) * 0.7)
  const path = (vals: number[], f: (v: number) => number) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${f(v)}`).join(' ')
  const h = hover != null ? rows[hover] : null

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="決済日順の累積 R と累積円、1R の円">
        {ticks(R0, R1).map(v => (
          <g key={`r${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yR(v)} y2={yR(v)} style={{ stroke: 'var(--border)', strokeWidth: v === 0 ? 1.25 : 0.5 }} />
            <text x={PAD.l - 6} y={yR(v) + 3} textAnchor="end" fontSize="10" style={{ fill: WIN }}>{v}R</text>
          </g>
        ))}
        {ticks(Y0, Y1).map(v => (
          <text key={`y${v}`} x={W - PAD.r + 6} y={yY(v) + 3} fontSize="10" style={{ fill: YEN_LINE }}>
            {Math.abs(v) >= 10000 ? `${(v / 10000).toFixed(0)}万` : v.toFixed(0)}
          </text>
        ))}
        <path d={path(cumR, yR)} style={{ fill: 'none', stroke: WIN, strokeWidth: 2 }} />
        <path d={path(cumY, yY)} style={{ fill: 'none', stroke: YEN_LINE, strokeWidth: 2, strokeDasharray: '5 3' }} />
        <text x={PAD.l + 4} y={PAD.t + 10} fontSize="10" style={{ fill: WIN }}>━ 累積 R（左）</text>
        <text x={PAD.l + 96} y={PAD.t + 10} fontSize="10" style={{ fill: YEN_LINE }}>╍ 累積 円（右）</text>

        {/* 1R の円 */}
        <text x={PAD.l - 6} y={top2 + 8} textAnchor="end" fontSize="10" style={{ fill: 'var(--text-muted)' }}>1R の円</text>
        <line x1={PAD.l} x2={W - PAD.r} y1={top2 + H2} y2={top2 + H2} style={{ stroke: 'var(--border-strong)', strokeWidth: 1 }} />
        {ticks(0, kMax, 2).filter(v => v > 0).map(v => (
          <g key={`k${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yK(v)} y2={yK(v)} style={{ stroke: 'var(--border)', strokeWidth: 0.5 }} />
            <text x={W - PAD.r + 6} y={yK(v) + 3} fontSize="10" style={{ fill: 'var(--text-muted)' }}>{(v / 10000).toFixed(v < 10000 ? 1 : 0)}万</text>
          </g>
        ))}
        {rows.map((r, i) => (
          <rect key={r.p.id} x={x(i) - bw / 2} y={yK(r.k)} width={bw} height={top2 + H2 - yK(r.k)}
                style={{ fill: r.r > 0 ? WIN : LOSS, fillOpacity: hover === i ? 1 : 0.6 }} />
        ))}
        <text x={(W + PAD.l - PAD.r) / 2} y={H - 4} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-secondary)' }}>
          決済日順（左が古い）。棒の色 = その建玉の勝ち負け
        </text>

        {/* 当たり判定: 縦の帯 */}
        {rows.map((r, i) => (
          <rect key={`hit${r.p.id}`} x={x(i) - (W - PAD.l - PAD.r) / Math.max(n, 1) / 2} y={PAD.t}
                width={(W - PAD.l - PAD.r) / Math.max(n, 1)} height={top2 + H2 - PAD.t}
                style={{ fill: 'transparent', cursor: onSelect ? 'pointer' : undefined }}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(v => (v === i ? null : v))}
                onClick={() => onSelect?.(r.p.id)} />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={top2 + H2} style={{ stroke: 'var(--text-muted)', strokeWidth: 1, strokeDasharray: '3 3', pointerEvents: 'none' }} />}
      </svg>
      {h && hover != null && (
        <div
          className="absolute pointer-events-none bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-md shadow-sm px-2 py-1 text-caption num text-[var(--text-primary)] whitespace-nowrap"
          style={{ left: `${(x(hover) / W) * 100}%`, top: 8, transform: `translate(${x(hover) > W * 0.6 ? 'calc(-100% - 8px)' : '8px'}, 0)` }}
        >
          <div className="font-medium">{nameOf(h)}</div>
          <div className="text-[var(--text-muted)]">決済 {h.p.exitDate}</div>
          <div>{rr(h.r)} × 1R {yenPlain(h.k)} = {yen(h.yen)}</div>
          <div className="text-[var(--text-muted)]">累積 {rr(cumR[hover], 1)} / {yen(cumY[hover])}</div>
        </div>
      )}
    </div>
  )
}

/** 1R の円（対数軸）× R。前半 = ○、後半 = □ */
function SizeScatter({ rows, onSelect }: { rows: SizeRow[]; onSelect?: (id: number) => void }) {
  const [hover, setHover] = useState<SizeRow | null>(null)
  const H = 260, P = { l: 44, r: 12, t: 12, b: 34 }
  const lk = rows.map(r => Math.log10(r.k))
  const xLo = Math.min(...lk) - 0.05, xHi = Math.max(...lk) + 0.05
  const yLo = Math.min(-1, ...rows.map(r => r.r)) - 0.5, yHi = Math.max(1, ...rows.map(r => r.r)) + 0.5
  const x = (k: number) => P.l + (Math.log10(k) - xLo) / (xHi - xLo) * (W - P.l - P.r)
  const y = (v: number) => H - P.b - (v - yLo) / (yHi - yLo) * (H - P.t - P.b)
  const xt = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].filter(v => Math.log10(v) >= xLo && Math.log10(v) <= xHi)
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="1R の円と R の散布図">
        {ticks(yLo, yHi, 5).map(v => (
          <g key={`y${v}`}>
            <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--border)', strokeWidth: 0.5 }} />
            <text x={P.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" style={{ fill: 'var(--text-muted)' }}>{v}R</text>
          </g>
        ))}
        <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} style={{ stroke: 'var(--text-secondary)', strokeWidth: 1.25 }} />
        {xt.map(v => (
          <g key={`x${v}`}>
            <line x1={x(v)} x2={x(v)} y1={P.t} y2={H - P.b} style={{ stroke: 'var(--border)', strokeWidth: 0.5 }} />
            <text x={x(v)} y={H - P.b + 14} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-muted)' }}>{v >= 10000 ? `${v / 10000}万` : `${v / 1000}千`}</text>
          </g>
        ))}
        <text x={(W + P.l) / 2} y={H - 4} textAnchor="middle" fontSize="10" style={{ fill: 'var(--text-secondary)' }}>1R の円（対数軸）= 株数 × ATR14</text>
        {rows.map(r => {
          const cx = x(r.k), cy = y(r.r), c = r.r > 0 ? WIN : LOSS, s = hover?.p.id === r.p.id ? 6 : 4.5
          return (
            <g key={r.p.id} onMouseEnter={() => setHover(r)} onMouseLeave={() => setHover(h => (h?.p.id === r.p.id ? null : h))}
               onClick={() => onSelect?.(r.p.id)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
              <circle cx={cx} cy={cy} r={10} style={{ fill: 'transparent' }} />
              {r.h1
                ? <circle cx={cx} cy={cy} r={s} style={{ fill: 'var(--bg-card)', stroke: c, strokeWidth: 2 }} />
                : <rect x={cx - s} y={cy - s} width={s * 2} height={s * 2} style={{ fill: c, fillOpacity: 0.8, stroke: 'var(--bg-card)', strokeWidth: 1 }} />}
            </g>
          )
        })}
      </svg>
      {hover && (
        <div
          className="absolute pointer-events-none bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-md shadow-sm px-2 py-1 text-caption num text-[var(--text-primary)] whitespace-nowrap"
          style={{ left: `${(x(hover.k) / W) * 100}%`, top: `${(y(hover.r) / H) * 100}%`, transform: `translate(${x(hover.k) > W * 0.6 ? 'calc(-100% - 10px)' : '10px'}, -50%)` }}
        >
          <div className="font-medium">{nameOf(hover)}（{hover.h1 ? '前半' : '後半'}）</div>
          <div>{rr(hover.r)} × 1R {yenPlain(hover.k)} = {yen(hover.yen)}</div>
        </div>
      )}
      <p className="text-caption text-[var(--text-muted)]">
        ○ = 前半、■ = 後半（建玉を買った日順に半分）。<span style={{ color: WIN }}>青</span> = 勝ち、<span style={{ color: LOSS }}>赤</span> = 負け。
        右に行くほど 1 回の負けで失う円が大きい。右下に赤が多いと、R の成績より円の成績が悪くなります。
      </p>
    </div>
  )
}

export default function SizeAnalysis({ trades, onSelect }: { trades: Trade[]; onSelect?: (tradeId: number) => void }) {
  const st = useMemo(() => sizeStats(toPositions(trades)), [trades])
  const [kInput, setKInput] = useState('')
  if (!st) return <p className="text-small text-[var(--text-muted)]">1R の円を出せる建玉（R と ATR がある決済済み）が足りません。</p>

  const kDefault = Math.round(st.meanK)
  const k = Number(kInput) > 0 ? Number(kInput) : kDefault
  const actual = (() => {
    const ys = st.rows.map(r => r.yen)
    const pos = ys.filter(v => v > 0).reduce((a, b) => a + b, 0), neg = -ys.filter(v => v < 0).reduce((a, b) => a + b, 0)
    let eq = 0, peak = 0, dd = 0
    for (const v of ys) { eq += v; peak = Math.max(peak, eq); dd = Math.min(dd, eq - peak) }
    return {
      total: st.yen, pf: neg > 0 ? pos / neg : null, maxDD: dd, worst: Math.min(...ys),
      h1: st.rows.filter(r => r.h1).reduce((a, r) => a + r.yen, 0), h2: st.rows.filter(r => !r.h1).reduce((a, r) => a + r.yen, 0),
    }
  })()
  const fixed = fixedSizeRun(st.rows, k)
  const effects = [...st.rows].sort((a, b) => a.effect - b.effect)
  const th = 'font-normal px-2 py-1 text-right'
  const td = 'px-2 py-1 text-right'

  return (
    <div className="space-y-4">
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-2">
        <h3 className="text-small font-medium text-[var(--text-primary)]">R と円のずれ</h3>
        <p className="text-body num text-[var(--text-primary)]">
          建玉 {st.n} 件 ・ 合計 <strong>{rr(st.sumR, 1)}</strong> ・ 円 <strong className={st.yen >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'}>{yen(st.yen)}</strong>
        </p>
        <p className="text-small num text-[var(--text-secondary)]">
          実際の円 {yen(st.yen)} = 全部を同じ 1R（平均 {yenPlain(st.meanK)}）で張った場合 {yen(st.equalSizeYen)}
          ＋ サイズの配り方の効果 <strong className={st.sizeEffect >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'}>{yen(st.sizeEffect)}</strong>
        </p>
        <p className="text-caption num text-[var(--text-muted)]">
          1R の円: 中央 {yenPlain(st.medianK)}・範囲 {yenPlain(st.minK)}〜{yenPlain(st.maxK)}（{(st.maxK / st.minK).toFixed(0)} 倍）。
          1R の円と R の順位相関 {st.rhoKR == null ? '—' : st.rhoKR.toFixed(2)}（マイナス = 大きく張った建玉ほど R が悪い）。
        </p>
      </div>

      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
        <h3 className="text-small font-medium text-[var(--text-primary)] mb-2">累積 R と累積円、1R の円</h3>
        <div className="max-w-[900px] mx-auto"><CumulativeChart rows={st.rows} onSelect={onSelect} /></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
          <h3 className="text-small font-medium text-[var(--text-primary)] mb-2">1R の円 × R</h3>
          <SizeScatter rows={st.rows} onSelect={onSelect} />
        </div>

        <div className="space-y-4 min-w-0">
          <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
            <h3 className="text-small font-medium text-[var(--text-primary)] mb-2">1R の円で 3 分割した R の成績</h3>
            <div className="overflow-x-auto"><table className="w-full text-caption num">
              <thead className="text-[var(--text-muted)]">
                <tr><th className="font-normal px-2 py-1 text-left">1R の円</th><th className={th}>n</th><th className={th}>勝率</th><th className={th}>中央</th><th className={th}>合計</th><th className={th}>大負け</th></tr>
              </thead>
              <tbody>
                {st.byK.map(b => (
                  <tr key={b.label} className="border-t border-[var(--border)]">
                    <td className="px-2 py-1 text-[var(--text-primary)]">{b.label} {b.range}</td>
                    <td className={td}>{b.n}</td>
                    <td className={td}>{b.winRate == null ? '—' : `${Math.round(b.winRate * 100)}%`}</td>
                    <td className={td}>{rr(b.median)}</td>
                    <td className={td} style={{ color: b.sum >= 0 ? 'var(--positive)' : LOSS }}>{rr(b.sum, 1)}</td>
                    <td className={td}>{b.nBig}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>

          <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
            <h3 className="text-small font-medium text-[var(--text-primary)] mb-1">サイズ効果の大きい建玉</h3>
            <p className="text-caption text-[var(--text-muted)] mb-2">効果 = R ×（1R の円 − 平均）。マイナス = 張り方のせいで円の成績を下げた</p>
            <div className="overflow-x-auto"><table className="w-full text-caption num">
              <tbody>
                {[...effects.slice(0, 5), ...effects.slice(-3).reverse()].map((r, i) => (
                  <tr key={r.p.id} className={`border-t border-[var(--border)] ${onSelect ? 'cursor-pointer hover:bg-[var(--bg-primary)]' : ''} ${i === 5 ? 'border-t-2' : ''}`}
                      onClick={() => onSelect?.(r.p.id)}>
                    <td className="px-2 py-1 text-[var(--text-primary)] whitespace-nowrap">{nameOf(r)}</td>
                    <td className={td}>{rr(r.r, 1)}</td>
                    <td className={`${td} text-[var(--text-muted)]`}>1R {yenPlain(r.k)}</td>
                    <td className={td} style={{ color: r.effect >= 0 ? 'var(--positive)' : LOSS }}>{yen(r.effect)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        </div>
      </div>

      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h3 className="text-small font-medium text-[var(--text-primary)] mr-auto">1R を一定の円に揃えた場合</h3>
          <label className="text-caption text-[var(--text-secondary)]">
            1R =
            <input
              type="number" inputMode="numeric" min={1000} step={1000}
              value={kInput} placeholder={String(kDefault)} onChange={e => setKInput(e.target.value)}
              className="ml-1 w-28 px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] num"
            /> 円
          </label>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-caption num">
          <thead className="text-[var(--text-muted)]">
            <tr><th className="font-normal px-2 py-1 text-left">張り方</th><th className={th}>合計</th><th className={th}>PF</th><th className={th}>最大 DD</th><th className={th}>最悪の 1 件</th><th className={th}>前半</th><th className={th}>後半</th></tr>
          </thead>
          <tbody>
            {[{ label: '実際', v: actual }, { label: `1R = ${yenPlain(k)} 固定`, v: fixed }].map(({ label, v }) => (
              <tr key={label} className="border-t border-[var(--border)]">
                <td className="px-2 py-1 text-[var(--text-primary)]">{label}</td>
                <td className={td} style={{ color: v.total >= 0 ? 'var(--positive)' : LOSS }}>{yen(v.total)}</td>
                <td className={td}>{v.pf == null ? '—' : v.pf.toFixed(2)}</td>
                <td className={td}>{yen(v.maxDD)}</td>
                <td className={td}>{yen(v.worst)}</td>
                <td className={td}>{yen(v.h1)}</td>
                <td className={td}>{yen(v.h2)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="text-caption text-[var(--text-muted)] mt-2">
          株数 = 1R の円 ÷ 前日の ATR14 にすると、同じ R が同じ円になります。値動きの小さい銘柄では株数が膨らむので、建玉額の上限も決めてください。
          既定値は実際の 1R の円の平均（同じ平均リスクで張った場合）。最大 DD は決済日順。
        </p>
      </div>
    </div>
  )
}
