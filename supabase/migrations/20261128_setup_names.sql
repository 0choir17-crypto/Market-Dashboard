-- 2026-11-28: trades.screen_name を「セットアップ」に転用する。
-- 選択肢は lib/setups.ts の SETUPS。それ以外の旧値（EMA Setup / Structure Pivot / VAH Breakout /
-- Weekly MA Reclaim / DIV_DY_Incr_EpsGr / FCT_ValueQuality_CRS / other など）は消去する。
-- 実行前の確認:
--   select screen_name, count(*) from trades group by 1 order by 2 desc;
update trades
set screen_name = null
where screen_name is not null
  and screen_name not in (
    'Base Breakout',
    'VCP',
    'Bull Flag / High Tight Flag',
    'Episodic Pivot',
    'EMA Pullback',
    'Parabolic Long',
    'Undercut and Rally',
    'Daily Trendline Break',
    'Short'
  );

comment on column trades.screen_name is
  'セットアップ（lib/setups.ts の SETUPS の表示名）。列名は旧 Screen のまま';
