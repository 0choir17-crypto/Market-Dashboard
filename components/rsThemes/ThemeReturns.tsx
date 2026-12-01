'use client'

// Theme Returns — テーマごとに TODAY・1W・1M・6M の値幅を ATR で割った R の中央値を並べ、
// 「今どのテーマが動いているか」と「それが一時的な反発か、長く続く強さか」を見る。
// 横棒のパネルを 2 枚並べる (既定は左 1W・右 6M)。行をクリックするとランキングの下に銘柄一覧が開く。
// データは theme_returns (全期間) / theme_returns_members (直近 63 営業日)。日付はこのセクションだけで選ぶ
// (rs_themes とは更新のタイミングが違うことがあるので、ページの As of とは別に出す)。

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Segmented } from '@/components/leaders/heatmapUi'
import ErrorBanner from '@/components/shared/ErrorBanner'
import { fetchThemeReturnDates, fetchThemeReturnsDay, type ThemeReturnsDay } from '@/lib/themeReturnsFetch'
import type { TrLevel, TrPeriod } from '@/types/themeReturns'
import ThemeReturnBars from './ThemeReturnBars'
import ThemeReturnMembers, { type MemberFilters } from './ThemeReturnMembers'

export default function ThemeReturns({ reloadKey = 0 }: { reloadKey?: number }) {
  const [dates, setDates] = useState<string[]>([])
  const [date, setDate] = useState<string | null>(null)
  const [data, setData] = useState<ThemeReturnsDay | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [level, setLevel] = useState<TrLevel>('group')
  const [groupFilter, setGroupFilter] = useState('')
  const [periods, setPeriods] = useState<[TrPeriod, TrPeriod]>(['1w', '6m'])
  const [hovered, setHovered] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [subTheme, setSubTheme] = useState<string | null>(null)
  const [filters, setFilters] = useState<MemberFilters>({ inUniverse: false, mainOnly: false })

  const cache = useRef(new Map<string, ThemeReturnsDay>())
  const reqId = useRef(0)

  // 日付の一覧。再取得のときはキャッシュも捨てて最新日に戻す
  useEffect(() => {
    let alive = true
    cache.current.clear()
    setLoading(true) // eslint-disable-line react-hooks/set-state-in-effect
    fetchThemeReturnDates().then(({ dates, error }) => {
      if (!alive) return
      setDates(dates)
      setError(error)
      setDate(dates[0] ?? null)
      if (dates.length === 0) setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [reloadKey])

  // 選んだ日のランキングと銘柄
  const loadDay = useCallback(async (d: string) => {
    const id = ++reqId.current
    const hit = cache.current.get(d)
    if (hit) {
      setData(hit)
      setLoading(false)
      return
    }
    setLoading(true)
    const day = await fetchThemeReturnsDay(d)
    if (id !== reqId.current) return
    if (!day.error) cache.current.set(d, day)
    setData(day)
    setError(day.error)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (date) loadDay(date)
  }, [date, loadDay])

  const { groups, themes } = useMemo(() => {
    const rows = data?.rows ?? []
    return {
      groups: rows.filter(r => r.level === 'group').sort((a, b) => a.sort_order - b.sort_order),
      themes: rows.filter(r => r.level === 'theme'),
    }
  }, [data])

  const shown = level === 'group' ? groups : groupFilter ? themes.filter(t => t.parent_group === groupFilter) : themes
  const selRow = selected ? (level === 'group' ? groups : themes).find(r => r.name === selected) ?? null : null
  const dateIndex = date ? dates.indexOf(date) : 0
  const isLatest = dateIndex <= 0

  function changeLevel(l: TrLevel) {
    setLevel(l)
    setSelected(null)
    setSubTheme(null)
    setHovered(null)
  }

  function select(name: string) {
    setSelected(s => (s === name ? null : name))
    setSubTheme(null)
  }

  const hasRows = groups.length + themes.length > 0

  return (
    <section className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-small font-medium text-[var(--text-primary)]">Theme Returns</h2>
          <p className="text-caption text-[var(--text-secondary)] mt-0.5">
            R = 値幅 ÷ 14 日 ATR（テーマの銘柄の中央値）。% ではなく R なので、値動きの大きいテーマが上げ週は上位・下げ週は下位に来るだけ、にならない。
          </p>
          <p className="text-caption text-[var(--text-secondary)]">
            読み方: 1W だけ上位で 6M が下位 ＝ 下げていたテーマの買い戻し。両方上位 ＝ 長く続く強さ。行をクリックで銘柄一覧。薄い行は銘柄数 5 未満。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<TrLevel>
            label="Level"
            value={level}
            onChange={changeLevel}
            options={[
              { key: 'group', label: `Groups (${groups.length})` },
              { key: 'theme', label: `Themes (${themes.length})` },
            ]}
          />
          {level === 'theme' && (
            <select
              value={groupFilter}
              onChange={e => setGroupFilter(e.target.value)}
              aria-label="Filter by group"
              className="text-caption px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] cursor-pointer"
            >
              <option value="">All groups</option>
              {groups.map(g => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
          {dates.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-caption text-[var(--text-muted)]">Date</span>
              <select
                value={date ?? ''}
                onChange={e => setDate(e.target.value)}
                aria-label="Date"
                className={`text-caption font-mono px-2 py-1 rounded-md border cursor-pointer ${
                  isLatest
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
              {!isLatest && (
                <button
                  type="button"
                  onClick={() => setDate(dates[0])}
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

      {loading && !data ? (
        <p className="text-small text-[var(--text-muted)] py-8 text-center">Loading…</p>
      ) : !hasRows ? (
        <div className="py-8 text-center text-[var(--text-muted)]">
          <p className="text-title font-medium mb-2">No data</p>
          <p className="text-small">
            Supabase の <code className="font-mono">theme_returns</code> テーブルにデータがあるか、anon から読めるか（
            <code className="font-mono">supabase/migrations/20261201_theme_returns_read.sql</code>）を確認してください。
          </p>
        </div>
      ) : (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {([0, 1] as const).map(i => (
              <ThemeReturnBars
                key={i}
                label={i === 0 ? 'Left' : 'Right'}
                rows={shown}
                level={level}
                period={periods[i]}
                onPeriod={p => setPeriods(ps => (i === 0 ? [p, ps[1]] : [ps[0], p]))}
                selected={selected}
                hovered={hovered}
                onHover={setHovered}
                onSelect={select}
              />
            ))}
          </div>

          {selRow && (
            <ThemeReturnMembers
              row={selRow}
              themeRows={themes}
              members={data?.members ?? []}
              dateIndex={dateIndex}
              periods={periods}
              subTheme={subTheme}
              onSubTheme={setSubTheme}
              filters={filters}
              onFilters={setFilters}
              onClose={() => setSelected(null)}
            />
          )}
        </div>
      )}
    </section>
  )
}
