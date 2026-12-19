'use client'

// Strength (試作) の横棒パネル 1 枚。Theme Returns の横棒と同じ並べ方。
//   棒 = RS の中央値。50 (市場の真ん中) を境に、上は右へ緑・下は左へ赤。
//   ● = 上位 25% の線 (75 パーセンタイル)。棒の先から ● までの細い線が長いほど、強さが一部の銘柄に偏っている。
// 行をクリックすると onSelect (親が横棒の下に銘柄一覧を開く)。
// 目盛りは 0〜100 で固定 (パネル・期間・日をまたいで比べられる)。中央値の大きい順。
// 2 枚並べて使い、同じ行にマウスを乗せると、もう 1 枚の同じ行も強調する。

import { useMemo, useState } from 'react'
import Segmented from '@/components/shared/Segmented'
import { STRENGTH_THIN_MIN, type StrengthStat } from '@/lib/strengthStats'

export type StrengthRow<P extends string> = {
  key: string
  name: string
  /** 名前の左の点の色 (無ければ出さない) */
  dot?: string
  /** 名前の右に小さく出す補足 */
  sub?: string
  byPeriod: Record<P, StrengthStat | undefined>
}

const ROW_H = 24

function fmt(v: number | null | undefined): string {
  return v == null || !Number.isFinite(v) ? '—' : v.toFixed(0)
}

function color(v: number | null | undefined): string {
  if (v == null || Math.round(v) === 50) return 'var(--text-secondary)'
  return v > 50 ? 'var(--positive)' : 'var(--negative)'
}

