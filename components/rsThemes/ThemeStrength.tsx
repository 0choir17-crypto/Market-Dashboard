'use client'

// Theme Strength — テーマグループの強さを件数ではなく RS の分布で表す (旧 Theme Lines・Today's Members の置き換え)。
//   棒 = グループの銘柄の RS の中央値 (全体の強さ・裾野)、● = 上位 25% の線 (先頭集団の強さ)。
// データは theme_returns_members (20 日平均売買代金 5 億以上、直近 63 営業日) の最新日。騰落率を
// その日の母集団の中で順位 1〜99 にして RS とする。期間は Theme Returns と同じ TODAY・1W・1M・6M。
// 行をクリックすると、横棒の下にそのグループの銘柄一覧が開く (Theme Returns と同じ)。

import { useEffect, useMemo, useState } from 'react'
import Segmented from '@/components/shared/Segmented'
import ErrorBanner from '@/components/shared/ErrorBanner'
import StrengthBars, { type StrengthRow } from '@/components/shared/StrengthBars'
import StrengthMembers, { type MemberColumn, type MemberRow } from '@/components/shared/StrengthMembers'
import { fetchThemeReturnDates, fetchThemeReturnMembers } from '@/lib/themeReturnsFetch'
import { percentileRanks, summarize, type StrengthMember } from '@/lib/strengthStats'
import { OTHER_GROUP, themeColor } from '@/types/rsThemes'
import { TR_PERIODS, type ThemeReturnMember, type TrPeriod } from '@/types/themeReturns'

type Pop = 'all' | 'universe'

const groupsOf = (m: ThemeReturnMember) => (m.theme_groups.length ? [...new Set(m.theme_groups)] : [OTHER_GROUP])

const MEMBER_COLUMNS: MemberColumn[] = [
  ...TR_PERIODS.map(p => ({ key: `rs_${p.key}`, label: `${p.label} RS`, kind: 'rs' as const, tooltip: `${p.label} の騰落率の順位（1〜99）` })),
  { key: 'pct_1m', label: '1M %', kind: 'pct' },
  { key: 'pct_6m', label: '6M %', kind: 'pct' },
  { key: 'turnover', label: 'Turnover (億)', kind: 'num' },
]

