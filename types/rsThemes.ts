// テーマグループの色と「その他」。Theme Returns / Theme Strength で使う。
// (rs_themes を読んでいた Theme Lines・Today's Members は Theme Strength に置き換えて削除)

/**
 * テーマグループごとの固定の色 (Theme Returns / Theme Strength の点の色)。「その他」は使わない。
 * 16 色は色覚の違いで見分けきれない組がある (8 色が上限) ので、色だけに頼らず
 * 凡例・グラフの見出し・ツールチップでテーマ名を必ず出す。
 */
export const THEME_COLORS: Record<string, string> = {
  '半導体・電子': '#2a78d6',
  'セキュリティ': '#eb6834',
  'ソフト・IT': '#6250d6',
  '防衛・宇宙・造船': '#00909e',
  'エネルギー・電力': '#eda100',
  '素材': '#b0651a',
  '機械・ロボット': '#1baf7a',
  '自動車': '#e34948',
  '建設・不動産': '#7a8a00',
  '金融・商社': '#2b55b8',
  'ゲーム・IP': '#e87ba4',
  '外食・食品・日用品': '#008300',
  '小売・レジャー': '#b8336a',
  '医薬・医療': '#18a3c4',
  '人材・サービス': '#b07ad9',
  '物流・海運': '#a1458f',
}
/** 「その他」と、表にない名前に使う色。 */
export const OTHER_COLOR = '#8a9099'

export function themeColor(group: string): string {
  return THEME_COLORS[group] ?? OTHER_COLOR
}

/** テーマが付いていない銘柄の集まり。表示はするが、増減の並びと Emerging / Fading の判定からは外す。 */
export const OTHER_GROUP = 'その他'