export default function StrengthBars<P extends string>({
  rows,
  period,
  periods,
  onPeriod,
  hovered,
  onHover,
  label,
  loading,
  selected,
  onSelect,
}: {
  rows: StrengthRow<P>[]
  period: P
  periods: { key: P; label: string }[]
  onPeriod: (p: P) => void
  hovered: string | null
  onHover: (key: string | null) => void
  label: string
  /** その期間のデータを読み込み中 */
  loading?: boolean
  selected: string | null
  onSelect: (key: string) => void
}) {
  const [tipKey, setTipKey] = useState<string | null>(null)

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const sa = a.byPeriod[period]
        const sb = b.byPeriod[period]
        const va = sa?.median ?? null
        const vb = sb?.median ?? null
        if (va == null && vb == null) return 0
        if (va == null) return 1
        if (vb == null) return -1
        return vb - va || (sb?.p75 ?? 0) - (sa?.p75 ?? 0)
      }),
    [rows, period],
  )

  const tipIndex = tipKey ? sorted.findIndex(r => r.key === tipKey) : -1
  const tipRow = tipIndex >= 0 ? sorted[tipIndex] : null
  const tipAbove = tipIndex >= 0 && tipIndex > sorted.length - 8 && tipIndex > 6

  const cols = 'grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_2rem_2rem_1.75rem] gap-x-1.5 @md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2.5rem_2.5rem_2rem] @md:gap-x-2'
  const periodLabel = periods.find(p => p.key === period)?.label

  return (
    <div className="@container min-w-0 rounded-lg border-[0.5px] border-[var(--border)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-caption text-[var(--text-muted)]">
          Sorted by <span className="text-[var(--text-secondary)] font-medium">{periodLabel} 中央値</span>
        </span>
        <Segmented<P> label={`${label} period`} value={period} options={periods} onChange={onPeriod} />
      </div>

      <div className={`grid ${cols} pb-1 border-b-[0.5px] border-[var(--border)] text-caption text-[var(--text-muted)]`}>
        <span />
        <span className="relative">
          {[0, 25, 50, 75, 100].map(t => (
            <span
              key={t}
              className="absolute -translate-x-1/2 num"
              style={{ left: `${t}%`, opacity: t === 50 ? 1 : 0.7 }}
            >
              {t}
            </span>
          ))}
          &nbsp;
        </span>
        <span className="text-right">中央</span>
        <span className="text-right">上位</span>
        <span className="text-right">N</span>
      </div>

      <div
        className={`relative ${loading ? 'opacity-50' : ''}`}
        onMouseLeave={() => {
          setTipKey(null)
          onHover(null)
        }}
      >
        {sorted.map(r => {
          const s = r.byPeriod[period]
          const med = s?.median ?? null
          const p75 = s?.p75 ?? null
          const thin = !s || s.n < STRENGTH_THIN_MIN
          const isHover = hovered === r.key
          const isSel = selected === r.key
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={isSel}
              onClick={() => onSelect(r.key)}
              onMouseEnter={() => {
                setTipKey(r.key)
                onHover(r.key)
              }}
              className={`grid ${cols} items-center w-full text-left text-small rounded-sm transition-colors ${
                isSel ? 'bg-[var(--sem-focus-bg)]' : isHover ? 'bg-[var(--bg-card-hover)]' : ''
              } ${thin ? 'opacity-45' : ''}`}
              style={{ height: ROW_H, boxShadow: isSel ? 'inset 2px 0 0 var(--sem-focus-fg)' : undefined }}
            >
              <span className="flex items-center gap-1.5 min-w-0 pl-1">
                {r.dot && (
                  <span aria-hidden className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: r.dot }} />
                )}
                <span title={r.name} className={`truncate ${isSel ? 'text-[var(--sem-focus-fg)] font-medium' : 'text-[var(--text-primary)]'}`}>
                  {r.name}
                </span>
              </span>
              <span className="relative h-full">
                {/* 25 / 75 の薄い目盛りと 50 の線 */}
                <span aria-hidden className="absolute top-0 bottom-0 w-px bg-[var(--border)]" style={{ left: '25%' }} />
                <span aria-hidden className="absolute top-0 bottom-0 w-px bg-[var(--border)]" style={{ left: '75%' }} />
                <span aria-hidden className="absolute top-0 bottom-0 w-px bg-[var(--border-strong)]" style={{ left: '50%' }} />
                {med != null && Math.round(med) !== 50 && (
                  <span
                    aria-hidden
                    className="absolute rounded-[2px]"
                    style={{
                      top: '24%',
                      bottom: '24%',
                      left: `${Math.min(50, med)}%`,
                      width: `${Math.abs(med - 50)}%`,
                      backgroundColor: med > 50 ? 'var(--positive)' : 'var(--negative)',
                      opacity: 0.75,
                    }}
                  />
                )}
                {med != null && p75 != null && (
                  <>
                    {/* 中央値 → 上位 25% の線。長いほど一部の銘柄に偏っている */}
                    <span
                      aria-hidden
                      className="absolute h-px bg-[var(--text-secondary)]"
                      style={{ top: '50%', left: `${med}%`, width: `${Math.max(0, p75 - med)}%` }}
                    />
                    <span
                      aria-hidden
                      className="absolute w-[7px] h-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--text-primary)] ring-2 ring-[var(--bg-card)]"
                      style={{ top: '50%', left: `${p75}%` }}
                    />
                  </>
                )}
              </span>
              <span className="text-right num" style={{ color: color(med) }}>
                {fmt(med)}
              </span>
              <span className="text-right num text-[var(--text-secondary)]">{fmt(p75)}</span>
              <span className="text-right num text-caption text-[var(--text-muted)]">{s?.n ?? 0}</span>
            </button>
          )
        })}

        {tipRow && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-20 left-6 rounded-md border-[0.5px] border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1.5 text-caption text-[var(--text-secondary)] shadow-sm whitespace-nowrap"
            style={tipAbove ? { bottom: (sorted.length - tipIndex) * ROW_H + 2 } : { top: (tipIndex + 1) * ROW_H + 2 }}
          >
            <div className="mb-1">
              <span className="font-medium text-[var(--text-primary)]">{tipRow.name}</span>
              {tipRow.sub && <span className="ml-1.5 text-[var(--text-muted)]">{tipRow.sub}</span>}
            </div>
            <table className="num">
              <thead>
                <tr className="text-[var(--text-muted)]">
                  <th className="pr-3 text-left font-normal" />
                  <th className="px-1.5 text-right font-normal">中央値</th>
                  <th className="px-1.5 text-right font-normal">上位25%</th>
                  <th className="pl-1.5 text-right font-normal">N</th>
                </tr>
              </thead>
              <tbody>
                {periods.map(p => {
                  const s = tipRow.byPeriod[p.key]
                  return (
                    <tr key={p.key} className={p.key === period ? 'text-[var(--text-primary)]' : ''}>
                      <td className="pr-3">{p.label}</td>
                      <td className="px-1.5 text-right" style={{ color: color(s?.median) }}>
                        {fmt(s?.median)}
                      </td>
                      <td className="px-1.5 text-right">{fmt(s?.p75)}</td>
                      <td className="pl-1.5 text-right">{s?.n ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {(tipRow.byPeriod[period]?.top.length ?? 0) > 0 && (
              <div className="mt-1 pt-1 border-t-[0.5px] border-[var(--border)]">
                <span className="text-[var(--text-muted)]">{periodLabel} の上位: </span>
                {tipRow.byPeriod[period]!.top.map((m, i) => (
                  <span key={m.code}>
                    {i > 0 && ' · '}
                    {m.name} <span className="num text-[var(--text-muted)]">{m.rs}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
