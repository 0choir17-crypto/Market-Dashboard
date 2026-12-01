'use client'

// Theme Returns の銘柄一覧。ランキングの行をクリックすると、ランキングの下に全幅で開く。
// 母数は 20 日平均売買代金 5 億以上の銘柄だけ (ランキングの N は条件なしの全銘柄なので数が合わない)。
// グループを開いたときは、上にそのグループの細かいテーマのチップを並べ、押すとそのテーマに絞る。
// 既定の並び = 売買代金の大きい順。★ = TODAY・1W・1M・6M の R がすべてあり、すべてプラス。
// Themes 列は主テーマ (theme1) を font-medium にする。Copy to TV は表示中の一覧 (絞り込み・並び順どおり)。

import { useEffect, useMemo, useRef, useState } from 'react'
import SortTh, { compareValues, type SortDirection } from '@/components/shared/SortTh'
import { copyText } from '@/components/shared/CopyTickerButton'
import { shikihoUrl, tradingViewUrl } from '@/lib/tickerLinks'
import { pnlColorClass } from '@/lib/format'
import { fmtPctSigned, fmtR } from './ThemeReturnBars'
import {
  MEMBERS_KEEP_DAYS,
  THIN_THEME_MIN,
  TR_PERIODS,
  allPositive,
  type ThemeReturnMember,
  type ThemeReturnRow,
  type TrPeriod,
} from '@/types/themeReturns'

export type MemberSortKey = 'code' | 'r_today' | 'r_1w' | 'r_1m' | 'r_6m' | 'pct_1w' | 'turnover' | 'adr'

export type MemberFilters = { inUniverse: boolean; mainOnly: boolean }

const R_KEYS: { key: MemberSortKey; period: TrPeriod; label: string }[] = [
  { key: 'r_today', period: 'today', label: 'TODAY R' },
  { key: 'r_1w', period: '1w', label: '1W R' },
  { key: 'r_1m', period: '1m', label: '1M R' },
  { key: 'r_6m', period: '6m', label: '6M R' },
]

function sortValue(m: ThemeReturnMember, k: MemberSortKey): string | number | null {
  switch (k) {
    case 'code':
      return m.code
    case 'r_today':
      return m.r.today
    case 'r_1w':
      return m.r['1w']
    case 'r_1m':
      return m.r['1m']
    case 'r_6m':
      return m.r['6m']
    case 'pct_1w':
      return m.pct['1w']
    case 'turnover':
      return m.turnover_oku
    case 'adr':
      return m.adr_pct
  }
}

function fmtNum(v: number | null, digits: number): string {
  return v == null || !Number.isFinite(v) ? '—' : v.toFixed(digits)
}

