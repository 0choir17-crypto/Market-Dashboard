// Strength — グループ (業種・テーマ) の強さを件数ではなく RS の分布で表す。
//   中央値   = グループの真ん中の銘柄の RS (全体の強さ・裾野)
//   上位 25% = 75 パーセンタイル (先頭集団の強さ)
// どちらも順位から作るので、グループの銘柄数に左右されない。RS (全個別株の中の順位 1〜99) は配信側で計算済み。

export type StrengthMember = { code: string; name: string; rs: number }

export type StrengthStat = {
  median: number | null
  p75: number | null
  n: number
  /** RS の高い順 (ツールチップ用) */
  top: StrengthMember[]
}

/** グループの銘柄がこの数未満なら薄く出す (Theme Returns の THIN_THEME_MIN と同じ考え) */
export const STRENGTH_THIN_MIN = 5

/** ツールチップに出す上位銘柄の数 */
const TOP_N = 5

/** 昇順に並んだ値の分位点 (線形補間)。 */
export function quantile(sortedAsc: number[], q: number): number | null {
  const n = sortedAsc.length
  if (n === 0) return null
  const pos = (n - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sortedAsc[lo] + (sortedAsc[hi] - sortedAsc[lo]) * (pos - lo)
}

export function summarize(members: StrengthMember[]): StrengthStat {
  const vals = members.map(m => m.rs).sort((a, b) => a - b)
  return {
    median: quantile(vals, 0.5),
    p75: quantile(vals, 0.75),
    n: vals.length,
    top: [...members].sort((a, b) => b.rs - a.rs).slice(0, TOP_N),
  }
}
