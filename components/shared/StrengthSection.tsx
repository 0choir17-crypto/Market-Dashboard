'use client'

// Strength の共通の中身。Theme Strength (テーマグループ) と Sector Strength (33 業種) は、まとめ方だけが違う。
//   棒 = グループの銘柄の RS の中央値 (全体の強さ・裾野)、● = 上位 25% の線 (先頭集団の強さ)。
// データは theme_returns_members (20 日平均売買代金 5 億以上、直近 63 営業日)。RS は配信側で全個別株の中の順位に
// してあるので、ここでは付け直さない。In universe は表示する銘柄を絞るだけで、RS の値は変わらない。
// 行をクリックすると、横棒の下にそのグループの銘柄一覧が開く (Theme Returns と同じ)。

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Segmented from '@/components/shared/Segmented'
import ErrorBanner from '@/components/shared/ErrorBanner'
import StrengthBars, { type StrengthRow } from '@/components/shared/StrengthBars'
import StrengthMembers, { type MemberColumn, type MemberRow } from '@/components/shared/StrengthMembers'
import { fetchThemeReturnDates, fetchThemeReturnMembers } from '@/lib/themeReturnsFetch'
import { summarize, type StrengthMember } from '@/lib/strengthStats'
import { MEMBERS_KEEP_DAYS, RS_PERIODS, type RsPeriod, type ThemeReturnMember } from '@/types/themeReturns'

type Pop = 'all' | 'universe'

/** 銘柄が入るグループ (テーマは複数、業種は 1 つ)。空なら集計に入れない */
export type StrengthGroup = { key: string; name: string }

type DayData = { date: string; members: ThemeReturnMember[]; error: string | null }

const BASE_COLUMNS: MemberColumn[] = [
  ...RS_PERIODS.map(p => ({
    key: `rs_${p.key}`,
    label: `${p.label} RS`,
    kind: 'rs' as const,
    tooltip: `${p.label} の騰落の順位（全個別株の中で 1〜99）`,
  })),
  { key: 'rs_rating', label: '全体RS', kind: 'rs', tooltip: '1M・3M・6M を合わせた TOPIX 比の強さ 1〜99（RS Leaders と同じ値）' },
  { key: 'pct_1m', label: '1M %', kind: 'pct' },
  { key: 'pct_3m', label: '3M %', kind: 'pct' },
  { key: 'pct_6m', label: '6M %', kind: 'pct' },
  { key: 'turnover', label: 'Turnover (億)', kind: 'num' },
]

