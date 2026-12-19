'use client'

// Strength の銘柄一覧。横棒の行 (テーマ・業種) をクリックすると、横棒の下に全幅で開く (Theme Returns と同じ)。
// 列は画面ごとに渡す。見出しクリックで並べ替え、コード → TradingView、銘柄名 → 四季報、Copy to TV で TSE:xxxx,… をコピー。

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import SortTh, { compareValues, type SortDirection } from '@/components/shared/SortTh'
import { copyText } from '@/components/shared/CopyTickerButton'
import { shikihoUrl, tradingViewUrl } from '@/lib/tickerLinks'
import { pnlColorClass } from '@/lib/format'

export type MemberColumn = {
  key: string
  label: string
  /** rs = 1〜99 (80 以上を太字) / pct = 騰落率 % / chg = 符号付きの差 / num = そのまま */
  kind: 'rs' | 'pct' | 'chg' | 'num'
  digits?: number
  tooltip?: string
}

export type MemberRow = {
  code: string
  name: string
  values: Record<string, number | null>
  /** 最後の列 (テーマ名など) */
  tail?: ReactNode
  /** 薄く出す (母集団の外など) */
  dim?: boolean
}

function fmt(v: number | null, c: MemberColumn): string {
  if (v == null || !Number.isFinite(v)) return '—'
  const d = c.digits ?? (c.kind === 'rs' ? 0 : 1)
  const s = v.toFixed(d)
  if (c.kind === 'pct') return `${v > 0 ? '+' : ''}${s}%`
  if (c.kind === 'chg') return v > 0 ? `+${s}` : v < 0 ? `−${Math.abs(v).toFixed(d)}` : '±0'
  return s
}

function cellClass(v: number | null, c: MemberColumn): string {
  if (c.kind === 'pct' || c.kind === 'chg') return pnlColorClass(v)
  if (c.kind === 'rs') return v != null && v >= 80 ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'
  return 'text-[var(--text-secondary)]'
}

export default function StrengthMembers({
  title,
  meta,
  summary,
  note,
  columns,
  tailLabel,
  rows,
  defaultSort,
  onClose,
}: {
  title: string
  /** 名前の右の小さな補足 */
  meta?: ReactNode
  /** 名前の下の行 (期間ごとの中央値など) */
  summary?: ReactNode
  /** 表の上の注記 */
  note?: ReactNode
  columns: MemberColumn[]
  tailLabel?: string
  rows: MemberRow[]
  /** 開いたときの並び (列の key、降順) */
  defaultSort: string
  onClose: () => void
}) {
  const [sortKey, setSortKey] = useState(defaultSort)
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const list = useMemo(() => {
    const val = (r: MemberRow) => (sortKey === 'code' ? r.code : r.values[sortKey] ?? null)
    return [...rows].sort((a, b) => compareValues(val(a), val(b), sortDir) || a.code.localeCompare(b.code))
  }, [rows, sortKey, sortDir])

  function onSort(k: string) {
    if (k === sortKey) setSortDir(d => (d === 'desc' ? 'asc' : 'desc'))
    else {
      setSortKey(k)
      setSortDir(k === 'code' ? 'asc' : 'desc')
    }
  }

  async function copyAll() {
    const ok = list.length > 0 && (await copyText(list.map(m => `TSE:${m.code}`).join(',')))
    setCopyState(ok ? 'done' : 'failed')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopyState('idle'), 1500)
  }

  const sortProps = { currentKey: sortKey, currentDir: sortDir, onSort }

  return (
    <div className="mt-4 rounded-lg border-[0.5px] border-[var(--sem-focus-bd)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="text-lead font-medium text-[var(--text-primary)]">{title}</h3>
            {meta && <span className="text-caption text-[var(--text-muted)]">{meta}</span>}
          </div>
          {summary && <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-caption num text-[var(--text-muted)]">{summary}</div>}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyAll}
            disabled={list.length === 0}
            title="表示中の銘柄を TSE:1234,TSE:5678,… の形でコピー（TradingView のウォッチリストに貼り付け）"
            className={`px-2.5 py-1 text-caption rounded border-[0.5px] transition-colors disabled:opacity-50 ${
              copyState === 'done'
                ? 'text-[var(--sem-strong-fg)] bg-[var(--sem-strong-bg)] border-[var(--sem-strong-bd)]'
                : copyState === 'failed'
                  ? 'text-[var(--sem-weak-fg)] bg-[var(--sem-weak-bg)] border-[var(--sem-weak-bd)]'
                  : 'text-[var(--sem-focus-fg)] bg-[var(--sem-focus-bg)] border-[var(--sem-focus-bd)]'
            }`}
          >
            {copyState === 'done' ? `✓ Copied ${list.length}` : copyState === 'failed' ? 'Copy failed' : `⧉ Copy to TV (${list.length})`}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close members"
            className="text-caption px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
          >
            Close ✕
          </button>
        </div>
      </div>

      {note && <p className="text-caption text-[var(--text-muted)] mt-2">{note}</p>}

      {list.length === 0 ? (
        <p className="text-small text-[var(--text-muted)] py-6 text-center">No members</p>
      ) : (
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-body">
            <thead>
              <tr className="border-b-[0.5px] border-[var(--border)]">
                <SortTh label="Code" sortKey="code" align="left" {...sortProps} />
                <th className="px-2.5 py-2 text-left text-caption text-[var(--text-muted)] font-normal">Name</th>
                {columns.map(c => (
                  <SortTh key={c.key} label={c.label} tooltip={c.tooltip} sortKey={c.key} {...sortProps} />
                ))}
                {tailLabel && <th className="px-2.5 py-2 text-left text-caption text-[var(--text-muted)] font-normal">{tailLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {list.map(m => (
                <tr
                  key={m.code}
                  className={`border-b-[0.5px] border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-card-hover)] ${m.dim ? 'opacity-55' : ''}`}
                >
                  <td className="px-2.5 py-1.5">
                    <a
                      href={tradingViewUrl(m.code)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono font-medium text-[var(--sem-focus-fg)] hover:underline"
                      title={`${m.code}（TradingView を開く）`}
                    >
                      {m.code}
                    </a>
                  </td>
                  <td className="px-2.5 py-1.5 max-w-[12rem]">
                    <a
                      href={shikihoUrl(m.code)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-small text-[var(--text-secondary)] hover:text-[var(--sem-focus-fg)] hover:underline"
                      title={`${m.name}（四季報を開く）`}
                    >
                      {m.name}
                    </a>
                  </td>
                  {columns.map(c => {
                    const v = m.values[c.key] ?? null
                    return (
                      <td key={c.key} className={`px-2.5 py-1.5 text-right num ${cellClass(v, c)}`}>
                        {fmt(v, c)}
                      </td>
                    )
                  })}
                  {tailLabel && <td className="px-2.5 py-1.5 text-caption text-[var(--text-muted)] whitespace-nowrap">{m.tail}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