export default function ThemeReturnMembers({
  row,
  themeRows,
  members,
  dateIndex,
  periods,
  subTheme,
  onSubTheme,
  filters,
  onFilters,
  onClose,
}: {
  /** 開いているランキングの行 (group か theme) */
  row: ThemeReturnRow
  /** 同じ日の theme の行 (グループの中のテーマのチップと、主テーマのグループを引くのに使う) */
  themeRows: ThemeReturnRow[]
  /** 選んだ日の theme_returns_members 全部 */
  members: ThemeReturnMember[]
  /** 選んだ日が新しい方から何番目の営業日か (0 = 最新)。63 以上なら銘柄一覧は消えている */
  dateIndex: number
  /** 左右のパネルの期間 (チップに出す R) */
  periods: [TrPeriod, TrPeriod]
  subTheme: string | null
  onSubTheme: (t: string | null) => void
  filters: MemberFilters
  onFilters: (f: MemberFilters) => void
  onClose: () => void
}) {
  const [sortKey, setSortKey] = useState<MemberSortKey>('turnover')
  const [sortDir, setSortDir] = useState<SortDirection>('desc')
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const isGroup = row.level === 'group'
  const subThemes = useMemo(
    () => (isGroup ? themeRows.filter(t => t.parent_group === row.name).sort((a, b) => a.sort_order - b.sort_order) : []),
    [isGroup, themeRows, row.name],
  )
  const groupOfTheme = useMemo(() => new Map(themeRows.map(t => [t.name, t.parent_group])), [themeRows])

  // 絞る対象: テーマを開いた / グループの中のテーマのチップを選んだ → そのテーマ、それ以外 → グループ
  const theme = isGroup ? subTheme : row.name

  const list = useMemo(() => {
    const inTarget = (m: ThemeReturnMember) =>
      theme ? m.theme1 === theme || m.theme2 === theme || m.theme3 === theme : m.theme_groups.includes(row.name)
    const isMain = (m: ThemeReturnMember) => {
      if (theme) return m.theme1 === theme
      const g = (m.theme1 && groupOfTheme.get(m.theme1)) ?? m.theme_groups[0]
      return g === row.name
    }
    const out = members.filter(m => inTarget(m) && (!filters.inUniverse || m.in_universe) && (!filters.mainOnly || isMain(m)))
    out.sort(
      (a, b) =>
        compareValues(sortValue(a, sortKey), sortValue(b, sortKey), sortDir) ||
        compareValues(a.turnover_oku, b.turnover_oku, 'desc'),
    )
    return out
  }, [members, theme, row.name, groupOfTheme, filters, sortKey, sortDir])

  function onSort(k: MemberSortKey) {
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

  const noMembersForDay = members.length === 0
  const sortProps = { currentKey: sortKey, currentDir: sortDir, onSort }

  return (
    <div className="mt-4 rounded-lg border-[0.5px] border-[var(--sem-focus-bd)] p-4">
      {/* 見出し: 名前と 4 期間の R / 順位 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="text-lead font-medium text-[var(--text-primary)]">{row.name}</h3>
            <span className="text-caption text-[var(--text-muted)]">
              {isGroup ? 'Group' : `Theme · ${row.parent_group}`} · N {row.n_stocks}
            </span>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-caption num text-[var(--text-muted)]">
            {TR_PERIODS.map(p => (
              <span key={p.key}>
                {p.label}{' '}
                <span className={pnlColorClass(row.r[p.key])}>{fmtR(row.r[p.key])}</span>
                <span className="ml-1">#{row.rank[p.key] ?? '—'}</span>
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close members"
          className="text-caption px-2 py-1 rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-card-hover)] hover:text-[var(--text-primary)]"
        >
          Close ✕
        </button>
      </div>

      {/* グループの中のテーマ */}
      {isGroup && subThemes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          <Chip on={subTheme == null} onClick={() => onSubTheme(null)}>
            All themes
          </Chip>
          {subThemes.map(t => (
            <Chip key={t.name} on={subTheme === t.name} thin={t.n_stocks < THIN_THEME_MIN} onClick={() => onSubTheme(subTheme === t.name ? null : t.name)}>
              <span>{t.name}</span>
              {periods.map(p => (
                <span key={p} className="num text-[var(--text-muted)]">
                  {TR_PERIODS.find(x => x.key === p)?.label}{' '}
                  <span className={pnlColorClass(t.r[p])}>{fmtR(t.r[p], 1)}</span>
                </span>
              ))}
            </Chip>
          ))}
        </div>
      )}

      {/* 絞り込みとコピー */}
      <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
        <div className="flex flex-wrap items-center gap-4 text-caption text-[var(--text-secondary)]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filters.inUniverse}
              onChange={e => onFilters({ ...filters, inUniverse: e.target.checked })}
            />
            In universe only
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={filters.mainOnly}
              onChange={e => onFilters({ ...filters, mainOnly: e.target.checked })}
            />
            Main theme only
          </label>
          <span className="num text-[var(--text-muted)]">{list.length} stocks</span>
        </div>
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
      </div>

      <p className="text-caption text-[var(--text-muted)] mt-1.5">
        この一覧は 20 日平均売買代金 5 億以上の銘柄だけ（ランキングの N は条件なしの全銘柄）。In universe = RS Themes / RS Leaders と同じ銘柄（代金 5 億・ADR 4.0・出来高 20 万）。
        ★ = TODAY・1W・1M・6M の R がすべてプラス（反発だけではない）。コード → TradingView、銘柄名 → 四季報。
      </p>

      {noMembersForDay ? (
        <p className="text-small text-[var(--text-muted)] py-6 text-center">
          {dateIndex >= MEMBERS_KEEP_DAYS ? 'Members are kept for the latest 63 trading days only' : 'No member data for this date'}
        </p>
      ) : list.length === 0 ? (
        <p className="text-small text-[var(--text-muted)] py-6 text-center">No members</p>
      ) : (
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-body">
            <thead>
              <tr className="border-b-[0.5px] border-[var(--border)]">
                <th className="w-5" aria-label="All positive" />
                <SortTh label="Code" sortKey="code" align="left" {...sortProps} />
                <th className="px-2.5 py-2 text-left text-caption text-[var(--text-muted)] font-normal">Name</th>
                {R_KEYS.map(k => (
                  <SortTh key={k.key} label={k.label} sortKey={k.key} {...sortProps} />
                ))}
                <SortTh label="1W %" sortKey="pct_1w" {...sortProps} />
                <SortTh label="Turnover (億)" sortKey="turnover" {...sortProps} />
                <SortTh label="ADR%" sortKey="adr" {...sortProps} />
                <th className="px-2.5 py-2 text-left text-caption text-[var(--text-muted)] font-normal">Themes</th>
              </tr>
            </thead>
            <tbody>
              {list.map(m => {
                const star = allPositive(m.r)
                return (
                  <tr key={m.code} className="border-b-[0.5px] border-[var(--border)] last:border-b-0 hover:bg-[var(--bg-card-hover)]">
                    <td className="pl-1 text-center text-[var(--sem-strong-fg)]" title={star ? 'TODAY・1W・1M・6M の R がすべてプラス' : undefined}>
                      {star ? '★' : ''}
                    </td>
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
                        title={`${m.co_name ?? '—'}（四季報を開く）${m.in_universe ? '' : ' · not in universe'}`}
                      >
                        {m.co_name ?? '—'}
                      </a>
                    </td>
                    {R_KEYS.map(k => (
                      <td key={k.key} className={`px-2.5 py-1.5 text-right num ${pnlColorClass(m.r[k.period])}`}>
                        {fmtR(m.r[k.period])}
                      </td>
                    ))}
                    <td className={`px-2.5 py-1.5 text-right num ${pnlColorClass(m.pct['1w'])}`}>{fmtPctSigned(m.pct['1w'])}</td>
                    <td className="px-2.5 py-1.5 text-right num text-[var(--text-primary)]">{fmtNum(m.turnover_oku, 1)}</td>
                    <td className="px-2.5 py-1.5 text-right num text-[var(--text-secondary)]">{fmtNum(m.adr_pct, 1)}</td>
                    <td className="px-2.5 py-1.5 text-caption text-[var(--text-muted)] whitespace-nowrap">
                      {[m.theme1, m.theme2, m.theme3].map((t, i) =>
                        t ? (
                          <span key={i}>
                            {i > 0 && ' / '}
                            <span className={i === 0 ? 'font-medium text-[var(--text-primary)]' : t === theme ? 'text-[var(--text-secondary)]' : ''}>{t}</span>
                          </span>
                        ) : null,
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Chip({ on, thin, onClick, children }: { on: boolean; thin?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-baseline gap-1.5 rounded-md border-[0.5px] px-2 py-0.5 text-caption transition-colors ${
        on
          ? 'border-[var(--sem-focus-bd)] bg-[var(--sem-focus-bg)] text-[var(--sem-focus-fg)] font-medium'
          : 'border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]'
      } ${thin ? 'opacity-50' : ''}`}
    >
      {children}
    </button>
  )
}
