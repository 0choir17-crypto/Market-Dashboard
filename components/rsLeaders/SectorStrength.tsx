'use client'

// Sector Strength — 33 業種の強さを RS の分布 (中央値と上位 25% の線) で表す。中身は Theme Strength と同じ StrengthSection。
// 銘柄は theme_returns_members (代金 5 億以上)。rs_leaders (ADR・出来高でも絞った銘柄) より広い。

import { useCallback, useMemo } from 'react'
import StrengthSection, { type StrengthGroup } from '@/components/shared/StrengthSection'
import type { MemberColumn } from '@/components/shared/StrengthMembers'
import { SIGNAL_STYLE } from '@/components/market/trendAtoms'
import type { SectorTrendResult } from '@/lib/sectorTrendFetch'
import type { ThemeReturnMember } from '@/types/themeReturns'

const normName = (s: string) => s.replace(/･/g, '・').trim()

const groupsOf = (m: ThemeReturnMember): StrengthGroup[] =>
  m.sector_code ? [{ key: m.sector_code, name: m.sector_s33 ?? m.sector_code }] : []

const EXTRA_COLUMNS: MemberColumn[] = [{ key: 'adr', label: 'ADR%', kind: 'num' }]
const extraValues = (m: ThemeReturnMember) => ({ adr: m.adr_pct })

export default function SectorStrength({ trends, reloadKey = 0 }: { trends: SectorTrendResult | null; reloadKey?: number }) {
  const trendByName = useMemo(() => {
    const m = new Map<string, string>()
    for (const t of trends?.sectors ?? []) if (t.state) m.set(normName(t.sector), SIGNAL_STYLE[t.state.signal].fg)
    return m
  }, [trends])

  // 業種の判定は最新日のものしか無いので、過去の日を選んだときは点を出さない
  const dotOf = useCallback(
    (g: StrengthGroup, isLatest: boolean) => (isLatest ? trendByName.get(normName(g.name)) : undefined),
    [trendByName],
  )

  return (
    <StrengthSection
      title="Sector Strength"
      unit="業種"
      groupsOf={groupsOf}
      dotOf={dotOf}
      guide="読み方: ● は右なのに棒が短い ＝ 業種の一部の銘柄だけ買われている。棒も長い ＝ 業種全体に広がった。1M が強く 6M が弱い ＝ 下げていた業種の戻り。行をクリックで銘柄一覧。"
      note="名前の左の点 = 業種の判定（Market タブと同じ。最新日だけ）。"
      extraColumns={EXTRA_COLUMNS}
      extraValues={extraValues}
      reloadKey={reloadKey}
    />
  )
}