export default function ThemeStrength({ reloadKey = 0 }: { reloadKey?: number }) {
  const [date, setDate] = useState<string | null>(null)
  const [members, setMembers] = useState<ThemeReturnMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pop, setPop] = useState<Pop>('all')
  const [periods, setPeriods] = useState<[TrPeriod, TrPeriod]>(['1m', '6m'])
  const [hovered, setHovered] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setLoading(true) // eslint-disable-line react-hooks/set-state-in-effect
    ;(async () => {
      const { dates, error } = await fetchThemeReturnDates()
      const d = dates[0] ?? null
      if (!alive) return
      setDate(d)
      if (!d) {
        setError(error)
        setLoading(false)
        return
      }
      const res = await fetchThemeReturnMembers(d)
      if (!alive) return
      setMembers(res.members)
      setError(error ?? res.error)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [reloadKey])

  // 母集団と、銘柄ごとの期間別 RS
  const { popMembers, rsBy } = useMemo(() => {
    const popMembers = pop === 'universe' ? members.filter(m => m.in_universe) : members
    const rsBy = {} as Record<TrPeriod, (number | null)[]>
    for (const p of TR_PERIODS) rsBy[p.key] = percentileRanks(popMembers.map(m => m.pct[p.key]))
    return { popMembers, rsBy }
  }, [members, pop])

  const rows = useMemo(() => {
    const byGroup = new Map<string, Record<TrPeriod, StrengthMember[]>>()
    popMembers.forEach((m, i) => {
      for (const g of groupsOf(m)) {
        let rec = byGroup.get(g)
        if (!rec) {
          rec = { today: [], '1w': [], '1m': [], '6m': [] }
          byGroup.set(g, rec)
        }
        for (const p of TR_PERIODS) {
          const rs = rsBy[p.key][i]
          if (rs != null) rec[p.key].push({ code: m.code, name: m.co_name ?? m.code, rs })
        }
      }
    })
    const out: StrengthRow<TrPeriod>[] = []
    for (const [g, rec] of byGroup) {
      out.push({
        key: g,
        name: g,
        dot: themeColor(g),
        byPeriod: {
          today: summarize(rec.today),
          '1w': summarize(rec['1w']),
          '1m': summarize(rec['1m']),
          '6m': summarize(rec['6m']),
        },
      })
    }
    return out
  }, [popMembers, rsBy])

  const selRow = selected ? rows.find(r => r.key === selected) ?? null : null

  const memberRows = useMemo<MemberRow[]>(() => {
    if (!selected) return []
    const out: MemberRow[] = []
    popMembers.forEach((m, i) => {
      if (!groupsOf(m).includes(selected)) return
      const values: Record<string, number | null> = { pct_1m: m.pct['1m'], pct_6m: m.pct['6m'], turnover: m.turnover_oku }
      for (const p of TR_PERIODS) values[`rs_${p.key}`] = rsBy[p.key][i]
      out.push({
        code: m.code,
        name: m.co_name ?? m.code,
        values,
        tail: [m.theme1, m.theme2, m.theme3].filter(Boolean).join(' / '),
      })
    })
    return out
  }, [selected, popMembers, rsBy])

  return (
    <section className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-small font-medium text-[var(--text-primary)]">Theme Strength</h2>
          <p className="text-caption text-[var(--text-secondary)] mt-0.5">
            棒 = テーマの銘柄の RS の中央値（50 = 市場の真ん中）、● = 上位 25% の線。件数ではないので、銘柄の多いテーマが有利にならない。
          </p>
          <p className="text-caption text-[var(--text-secondary)]">
            読み方: ● は右なのに棒が短い ＝ 一部の銘柄だけ買われている出始め。棒も長い ＝ テーマ全体に広がった。1M が強く 6M が弱い ＝ 下げていたテーマの戻り。行をクリックで銘柄一覧。
          </p>
          <p className="text-caption text-[var(--text-muted)]">
            RS = その期間の騰落率の順位（母集団 {popMembers.length} 銘柄の中で 1〜99）。薄い行は銘柄数 5 未満。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Pop>
            label="Population"
            value={pop}
            onChange={setPop}
            options={[
              { key: 'all', label: '代金 5 億以上' },
              { key: 'universe', label: 'In universe' },
            ]}
          />
          {date && <span className="text-caption text-[var(--text-muted)] num">as of {date}</span>}
        </div>
      </div>

      {error && <ErrorBanner detail={error} />}

      {loading && members.length === 0 ? (
        <p className="text-small text-[var(--text-muted)] py-8 text-center">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-small text-[var(--text-muted)] py-8 text-center">No data</p>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {([0, 1] as const).map(i => (
              <StrengthBars<TrPeriod>
                key={i}
                label={i === 0 ? 'Left' : 'Right'}
                rows={rows}
                period={periods[i]}
                periods={TR_PERIODS}
                onPeriod={p => setPeriods(ps => (i === 0 ? [p, ps[1]] : [ps[0], p]))}
                hovered={hovered}
                onHover={setHovered}
                selected={selected}
                onSelect={k => setSelected(s => (s === k ? null : k))}
              />
            ))}
          </div>

          {selRow && (
            <StrengthMembers
              key={`${selRow.key}|${periods[0]}`}
              title={selRow.name}
              meta={`Group · ${memberRows.length} stocks`}
              summary={TR_PERIODS.map(p => {
                const s = selRow.byPeriod[p.key]
                return (
                  <span key={p.key}>
                    {p.label} 中央値 <span className="text-[var(--text-primary)]">{s?.median?.toFixed(0) ?? '—'}</span> · 上位{' '}
                    {s?.p75?.toFixed(0) ?? '—'}
                  </span>
                )
              })}
              note={`母集団（${pop === 'universe' ? 'In universe' : '代金 5 億以上'}）の中の順位。RS 80 以上を太字。コード → TradingView、銘柄名 → 四季報。`}
              columns={MEMBER_COLUMNS}
              tailLabel="Themes"
              rows={memberRows}
              defaultSort={`rs_${periods[0]}`}
              onClose={() => setSelected(null)}
            />
          )}
        </>
      )}
    </section>
  )
}
