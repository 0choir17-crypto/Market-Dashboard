'use client'

// Sector Strength — 業種の強さを件数・割合ではなく RS の分布で表す (Sector Board の折れ線の置き換え)。
//   棒 = 業種の銘柄の全体RS の中央値 (業種全体の強さ・裾野)、● = 上位 25% の線 (先頭集団の強さ)。
// 今あるデータで作る版: rs_leaders の行 (RS の値を問わず条件を満たす全銘柄 = 1 日 約 300〜450 行) を業種でまとめる。
// pct_rs80 の母集団 (売買代金 1 億円以上) より狭いので、業種によっては銘柄が数社しかない (5 社未満は薄く)。
// 期間 = 日付のずらし (今 / 1W 前 / 3W 前 / 3M 前)。営業日は rs_leaders_sector の日付で数える。過去の日は選んだときに読む。
// 行をクリックすると、横棒の下にその業種の銘柄一覧 (最新日の rs_leaders) が開く。

import { useEffect, useMemo, useRef, useState } from 'react'
import ErrorBanner from '@/components/shared/ErrorBanner'
import StrengthBars, { type StrengthRow } from '@/components/shared/StrengthBars'
import StrengthMembers, { type MemberColumn, type MemberRow } from '@/components/shared/StrengthMembers'
import { SIGNAL_STYLE } from '@/components/market/trendAtoms'
import { fetchRsLeadersRsOn, type RsOnDay } from '@/lib/rsLeadersFetch'
import type { SectorTrendResult } from '@/lib/sectorTrendFetch'
import { summarize, type StrengthMember, type StrengthStat } from '@/lib/strengthStats'
import type { RsLeader, RsLeaderSector } from '@/types/rsLeaders'

type Shift = 'now' | '1w' | '3w' | '3m'

const SHIFTS: { key: Shift; label: string; days: number }[] = [
  { key: 'now', label: '今', days: 0 },
  { key: '1w', label: '1W 前', days: 5 },
  { key: '3w', label: '3W 前', days: 15 },
  { key: '3m', label: '3M 前', days: 62 },
]

const normName = (s: string) => s.replace(/･/g, '・').trim()

const MEMBER_COLUMNS: MemberColumn[] = [
  { key: 'rs', label: '全体RS', kind: 'rs', tooltip: 'TOPIX 比の強さ 1〜99' },
  { key: 'rs_chg5', label: 'RS 5d Δ', kind: 'chg', digits: 0, tooltip: '全体RS の 5 営業日前からの変化' },
  { key: 'sector_rs', label: '業種RS', kind: 'rs', tooltip: '同業の中での強さ 1〜99' },
  { key: 'from_high', label: '高値から', kind: 'pct', tooltip: '52 週高値からの下落率（0 に近いほど高値圏）' },
  { key: 'turnover', label: 'Turnover (億)', kind: 'num' },
  { key: 'adr', label: 'ADR%', kind: 'num' },
]

function bySector(rows: RsOnDay[]): Map<string, StrengthStat> {
  const m = new Map<string, StrengthMember[]>()
  for (const r of rows) {
    if (!r.sector_code || r.rs_rating == null) continue
    const a = m.get(r.sector_code) ?? []
    a.push({ code: r.code, name: r.co_name ?? r.code, rs: r.rs_rating })
    m.set(r.sector_code, a)
  }
  const out = new Map<string, StrengthStat>()
  for (const [k, a] of m) out.set(k, summarize(a))
  return out
}

