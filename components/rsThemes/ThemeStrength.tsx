'use client'

// Theme Strength — テーマグループの強さを RS の分布 (中央値と上位 25% の線) で表す。中身は StrengthSection。
// 1 銘柄はテーマ 1〜3 のすべてのグループで数える。テーマが無い銘柄は出さない。

import StrengthSection, { type StrengthGroup } from '@/components/shared/StrengthSection'
import { themeColor } from '@/types/rsThemes'
import type { ThemeReturnMember } from '@/types/themeReturns'

const groupsOf = (m: ThemeReturnMember): StrengthGroup[] => [...new Set(m.theme_groups)].map(g => ({ key: g, name: g }))
const dotOf = (g: StrengthGroup) => themeColor(g.name)
const tailOf = (m: ThemeReturnMember) => [m.theme1, m.theme2, m.theme3].filter(Boolean).join(' / ')

export default function ThemeStrength({ reloadKey = 0 }: { reloadKey?: number }) {
  return (
    <StrengthSection
      title="Theme Strength"
      unit="テーマ"
      groupsOf={groupsOf}
      dotOf={dotOf}
      guide="読み方: ● は右なのに棒が短い ＝ 一部の銘柄だけ買われている出始め。棒も長い ＝ テーマ全体に広がった。1M が強く 6M が弱い ＝ 下げていたテーマの戻り。行をクリックで銘柄一覧。"
      tailLabel="Themes"
      tailOf={tailOf}
      reloadKey={reloadKey}
    />
  )
}
