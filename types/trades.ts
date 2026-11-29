export interface Trade {
  id: number
  ticker: string
  company_name: string | null
  screen_name: string | null
  entry_date: string
  entry_price: number
  shares: number
  exit_date: string | null
  exit_price: number | null
  pnl: number | null
  pnl_pct: number | null
  result: 'WIN' | 'LOSS' | 'BREAKEVEN' | null
  memo: string | null
  status: 'plan' | 'open' | 'closed'
  created_at: string
  updated_at: string

  // Portfolio統合用
  sector_s33: string | null
  stop_price: number | null
  /** 建玉時の初期ストップ（不変）。R = (exit − entry) / (entry − initial_stop)。
   *  stop_price はトレールで動くため R の分母には使わない。 */
  initial_stop?: number | null
  stop_21l: number | null
  cost_basis: number | null
  init_risk_pct: number | null
  target_r: number | null
  target_price: number | null
  exit_reason: string | null
  /** 損切り基準の R = (exit − entry) / (entry − initial_stop) */
  r_multiple: number | null
  /** ATR 基準の R = (exit − entry) / atr_at_entry（損切り価格が無くても出せる代用値） */
  r_atr?: number | null
  /** 買う前日の 14 日 ATR（RMA）。分割は買った日の価格水準に補正済み */
  atr_at_entry?: number | null

  // シグナルスナップショット
  signal_price: number | null
  rs_at_entry: number | null
  rvol_at_entry: number | null
  adr_at_entry: number | null
  dist_ema21_at_entry: number | null
  stop_pct_at_entry: number | null
  mc_met_at_entry: boolean | null
  mc_condition_at_entry: string | null

  // 売った日の指標（参考）
  rs_at_exit?: number | null
  rvol_at_exit?: number | null
  adr_at_exit?: number | null

  // 振り返り (bigger P1)
  review_tags?: string[]
  lesson_learned?: string | null
  entry_reason?: string | null
  /** エントリー種別（lib/entryTypes.ts） */
  entry_type?: string | null
  reviewed_at?: string | null

  // MFE / MAE (P2)
  mfe_price?: number | null
  mfe_date?: string | null
  mfe_pct?: number | null
  mae_price?: number | null
  mae_date?: string | null
  mae_pct?: number | null

  // エントリー状況（2026-11-28 追加。sql/trades_entry_features.sql / fill_trades_entry_features.py が埋める）
  // 「前日」= 買った日の前営業日の終値時点。1R = atr_at_entry。同じ建玉の行は全部同じ値。
  dist_ema9_adr?: number | null
  dist_ema21_adr?: number | null
  dist_ema50_adr?: number | null
  ema9_touch_n?: number | null
  rise_from_63d_low_pct?: number | null
  /** 2026-11-29 に 40日 → 63日（63日安値の列と揃える） */
  days_since_63d_high?: number | null
  pullback_from_63d_high_pct?: number | null
  days_since_52w_high?: number | null
  vol_5d_vs_50d?: number | null
  // 地合い（2026-11-29。sql/trades_entry_features_regime.sql。買う前日の終値時点、Market Regime と同じ判定）
  /** 'green' | 'yellow' | 'red'（classifyTrend） */
  mkt_topix_signal?: string | null
  mkt_topix_ext_ema9?: number | null
  mkt_topix_ext_ema21?: number | null
  mkt_growth_signal?: string | null
  mkt_growth_ext_ema9?: number | null
  mkt_growth_ext_ema21?: number | null
  mkt_pct_above_sma50?: number | null
  /** 50日線より上の割合の 5 営業日前との差（ポイント） */
  mkt_pct_above_sma50_chg5d?: number | null
  mkt_pct_above_ema150?: number | null
  /** 'green' | 'yellow' | 'red'（classifyBreadth） */
  mkt_breadth_signal?: string | null
  mkt_ad_ratio_25?: number | null
  mkt_nh_nl_diff?: number | null
  /** 買った銘柄の業種（sector_s33）の業種指数 */
  sec_signal?: string | null
  sec_ext_ema9?: number | null
  sec_ext_ema21?: number | null
  /** (買値 − 当日安値) ÷ 1R。当日安値は買った後に決まる */
  entry_above_day_low_r?: number | null
  day_low_stop_wider_than_adr?: boolean | null
  days_since_ll?: number | null
  r_from_ll?: number | null
  days_since_hl?: number | null
  r_from_hl?: number | null
  days_since_hh?: number | null
  r_from_hh?: number | null
  days_since_lh?: number | null
  r_from_lh?: number | null
  r_to_pivot_long?: number | null
  r_to_pivot_short?: number | null
  sp_long_state?: string | null
  sp_short_state?: string | null
  // 結果側（物差しの切り替えにだけ使う。状況の列としては扱わない）
  broke_day_low_within_5d?: boolean | null
  sim_r_daylow_stop_9ema_exit?: number | null
  /** 同日決済は null */
  mfe_r?: number | null
  mae_r?: number | null
}
