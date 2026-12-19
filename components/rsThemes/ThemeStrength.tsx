'use client'

// Theme Strength (試作) — テーマグループの強さを件数ではなく RS の分布で表す。
//   棒 = グループの銘柄の RS の中央値 (全体の強さ・裾野)、● = 上位 25% の線 (先頭集団の強さ)。
// 今あるデータで作る版: theme_returns_members (20 日平均売買代金 5 億以上、直近 63 営業日) の騰落率を、
// その日の母集団の中で順位 1〜99 にして RS とする。期間は Theme Returns と同じ TODAY・1W・1M・6M
// (rs_themes の 63 日は無い)。rs_themes の RS (ユニバース内の順位) とは母集団が違うので、値は一致しない。

import { useEffect, useMemo, useState } from 'react'
import { Segmented } from '@/components/leaders/heatmapUi'
import ErrorBanner from '@/components/shared/ErrorBanner'
import StrengthBars, { type StrengthRow } from '@/components/shared/StrengthBars'
import { fetchThemeReturnDates, fetchThemeReturnMembers } from '@/lib/themeReturnsFetch'
import { percentileRanks, summarize, type StrengthMember } from '@/lib/strengthStats'
import { OTHER_GROUP, themeColor } from '@/types/rsThemes'
import { TR_PERIODS, type ThemeReturnMember, type TrPeriod } from '@/types/themeReturns'

type Pop = 'all' | 'universe'

export default function ThemeStrength({ reloadKey = 0 }: { reloadKey?: number }) {
  const [date, setDate] = useState<string | null>(null)
  const [members, setMembers] = useState<ThemeReturnMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pop, setPop] = useState<Pop>('all')
  const [periods, setPeriods] = useState<[TrPeriod, TrPeriod]>(['1m', '6m'])
  const [hovered, setHovered] = useState<string | null>(null)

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

  const rows = useMemo(() => {
    const popMembers = pop === 'universe' ? members.filter(m => m.in_universe) : members
    // 期間ごとに、母集団の中の騰落率の順位 (1〜99)
    const rsBy = {} as Record<TrPeriod, (number | null)[]>
    for (const p of TR_PERIODS) rsBy[p.key] = percentileRanks(popMembers.map(m => m.pct[p.key]))

    const byGroup = new Map<string, Record<TrPeriod, StrengthMember[]>>()
    popMembers.forEach((m, i) => {
      const groups = m.theme_groups.length ? new Set(m.theme_groups) : new Set([OTHER_GROUP])
      for (const g of groups) {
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
  }, [members, pop])

  const nPop = pop === 'universe' ? members.filter(m => m.in_universe).length : members.length

  return (
    <section className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-small font-medium text-[var(--text-primary)]">
            Theme Strength <span className="ml-1 text-caption font-normal text-[var(--sem-watch-fg)]">試作</span>
          </h2>
          <p className="text-caption text-[var(--text-secondary)] mt-0.5">
            棒 = テーマの銘柄の RS の中央値（50 = 市場の真ん中）、● = 上位 25% の線。件数ではないので、銘柄の多いテーマが有利にならない。
          </p>
          <p className="text-caption text-[var(--text-secondary)]">
            読み方: ● は右なのに棒が短い ＝ 一部の銘柄だけ買われている出始め。棒も長い ＝ テーマ全体に広がった。1M が強く 6M が弱い ＝ 下げていたテーマの戻り。
          </p>
          <p className="text-caption text-[var(--text-muted)]">
            RS = その期間の騰落率の順位（母集団 {nPop} 銘柄の中で 1〜99）。母集団が rs_themes と違うので RS の値は一致しない。薄い行は銘柄数 5 未満。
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
            />
          ))}
        </div>
      )}
    </section>
  )
}