export default function SectorStrength({
  date,
  rows,
  sectorDays,
  trends,
}: {
  /** rs_leaders の最新日 */
  date: string
  rows: RsLeader[]
  sectorDays: RsLeaderSector[]
  trends: SectorTrendResult | null
}) {
  const [periods, setPeriods] = useState<[Shift, Shift]>(['now', '3w'])
  const [hovered, setHovered] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [past, setPast] = useState<Map<string, { rows: RsOnDay[]; error: string | null }>>(new Map())

  // ずらした日付 (営業日 = rs_leaders_sector にある日付)
  const shiftDate = useMemo(() => {
    const days = [...new Set(sectorDays.map(r => r.date))].sort()
    const i = days.indexOf(date)
    const m = {} as Record<Shift, string | null>
    for (const s of SHIFTS) m[s.key] = s.days === 0 ? date : i >= s.days ? days[i - s.days] : null
    return m
  }, [sectorDays, date])

  // 表示中のパネルの過去の日だけ読む
  const need = useMemo(
    () => [...new Set(periods.map(p => shiftDate[p]).filter((d): d is string => !!d && d !== date))],
    [periods, shiftDate, date],
  )
  const requested = useRef(new Set<string>())
  useEffect(() => {
    for (const d of need) {
      if (requested.current.has(d)) continue
      requested.current.add(d)
      fetchRsLeadersRsOn(d).then(res => setPast(m => new Map(m).set(d, res)))
    }
  }, [need])

  const stats = useMemo(() => {
    const m = {} as Record<Shift, Map<string, StrengthStat> | null>
    for (const s of SHIFTS) {
      const d = shiftDate[s.key]
      m[s.key] = !d ? null : d === date ? bySector(rows) : past.has(d) ? bySector(past.get(d)!.rows) : null
    }
    return m
  }, [shiftDate, date, rows, past])

  const trendByName = useMemo(() => {
    const m = new Map<string, string>()
    for (const t of trends?.sectors ?? []) if (t.state) m.set(normName(t.sector), SIGNAL_STYLE[t.state.signal].fg)
    return m
  }, [trends])

  const sectorRows = useMemo(() => {
    const names = new Map<string, string>()
    for (const r of sectorDays) names.set(r.sector_code, r.sector_s33)
    const out: StrengthRow<Shift>[] = []
    for (const [code, name] of names) {
      out.push({
        key: code,
        name,
        dot: trendByName.get(normName(name)),
        byPeriod: {
          now: stats.now?.get(code),
          '1w': stats['1w']?.get(code),
          '3w': stats['3w']?.get(code),
          '3m': stats['3m']?.get(code),
        },
      })
    }
    return out
  }, [sectorDays, stats, trendByName])

  const selRow = selected ? sectorRows.find(r => r.key === selected) ?? null : null
  const memberRows = useMemo<MemberRow[]>(
    () =>
      !selected
        ? []
        : rows
            .filter(r => r.sector_code === selected)
            .map(r => ({
              code: r.code,
              name: r.co_name ?? r.code,
              values: {
                rs: r.rs_rating,
                rs_chg5: r.rs_chg5,
                sector_rs: r.sector_rs,
                from_high: r.dist_from_high_pct == null ? null : -Math.abs(r.dist_from_high_pct),
                turnover: r.turnover_oku,
                adr: r.adr_pct,
              },
              dim: r.sector_ref_only === true,
            })),
    [selected, rows],
  )

  const pastError = [...past.values()].map(p => p.error).filter(Boolean).join(' / ')
  const periodOptions = SHIFTS.map(s => ({ key: s.key, label: s.label }))

  return (
    <section className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-5">
      <div className="mb-3">
        <h2 className="text-small font-medium text-[var(--text-primary)]">
          Sector Strength
        </h2>
        <p className="text-caption text-[var(--text-secondary)] mt-0.5">
          棒 = 業種の銘柄の全体RS の中央値（50 = 市場の真ん中）、● = 上位 25% の線。目盛りは全業種・全期間で共通。
        </p>
        <p className="text-caption text-[var(--text-secondary)]">
          読み方: ● は右なのに棒が短い ＝ 業種の一部の銘柄だけ買われている。棒も長い ＝ 業種全体に広がった。左右で日付をずらして、順位の入れ替わりを見る。行をクリックで銘柄一覧。
        </p>
        <p className="text-caption text-[var(--text-muted)]">
          対象は rs_leaders の銘柄（RS の値を問わず条件を満たす銘柄）なので、RS≥80 の割合の母集団より狭い。薄い行は 5 社未満。名前の左の点 = 業種の判定（Market タブと同じ）。
        </p>
      </div>

      {pastError && <ErrorBanner detail={pastError} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {([0, 1] as const).map(i => {
          const p = periods[i]
          const d = shiftDate[p]
          return (
            <div key={i} className="min-w-0">
              <p className="text-caption text-[var(--text-muted)] num mb-1">{d ?? 'この日の履歴なし'}</p>
              <StrengthBars<Shift>
                label={i === 0 ? 'Left' : 'Right'}
                rows={sectorRows}
                period={p}
                periods={periodOptions}
                onPeriod={np => setPeriods(ps => (i === 0 ? [np, ps[1]] : [ps[0], np]))}
                hovered={hovered}
                onHover={setHovered}
                loading={!!d && stats[p] === null}
                selected={selected}
                onSelect={k => setSelected(s => (s === k ? null : k))}
              />
            </div>
          )
        })}
      </div>

      {selRow && (
        <StrengthMembers
          key={selRow.key}
          title={selRow.name}
          meta={`${date} · ${memberRows.length} stocks`}
          summary={SHIFTS.map(sh => {
            const st = selRow.byPeriod[sh.key]
            return (
              <span key={sh.key}>
                {sh.label} 中央値 <span className="text-[var(--text-primary)]">{st?.median?.toFixed(0) ?? '—'}</span> · 上位{' '}
                {st?.p75?.toFixed(0) ?? '—'}
              </span>
            )
          })}
          note="一覧は最新日の rs_leaders の銘柄（左右で過去の日を選んでいても最新日）。全体RS 80 以上を太字、薄い行 = 同業が少なく業種RS は参考値。コード → TradingView、銘柄名 → 四季報。"
          columns={MEMBER_COLUMNS}
          rows={memberRows}
          defaultSort="rs"
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  )
}