export default function StrengthSection({
  title,
  unit,
  groupsOf,
  dotOf,
  guide,
  note,
  extraColumns,
  extraValues,
  tailLabel,
  tailOf,
  reloadKey = 0,
}: {
  title: string
  /** 説明文での呼び名 (テーマ / 業種) */
  unit: string
  groupsOf: (m: ThemeReturnMember) => StrengthGroup[]
  /** 名前の左の点の色 */
  dotOf?: (g: StrengthGroup, isLatest: boolean) => string | undefined
  /** 読み方 */
  guide: ReactNode
  /** 注記の最後に足す文 */
  note?: ReactNode
  extraColumns?: MemberColumn[]
  extraValues?: (m: ThemeReturnMember) => Record<string, number | null>
  tailLabel?: string
  tailOf?: (m: ThemeReturnMember) => ReactNode
  reloadKey?: number
}) {
  const [dates, setDates] = useState<string[]>([])
  const [date, setDate] = useState<string | null>(null)
  const [data, setData] = useState<DayData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pop, setPop] = useState<Pop>('all')
  const [periods, setPeriods] = useState<[RsPeriod, RsPeriod]>(['1m', '6m'])
  const [hovered, setHovered] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const cache = useRef(new Map<string, DayData>())
  const reqId = useRef(0)

  // 日付の一覧と最新日。再取得のときは読んだ日も捨てて最新日に戻す
  useEffect(() => {
    let alive = true
    cache.current.clear()
    reqId.current++ // 読み込み中の日付変更があれば捨てる
    setLoading(true) // eslint-disable-line react-hooks/set-state-in-effect
    ;(async () => {
      const res = await fetchThemeReturnDates()
      if (!alive) return
      // 銘柄の行は直近 63 営業日しか残らない
      const days = res.dates.slice(0, MEMBERS_KEEP_DAYS)
      const latest = days[0] ?? null
      const day = latest ? { date: latest, ...(await fetchThemeReturnMembers(latest)) } : null
      if (!alive) return
      if (day && !day.error) cache.current.set(day.date, day)
      setDates(days)
      setDate(latest)
      setData(day)
      setError(res.error ?? day?.error ?? null)
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [reloadKey])

  // 選んだ日の銘柄。続けて選び直したときは最後に選んだ日だけを反映する
  async function changeDate(d: string) {
    const id = ++reqId.current
    setDate(d)
    const hit = cache.current.get(d)
    if (hit) {
      setData(hit)
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const day = { date: d, ...(await fetchThemeReturnMembers(d)) }
    if (id !== reqId.current) return
    if (!day.error) cache.current.set(d, day)
    setData(day)
    setError(day.error)
    setLoading(false)
  }

  const members = useMemo(() => data?.members ?? [], [data])
  const isLatest = !data || data.date === dates[0]

  const rows = useMemo(() => {
    const byGroup = new Map<string, { group: StrengthGroup; rs: Record<RsPeriod, StrengthMember[]> }>()
    for (const m of members) {
      for (const g of groupsOf(m)) {
        let rec = byGroup.get(g.key)
        if (!rec) {
          rec = { group: g, rs: { '1m': [], '3m': [], '6m': [] } }
          byGroup.set(g.key, rec)
        }
        // 絞り込みで 0 銘柄になったグループも行は残す (薄い行・値は —)
        if (pop === 'universe' && !m.in_universe) continue
        for (const p of RS_PERIODS) {
          const rs = m.rs[p.key]
          if (rs != null) rec.rs[p.key].push({ code: m.code, name: m.co_name ?? m.code, rs })
        }
      }
    }
    return [...byGroup.values()].map<StrengthRow<RsPeriod>>(({ group, rs }) => ({
      key: group.key,
      name: group.name,
      dot: dotOf?.(group, isLatest),
      byPeriod: { '1m': summarize(rs['1m']), '3m': summarize(rs['3m']), '6m': summarize(rs['6m']) },
    }))
  }, [members, pop, groupsOf, dotOf, isLatest])

  const selRow = selected ? rows.find(r => r.key === selected) ?? null : null

  const memberRows = useMemo<MemberRow[]>(() => {
    if (!selected) return []
    return members
      .filter(m => (pop === 'all' || m.in_universe) && groupsOf(m).some(g => g.key === selected))
      .map(m => ({
        code: m.code,
        name: m.co_name ?? m.code,
        values: {
          rs_1m: m.rs['1m'],
          rs_3m: m.rs['3m'],
          rs_6m: m.rs['6m'],
          rs_rating: m.rs_rating,
          pct_1m: m.pct['1m'],
          pct_3m: m.pct_3m,
          pct_6m: m.pct['6m'],
          turnover: m.turnover_oku,
          ...extraValues?.(m),
        },
        tail: tailOf?.(m),
      }))
  }, [selected, members, pop, groupsOf, extraValues, tailOf])

  const columns = useMemo(() => [...BASE_COLUMNS, ...(extraColumns ?? [])], [extraColumns])
  const popLabel = pop === 'universe' ? 'In universe' : '代金 5 億以上'

  return (
    <section className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-small font-medium text-[var(--text-primary)]">{title}</h2>
          <p className="text-caption text-[var(--text-secondary)] mt-0.5">
            棒 = {unit}の銘柄の RS の中央値、● = 上位 25% の線。件数ではないので、銘柄の多い{unit}が有利にならない。
          </p>
          <p className="text-caption text-[var(--text-secondary)]">{guide}</p>
          <p className="text-caption text-[var(--text-muted)]">
            RS = その期間の騰落の順位（全個別株の中で 1〜99、50 = 全個別株の真ん中）。ここに出るのは代金 5 億以上の銘柄だけなので、全体が 50
            より右に寄る日がある。TODAY・1W の動きは RS Themes の Theme Returns（R）で見る。薄い行は銘柄数 5 未満。{note}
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
          {dates.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-caption text-[var(--text-muted)]">Date</span>
              <select
                value={date ?? ''}
                onChange={e => changeDate(e.target.value)}
                aria-label={`${title} date`}
                className={`text-caption font-mono px-2 py-1 rounded-md border cursor-pointer ${
                  date === dates[0]
                    ? 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    : 'border-[var(--sem-watch-bd)] bg-[var(--sem-watch-bg)] text-[var(--sem-watch-fg)] font-medium'
                }`}
              >
                {dates.map((d, i) => (
                  <option key={d} value={d}>
                    {d}
                    {i === 0 ? ' (latest)' : ''}
                  </option>
                ))}
              </select>
              {date !== dates[0] && (
                <button
                  type="button"
                  onClick={() => changeDate(dates[0])}
                  className="text-caption px-2 py-1 rounded-md bg-[var(--sem-watch-fg)] text-white hover:brightness-110 font-medium"
                >
                  Latest
                </button>
              )}
            </span>
          )}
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
              <StrengthBars<RsPeriod>
                key={i}
                label={i === 0 ? 'Left' : 'Right'}
                rows={rows}
                period={periods[i]}
                periods={RS_PERIODS}
                onPeriod={p => setPeriods(ps => (i === 0 ? [p, ps[1]] : [ps[0], p]))}
                hovered={hovered}
                onHover={setHovered}
                loading={loading}
                selected={selected}
                onSelect={k => setSelected(s => (s === k ? null : k))}
              />
            ))}
          </div>

          {selRow && (
            <StrengthMembers
              key={`${selRow.key}|${periods[0]}`}
              title={selRow.name}
              meta={`${data?.date ?? ''} · ${memberRows.length} stocks`}
              summary={RS_PERIODS.map(p => {
                const s = selRow.byPeriod[p.key]
                return (
                  <span key={p.key}>
                    {p.label} 中央値 <span className="text-[var(--text-primary)]">{s?.median?.toFixed(0) ?? '—'}</span> · 上位{' '}
                    {s?.p75?.toFixed(0) ?? '—'}
                  </span>
                )
              })}
              note={`一覧は${popLabel}の銘柄。RS は全個別株の中の順位で、80 以上を太字。コード → TradingView、銘柄名 → 四季報。`}
              columns={columns}
              tailLabel={tailLabel}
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
