// トレードのセットアップ（trades.screen_name に表示名をそのまま保存）。
// 2026-11-28: Screen（スキャナー名）を Setup に置き換え。旧値は supabase/migrations/20261128_setup_names.sql で消去。
export const SETUPS = [
  'Base Breakout',
  'VCP',
  'Bull Flag / High Tight Flag',
  'Episodic Pivot',
  'EMA Pullback',
  'Parabolic Long',
  'Undercut and Rally',
  'Daily Trendline Break',
  'Short',
] as const

export type Setup = (typeof SETUPS)[number]

export function isSetup(v: string | null | undefined): v is Setup {
  return v != null && (SETUPS as readonly string[]).includes(v)
}
