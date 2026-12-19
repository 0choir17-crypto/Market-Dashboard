// Theme Returns — テーマごとの値幅を ATR で割った R の中央値。
// 配信: jquants-scanner scripts/daily/theme_returns.py → theme_returns / theme_returns_members
//
// R = (終値 − n 営業日前の終値) / その日の 14 日 ATR。n = TODAY 1 / 1W 5 / 1M 21 / 6M 126 営業日。
// % ではなく R にしているのは、% だと値動きの大きいテーマ (半導体など) が上げ週は上位・下げ週は
// 下位に来るだけになるため。

export type TrPeriod = 'today' | '1w' | '1m' | '6m'

export const TR_PERIODS: { key: TrPeriod; label: string }[] = [
  { key: 'today', label: 'TODAY' },
  { key: '1w', label: '1W' },
  { key: '1m', label: '1M' },
  { key: '6m', label: '6M' },
]

/** Theme Strength / Sector Strength の RS の期間。1M 21 / 3M 63 / 6M 126 営業日。短い期間は Theme Returns の R で見る。 */
export type RsPeriod = '1m' | '3m' | '6m'

export const RS_PERIODS: { key: RsPeriod; label: string }[] = [
  { key: '1m', label: '1M' },
  { key: '3m', label: '3M' },
  { key: '6m', label: '6M' },
]

export type TrLevel = 'group' | 'theme'

/** n_stocks がこれ未満のテーマは数銘柄で値が大きく動くので、行を薄く出す (順位はそのまま)。 */
export const THIN_THEME_MIN = 5

/** theme_returns_members を残す営業日数。これより前の日は銘柄一覧が無い。 */
export const MEMBERS_KEEP_DAYS = 63

export type ByPeriod = Record<TrPeriod, number | null>

/** theme_returns: テーマ × 日 (PK: date, level, name)。値は条件なしの全銘柄の中央値。 */
export type ThemeReturnRow = {
  date: string
  level: TrLevel
  name: string
  /** theme のとき属するグループ。group のときは自分の名前 */
  parent_group: string
  sort_order: number
  n_stocks: number
  /** R の中央値 */
  r: ByPeriod
  /** 同じ日・同じ level の中の順位 (1 = R が一番大きい) */
  rank: ByPeriod
  /** R > 0 の銘柄の割合 (0〜1) */
  up: ByPeriod
  /** 騰落率 (%) の中央値 */
  pct: ByPeriod
}

/**
 * theme_returns_members: 銘柄 × 日。20 日平均売買代金 5 億以上の銘柄だけ、直近 63 営業日だけ。
 * テーマが無い銘柄も入る (theme_groups が空。業種の集計用)。
 */
export type ThemeReturnMember = {
  date: string
  code: string
  co_name: string | null
  r: ByPeriod
  pct: ByPeriod
  /** 63 営業日の騰落率 (%) */
  pct_3m: number | null
  /** 期間ごとの RS 1〜99。全個別株の中の順位なので、画面側で付け直さない */
  rs: Record<RsPeriod, number | null>
  /** 全体RS (rs_leaders の rs_rating と同じ値) */
  rs_rating: number | null
  sector_code: string | null
  sector_s33: string | null
  close: number | null
  atr_14: number | null
  turnover_oku: number | null
  adr_pct: number | null
  volume_ma20: number | null
  /** RS Themes / RS Leaders と同じ「入れる銘柄」(代金 5 億・ADR 4.0・出来高 20 万) */
  in_universe: boolean
  theme_groups: string[]
  theme1: string | null
  theme2: string | null
  theme3: string | null
}

/** TODAY・1W・1M・6M の R がすべてあり、すべてプラス (反発だけではない銘柄)。 */
export function allPositive(r: ByPeriod): boolean {
  return TR_PERIODS.every(p => {
    const v = r[p.key]
    return v != null && v > 0
  })
}
