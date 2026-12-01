'use client'

// Theme Returns の横棒パネル 1 枚。選んだ期間の R の中央値を、0 を境にプラスは右へ緑・マイナスは左へ赤で描き、
// R の大きい順に並べる。棒の長さは、このパネルで表示中の期間の最大 (プラス側・マイナス側) に合わせる。
// 2 枚並べて使う (既定は左 1W・右 6M)。同じテーマにマウスを乗せると、もう 1 枚の同じ行も強調する。
// n_stocks が THIN_THEME_MIN 未満のテーマは数銘柄で値が大きく動くので薄く出す (順位はそのまま)。

import { useMemo, useState } from 'react'
import { Segmented } from '@/components/leaders/heatmapUi'
import { themeColor } from '@/types/rsThemes'
import { THIN_THEME_MIN, TR_PERIODS, type ThemeReturnRow, type TrLevel, type TrPeriod } from '@/types/themeReturns'

const ROW_H: Record<TrLevel, number> = { group: 26, theme: 20 }

export function fmtR(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}`
}

export function fmtPctSigned(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`
}

function fmtShare(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${Math.round(v * 100)}%`
}

function valueColor(v: number | null): string {
  if (v == null || v === 0) return 'var(--text-secondary)'
  return v > 0 ? 'var(--positive)' : 'var(--negative)'
}

export default function ThemeReturnBars({
  rows,
  level,
  period,
  onPeriod,
  selected,
  hovered,
  onHover,
  onSelect,
  label,
}: {
  rows: ThemeReturnRow[]
  level: TrLevel
  period: TrPeriod
  onPeriod: (p: TrPeriod) => void
  selected: string | null
  hovered: string | null
  onHover: (name: string | null) => void
  onSelect: (name: string) => void
  label: string
}) {
  // このパネルのマウス位置だけでツールチップを出す (もう 1 枚は行の強調だけ)
  const [tipName, setTipName] = useState<string | null>(null)
  const rowH = ROW_H[level]
  const showGroup = level === 'theme'

  const { sorted, zero, span } = useMemo(() => {
    const sorted = [...rows].sort((a, b) => {
      const va = a.r[period]
      const vb = b.r[period]
      if (va == null && vb == null) return a.sort_order - b.sort_order
      if (va == null) return 1
      if (vb == null) return -1
      return vb - va || a.sort_order - b.sort_order
    })
    let lo = 0
    let hi = 0
    for (const r of rows) {
      const v = r.r[period]
      if (v == null) continue
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    const span = hi - lo || 1
    return { sorted, zero: (-lo / span) * 100, span }
  }, [rows, period])

  const tipIndex = tipName ? sorted.findIndex(r => r.name === tipName) : -1
  const tipRow = tipIndex >= 0 ? sorted[tipIndex] : null
  // 下の方の行は、ツールチップを行の上に出す
  const tipAbove = tipIndex >= 0 && tipIndex > sorted.length - 7 && tipIndex > 5

  // 名前列 + (Themes のときは広いパネルだけ Group 列) + 棒 + R + Rank。
  // スマホ幅のパネルでは名前列を詰めて、棒の幅を残す
  const narrow = 'grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_2.75rem_1.5rem] gap-x-1.5'
  const cols = showGroup
    ? `${narrow} @md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.25rem_2.25rem] @md:gap-x-2 @xl:grid-cols-[minmax(0,10rem)_6.5rem_minmax(0,1fr)_3.25rem_2.25rem]`
    : `${narrow} @md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.25rem_2.25rem] @md:gap-x-2`

  return (
    <div className="@container min-w-0 rounded-lg border-[0.5px] border-[var(--border)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-caption text-[var(--text-muted)]">
          Sorted by <span className="text-[var(--text-secondary)] font-medium">{TR_PERIODS.find(p => p.key === period)?.label} R</span>
        </span>
        <Segmented<TrPeriod> label={`${label} period`} value={period} options={TR_PERIODS} onChange={onPeriod} />
      </div>

      <div className={`grid ${cols} pb-1 border-b-[0.5px] border-[var(--border)] text-caption text-[var(--text-muted)]`}>
        <span>{showGroup ? 'Theme' : 'Group'}</span>
        {showGroup && <span className="hidden @xl:block">Group</span>}
        <span />
        <span className="text-right">R</span>
        <span className="text-right">Rank</span>
      </div>

      <div
        className="relative"
        onMouseLeave={() => {
          setTipName(null)
          onHover(null)
        }}
      >
        {sorted.map(r => {
          const v = r.r[period]
          const rank = r.rank[period]
          const thin = r.n_stocks < THIN_THEME_MIN
          const isSel = selected === r.name
          const isHover = hovered === r.name
          const pos = v == null ? null : (v / span) * 100
          return (
            <button
              key={r.name}
              type="button"
              aria-pressed={isSel}
              onClick={() => onSelect(r.name)}
              onMouseEnter={() => {
                setTipName(r.name)
                onHover(r.name)
              }}
              className={`grid ${cols} items-center w-full text-left text-small rounded-sm transition-colors ${
                isSel ? 'bg-[var(--sem-focus-bg)]' : isHover ? 'bg-[var(--bg-card-hover)]' : ''
              } ${thin ? 'opacity-45' : ''}`}
              style={{ height: rowH, boxShadow: isSel ? 'inset 2px 0 0 var(--sem-focus-fg)' : undefined }}
            >
              <span className="flex items-center gap-1.5 min-w-0 pl-1">
                <span
                  aria-hidden
                  className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: themeColor(r.parent_group) }}
                />
                <span title={r.name} className={`truncate ${isSel ? 'text-[var(--sem-focus-fg)] font-medium' : 'text-[var(--text-primary)]'}`}>{r.name}</span>
              </span>
              {showGroup && <span className="hidden @xl:block truncate text-caption text-[var(--text-muted)]">{r.parent_group}</span>}
              <span className="relative h-full">
                {/* 0 の線 */}
                <span aria-hidden className="absolute top-0 bottom-0 w-px bg-[var(--border-strong)]" style={{ left: `${zero}%` }} />
                {pos != null && v !== 0 && (
                  <span
                    aria-hidden
                    className="absolute rounded-[2px]"
                    style={{
                      top: '22%',
                      bottom: '22%',
                      left: `${v! > 0 ? zero : zero + pos}%`,
                      width: `${Math.abs(pos)}%`,
                      backgroundColor: v! > 0 ? 'var(--positive)' : 'var(--negative)',
                      opacity: 0.78,
                    }}
                  />
                )}
              </span>
              <span className="text-right num" style={{ color: valueColor(v) }}>
                {fmtR(v)}
              </span>
              <span
                className={`text-right num text-caption ${
                  rank != null && rank <= 3 ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-muted)]'
                }`}
              >
                {rank ?? '—'}
              </span>
            </button>
          )
        })}

        {tipRow && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-20 left-6 rounded-md border-[0.5px] border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-1.5 text-caption text-[var(--text-secondary)] shadow-sm whitespace-nowrap"
            style={tipAbove ? { bottom: (sorted.length - tipIndex) * rowH + 2 } : { top: (tipIndex + 1) * rowH + 2 }}
          >
            <div className="mb-1">
              <span className="font-medium text-[var(--text-primary)]">{tipRow.name}</span>
              {tipRow.level === 'theme' && <span className="ml-1.5 text-[var(--text-muted)]">{tipRow.parent_group}</span>}
              <span className="ml-1.5 num">N {tipRow.n_stocks}</span>
              {tipRow.n_stocks < THIN_THEME_MIN && <span className="ml-1.5 text-[var(--text-muted)]">· few stocks</span>}
            </div>
            <table className="num">
              <thead>
                <tr className="text-[var(--text-muted)]">
                  <th className="pr-3 text-left font-normal" />
                  <th className="px-1.5 text-right font-normal">R</th>
                  <th className="px-1.5 text-right font-normal">Rank</th>
                  <th className="px-1.5 text-right font-normal">Median %</th>
                  <th className="pl-1.5 text-right font-normal">Up</th>
                </tr>
              </thead>
              <tbody>
                {TR_PERIODS.map(p => (
                  <tr key={p.key} className={p.key === period ? 'text-[var(--text-primary)]' : ''}>
                    <td className="pr-3">{p.label}</td>
                    <td className="px-1.5 text-right" style={{ color: valueColor(tipRow.r[p.key]) }}>
                      {fmtR(tipRow.r[p.key])}
                    </td>
                    <td className="px-1.5 text-right">{tipRow.rank[p.key] ?? '—'}</td>
                    <td className="px-1.5 text-right">{fmtPctSigned(tipRow.pct[p.key])}</td>
                    <td className="pl-1.5 text-right">{fmtShare(tipRow.up[p.key])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
