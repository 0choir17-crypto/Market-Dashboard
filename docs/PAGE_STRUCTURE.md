# ページ構成（2026-09-05 時点）

Market-Dashboard（21 Cloud）の全画面の構成を、実際のコードから起こしたスナップショット。
Next.js 16 App Router / `output: "export"`（静的書き出し）、データは Supabase へクライアント直接接続。

---

## 1. 全体シェル

```
app/layout.tsx  (RootLayout, lang="ja")
└─ <Providers>                       components/Providers.tsx
   ├─ AuthProvider                   contexts/AuthContext.tsx   … Supabase Auth セッション
   └─ DateProvider                   contexts/DateContext.tsx   … 営業日ピッカーの共有状態
      ├─ <NavBar>                    components/NavBar.tsx      … sticky ヘッダー
      └─ {children}                  各ページ
```

- フォント: IBM Plex Mono / Sora / Noto Sans JP を `next/font` で読み込み、`globals.css` の `@theme` に配線。
- metadata: title `Market Dashboard` / description `日本株マーケットコンディション`。

### NavBar

並びは「読む → 選ぶ → 執行する → 振り返る」のワークフロー順。

| 表示ラベル | パス |
|---|---|
| Market | `/` |
| RS Themes | `/rs-themes` |
| Leaders | `/leaders` |
| RS Leaders | `/rs-leaders` |
| Earnings | `/earnings` |
| Daily Watch | `/today` |
| Watchlist | `/watchlist` |
| Trading | `/journal` |
| Notes | `/notes` |
| Guide | `/guide` |

- 左端: ブランド（`21` バッジ + `Cloud`）→ `/` へのリンク。
- 日付ピッカー: `/` と `/today` でのみ表示。過去日を選ぶとナビ枠がアンバー色に変わり「最新に戻る」ボタンが出る。
- 右端: 認証状態。未ログインは「🔒 ログイン」（`LoginModal`）、ログイン中はメール表示 + ログアウト。
  書き込み系テーブルは RLS で authenticated 限定（`supabase/migrations/20260704_secure_user_tables.sql`）。
- `/sectors33` はタブから除外済み（`/` に統合）。ルート自体は既存リンク用に残存。

---

## 2. ルート一覧

| ルート | ファイル | 種別 | 概要 |
|---|---|---|---|
| `/` | `app/page.tsx` | 画面 | Market Dashboard（指数・セクター・ブレッド） |
| `/rs-themes` | `app/rs-themes/page.tsx` | 画面 | RS Themes。一番上に **Theme Returns**（テーマごとに TODAY・1W・1M・6M の値幅を 14 日 ATR で割った R の中央値。`theme_returns`（全期間）/ `theme_returns_members`（代金 5 億以上・直近 63 営業日）。Groups (16) / Themes (約 68) の切り替え、Themes は Group で絞り込み、日付はセクション内で選ぶ。横棒のパネル 2 枚（既定 左 1W・右 6M、それぞれ期間タブ）、0 を境にプラス緑・マイナス赤、棒の長さはそのパネルの期間の最大に合わせる、R の大きい順。同じテーマにマウスを乗せると両パネルの行を強調、ツールチップに 4 期間の R・順位・騰落率の中央値・上がった割合。n_stocks 5 未満は薄く。行クリックでランキングの下に全幅の銘柄一覧（グループは中のテーマのチップで絞れる。既定は売買代金順、In universe only / Main theme only、★ = 4 期間の R がすべてプラス、主テーマは font-medium、コード → TradingView・銘柄名 → 四季報、Copy to TV で TSE:xxxx,… をコピー。63 営業日より前は一覧なしの案内）。取得は `lib/themeReturnsFetch.ts`、型と定数は `types/themeReturns.ts`、anon の読み取り権限は `supabase/migrations/20261201_theme_returns_read.sql`）。その下は RS 上位 約 2% の銘柄がどのテーマグループに集まっているか（`rs_themes` / `rs_themes_members`。21 日・63 日・126 日の 3 本）。上から Theme Lines（テーマごとの小さな折れ線、21d 濃・63d 薄・126d 点線、縦軸の最大は全グラフ共通。一度も 5 に届かないテーマは Minor themes に畳む。Lines / Heatmap の切り替えあり、Heatmap は段階の色）/ Today's Members（テーマ 1 行に 21d / 63d / 126d の銘柄を横 3 列のチップで並べる。行は 21d の件数順、チップは銘柄名（押すと TradingView）+ その期間の騰落率で騰落率順。コード・RS・細かいテーマはツールチップ）。ヘッダーに RS as of（rs_themes の max(date)。Theme Returns は自分の日付を持つ）。「その他」は Theme Lines の Minor themes の最後に置く。定数は `types/rsThemes.ts`。取得値は `lib/rsThemesFetch.ts` で型をそろえ、表示中の例外は `app/rs-themes/error.tsx` で画面に出す） |
| `/leaders` | `app/leaders/page.tsx` | 画面 | Liquid Leaders (リキッド・リーダー) |
| `/rs-leaders` | `app/rs-leaders/page.tsx` | 画面 | RS Leaders（Sector Board / Pullback Board。`rs_leaders` / `rs_leaders_sector`。札クリックで TradingView。Pullback Board の押しの段階 = Above 9EMA / 9-21EMA / 21-50EMA / 50-150EMA / Below 150EMA（週足 9EMA の上）/ Below W9EMA。線が密集している銘柄（spread_21_50 < 1.0）も同じ列に入れ、銘柄名の横に Tight の印。札の下段 = 9 / 21 / 50 / 150EMA までの ATR 距離） |
| `/earnings` | `app/earnings/page.tsx` | 画面 | Earnings Quality |
| `/today` | `app/today/page.tsx` | 画面 | Daily Watch（当日スキャナー結果） |
| `/watchlist` | `app/watchlist/page.tsx` | 画面 | Watchlist Journal（TradingView の操作記録・読み取り専用） |
| `/journal` | `app/journal/page.tsx` | 画面 | Trading（3 タブ: Positions / Journal / Risk） |
| `/notes` | `app/notes/page.tsx` | 画面 | Notes（自由メモ、自動保存） |
| `/guide` | `app/guide/page.tsx` | 画面 | Guide（見方・Screens・MC v4 解説・Glossary） |
| `/sectors33` | `app/sectors33/page.tsx` | 画面（別名） | Sector Selection 単体表示。中身は `/` と同じ `SectorSection` |
| `/portfolio` | `app/portfolio/page.tsx` | リダイレクト | → `/journal`（Trading に統合済み） |
| `/debug` | `app/debug/page.tsx` | 開発専用 | Supabase 疎通診断。production ビルドではスタブに置換 |

全ページ共通の骨格: `<main className="min-h-screen p-6">` +
`PageHeader`（タイトル / サブタイトル / 日付 / 再取得ボタン / 右側スロット）。

---

## 3. 各ページの中身

### `/` — Market Dashboard
サブタイトル: 日本株マーケットコンディション。`DateContext` の日付に連動。

1. `PageHeader`（タイトル / 日付 / Refresh）
2. 過去日バナー（最新以外を選択中のときのみ、アンバー）
3. ローディング / データなしカード
4. **My Trades** `components/market/MyTradesCard.tsx` — Market Regime の上の列に横いっぱいで 1 枚。左に数字、右に資産曲線（カードの中で常に表示）。
   - 保有中: 含み益の建玉数と平均の含み損益率 / 最大含み益からの戻し（`watchlist_events` の HOLD に入ったイベントの `ret_since_pct − max_ret_pct` の平均。基準はその日の終値）
   - 直近 10 件の決済: 勝敗と平均損益率 / 損益（円）/ 最大含み益 → 決済（`trades.mfe_pct` と損益率の平均。mfe が分かり mfe ≥ 決済の件だけ）/ 連敗
   - 資産曲線（損益率の累計）: 直近 10 件平均の上か下か / 高値からの下落（pt）と何件前が高値か / 累計損益（円）
   **色の判定は持たない**（損益の符号の緑赤は損益色）。成績は損益率（`pnl_pct`、無ければ 決済値 ÷ 建値 − 1）。
   R（初期ストップ基準）や ATR 倍は使わない。SBI の取り込み経由の行に初期ストップが無く損切りも柔軟で R を後から推定できず、
   ATR 倍も外部の埋め込みが要るわりに差が小さいため（2026-10 決定）。
   保有中の現在値は `watchlist_current.close_adj` を優先し、無ければ `daily_signals` の直近の終値。日付ピッカーには連動しない（`lib/myTradesState.ts`）。
   `watchlist_events.max_ret_pct` は決済後も更新され続けるので、決済済みの取りこぼしには使わない。
   詳細（見出しの「詳細」か左の数字から開く）= 資産曲線 + 保有中の一覧（最大列つき）+ 直近 10 件の決済（最大列つき）+ `/journal` へのリンク
5. **Market Regime** `components/market/IndexStateCards.tsx` — 6 枚（TOPIX / 日経225 / グロース250 / Market Breadth / Leaders 大型 / Leaders 中小）。
   幅 1,536px 以上は横 1 列、それ未満の PC 幅は 3 枚 × 2 段。どのカードもクリックで詳細モーダル。
   - 指数カード: 名前と終値 / 信号（色 + 言葉）/ 終値と EMA9 / 21 / 50 の距離（R。`market_conditions` の `{topix,nikkei,growth}_ext_ema{9,21,50}`、バッチ計算済み・null は —。+ 緑 / − 赤）。
     2026-11 に R を入れたので、EMA の向き（↑↓）・終値と EMA の並び・週足EMA9 / EMA50 との比較はカードから外した（詳細モーダルには残す）。
     R は `market` の行（日付ピッカーで選んだ日）から `indexExtR()`（`types/market.ts`）で読む。列が無ければ — になるだけ。
     R の横の括弧 = 5 営業日前（5 行前）からの変化（+ 緑 / − 赤）。別の問い合わせ `fetchIndexExtDiffs`（`lib/indexTrendFetch.ts`。直近 6 行）で取る。
     判定と R の間に直近 60 営業日の EMA9 / 21 / 50 の小さなチャート（`EmaMiniChart`。終値の線は引かない。EMA = 詳細チャートと同じ色、右端に名前）。
     EMA は判定と同じ計算（`lib/trendState.ts` の `emaChart`。取得した全期間で計算して末尾 60 本を切り出す）。縦軸は 60 日の EMA の最小〜最大で目盛りは出さない（終値との離れ具合は下の R で読む）。
     マウスを乗せた日は縦の点線と、見出しに日付・終値・各 EMA の値。
     判定は日足 EMA9 / EMA21 の位置と向き（`lib/trendState.ts`、向き = 5 営業日前の EMA との比較）。
     緑 = 終値 > EMA21・EMA21↑・終値 > EMA9・EMA9↑・EMA9 > EMA21 / 黄 = 押し（上向き EMA21 は維持）・下向き EMA21 を上抜け・上向き EMA21 を割り込み / 赤 = 下向き EMA21 の下。
     データ: `market_conditions` の `topix_price` / `nikkei_price` / `growth_price`（`lib/indexTrendFetch.ts`）。`gate_state` 系は使わない
   - 指数の詳細 `IndexDetailModal`: 判定の材料・期間リターン（1W / 1M / YTD / 1Y / To 52W High）・`TvChart`（EMA 9 / 21 / 50 / 150 + 市場出来高、期間 3M〜全期間）。
     日経・グロースは終値しか無いので終値の線で描く（`lib/indexChartFetch.ts`）
   - Breadth カード `BreadthStateCard`: 移動平均より上にある銘柄の割合 20 / 50 日線（判定）/ EMA150（`pct_above_ema150`）を縦に並べ、5 営業日差を ↑↓ で添える。
     判定（`lib/breadthState.ts`）: 50 日線 ≥70% = 緑「広範な強さ」（2026-10 の検証で黄から変更）/ 50〜70 = 緑「健全」（5 日差 ≤ −2 なら黄「健全だが低下中」）/ 30〜50 = 黄「まちまち」/ <30 = 赤「弱い・売られすぎ」（5 日差 ≥ +2 なら黄「売られすぎから回復中」）。
     詳細 = 割合 3 本の推移（`LineHistoryChart`）+ 従来の **BreadthPanel**（騰落・騰落レシオ・新高値安値）
   - Leaders カード `LeaderStateCard`（段ごとに 1 枚）: t21 / t63 の一覧の件数と 5 営業日差・5 日の出入り（t21 の一覧に入った / 外れた）・失速
     （t63 の一覧にいて t21 の一覧にいない割合）。**色の判定は持たない**（`lib/leaderState.ts`）。2026-10 の検証で、失速は普段から 70〜85% あって
     判定が毎日ほぼ赤になること、失速の高さとその後の値動きに関係が無いことが分かったため。増減の矢印も無彩色。営業日は liquid_leaders にある日付で数える。
     詳細 = 一覧の件数の推移（`liquid_leaders_sector` を日ごとに合算）+ 外れた・入った・失速した銘柄の一覧 + `/leaders` へのリンク
6. **Sectors** `components/market/SectorStateCards.tsx` — 33 業種の判定カード（1 列 2〜5 枚、画面幅で変わる）。書き方は指数カードと同じ: 信号 + EMA9 / 21 / 50 からの距離（R。`sector_index_ext_ema{9,21,50}_s33`。+ 緑 / − 赤）+ 注意の印（self_t63 ≤ −1）。
   EMA の向き・並びと自力 t21 / t63 はカードに出さない（詳細モーダルで見る）。
   R の横の括弧 = 5 営業日前（その業種の 5 行前）からの変化（+ 緑 / − 赤）。`lib/sectorTrendFetch.ts` で取得済みの行から出す。
   判定と R の間に指数カードと同じ 60 営業日の EMA9 / 21 / 50 のチャート（`EmaMiniChart`。狭いので `compact`: マウスの見出しは日付と終値だけ）。
   業種の EMA50 は業種指数の履歴が 150 営業日しか無いため TradingView と最大 2% ほどずれることがある。
   並びは 緑 → 黄 → 赤、同じ色の中は self_t21 の高い順。見出し右に色ごとの件数。日付ピッカーに連動。
   クリックで `SectorDetailModal`（`TvChart`、EMA 9 / 21 / 50 + 業種出来高。業種指数の OHLC は直近 150 営業日のみ）。
   データ: `sector_selection_s33`（`lib/sectorTrendFetch.ts`）
7. **Sector Details**（`<details>`、既定は閉じる）— 開いたときだけ `SectorSection` を描画・取得する。常に最新日（日付ピッカー非連動）

`components/chart/TvChart.tsx` = TradingView の構成に寄せた詳細チャート（左上の凡例: 名前・1D・日付・OHLC・前日比・EMA 値・出来高、カーソル位置に追従 / 右軸に最新値 / 下段に出来高 / ホイールで拡大縮小）。
旧 TOPIX チャート（`TopixChart`）と `PctAboveSmaChart` は削除。

データ: `market_conditions` から 1 行（最新モードは `order(date desc).limit(1)`、過去日モードは `eq(date)`）。
連打対策に `requestIdRef` で後着レスポンスを破棄。

#### SectorSection の内訳
2026-10-03 に旧セクタースコア（composite_score・4 成分・leading/neutral/lagging）をやめ、「業種の自力」（`self_t63` ほか）に置き換えた。
旧列は全期間 null で後日 DROP されるので、どこからも読まない。並びはすべて `self_t63` の高い順（null = 所属 5 社未満の業種は最後）。
- ヘッダー行: 見出し（`showHeading`）/ サブタイトル + 最新日 / MA 凡例 / 表示切替（チャート ⇄ テーブル）
- チャート表示: `SectorChartGallery`（→ `SectorCandleChart`）。カード見出し = 業種名・注意の印・Self t63 と 5 日差の矢印。
  重ねる指標 = なし / Self t63 / Self t21（縦軸 −4〜+4 固定）。チャート下のセル = Self t63・Self t21・Med/Idx・VA z・VA up・N（対象/全銘柄）、その下に Ext R EMA9 / 21 / 50
- テーブル表示: `SectorSelectionTable`（→ `SectorChangeCells`）。列 = Sector・Self t63・Self t21（主の指標。t 値そのもの）・Δ t63 5d・Δ t21 5d・Med vs Idx t21・VA share z250・VA up 21/63・Ext R EMA9 / 21 / 50（業種指数の終値と EMA の距離）・N 対象・N 全銘柄。
  行を開くと期間リターン / TOPIX 超過と空売り内訳
- 注意の印 = `self_t63 ≤ −1`（注意色の文字「注意」1 つだけ。塗りつぶしは使わない）。5 日差 = 一覧は別列 Δ t63 / Δ t21 に数値（±0.1 以上で緑 / 赤）、チャートカード見出しは self_t63 の矢印（`SelfStrength.tsx`）
- 下部: 「N営業日の推移（RRG: self_t63 × self_t21）」— 既定は折りたたみ（`<details>`）。`SectorRRG33` = 横 self_t63 / 縦 self_t21、0 中心、横 −1 に注意の点線
- データ: `sector_selection_s33` ほか（`lib/sectorSelectionFetch.ts`, `sectorSelectionHistoryFetch.ts`（`selfDiffs` で 5 日差）, `sectorIndexChangeFetch.ts`, `sectorPriceFetch.ts`）

#### BreadthPanel の内訳（カード 3 枚。Breadth カードの詳細モーダル内）
| カード | チャート |
|---|---|
| Adv / Dec（値上がり比率の推移） | `AdvDecChart` |
| Adv/Dec Ratio（騰落レシオ＝過熱度） | `AdvDecRatioChart` |
| New Highs / Lows | `NhNlDiffChart` |

---

### `/leaders` — Liquid Leaders (リキッド・リーダー)
サブタイトル: 機関投資家が大量に売買できる銘柄のうち、市場平均を上回る買いが入り続けている銘柄。市場の状況の確認用（売買タイミングではない）。

- ヘッダー右: 日付セレクト（ページ独自。`DateContext` は使わない。選択肢は表示日と無関係に全履歴）/「最新に戻る」/ 銘柄コード・銘柄名の検索ボックス
- 過去日バナー / ErrorBanner / ローディング / データなし
- 本体 = タブ 4 つ（既定 Sector Board）+ 下に `ReadingNotes`（読み方の注記。既定は閉じる `<details>`）
  1. **Sector Board** `components/leaders/LiquidSectorBoard.tsx` — RS Leaders の Sector Board と同じ並べ方。大型・中小は行の中で左右に並べる（幅 1,024px 未満は縦に積む。切替なし）。
     行 = 33 業種（既定は銘柄のある業種だけ）。左 = 業種名・業種の判定（Market タブと同じ。`fetchSectorTrends(表示日)`）。段ごとのセルの上に t63 / t21 の件数と
     「業種の大きさから見込む件数との差」（業種 × 週ヒートマップと同じ計算、表示日の値）・t63 の差の折れ線（直近 63 営業日）。
     段ごとのセルの下 = 札（`byListOrder` の順）。塗り = t63 の一覧にいる（数字 t63、濃さ = 入る線 +1 以上 / 入る線以上 / 入る線未満）、枠だけ = t21 の一覧だけ（数字 t21）。
     ↑↓ = 5 営業日前からの t の増減（±0.1 以上）、新 = 5 営業日前に一覧にいない、T2.3× = Turnover 2.0× 以上。
     並び = 見込みとの差 t63（既定。大型 + 中小の合計）/ 同 t21 / Trend / 銘柄数。検索に合わない札は薄くする。札クリック → TradingView
  2. **Pullback Board** `components/leaders/LiquidPullbackBoard.tsx` — RS Leaders の Pullback Board と同じ並べ方。大型・中小は分けずに 1 枚（札の濃さの基準 = 各銘柄の段の入る線。ツールチップに段を出す）。
     対象 = 表示日の全行。列 = 押しの段階 0〜5（日足 9 → 21 → 50 → 150EMA → 最後に週足 9EMA。`pullbackStage`、RS Leaders と同じ判定）。線が密集している銘柄（spread_21_50 < 1.0）も同じ列に入れ、銘柄名の横に Tight の印。
     列と描き方は RS Leaders と共用（`buildPullbackColumns` / `components/rsLeaders/StageColumns.tsx`）。列の中は基準の線に近い順。
     札は Sector Board と同じ（`liquidChipUi.tsx`）+ 下段に 9 / 21 / 50 / 150EMA までの ATR 距離（RS Leaders の `Dists`）。
     距離の列（d_ema9 / d_ema21 / d_ema50 / d_ema150 / d_ema9_weekly / spread_21_50）は 2026-11 に `liquid_leaders` へ追加（定義は rs_leaders と同じ）。d_ema9〜50 が無い行は件数だけ出す
  3. **Table** — `LiquidLeadersTable` × 2。段 (large=大型: 売買代金上位 200 位・ADR 2% 以上・t 2.0 で入る / mid=中小: 201〜1,000 位・ADR 3% 以上・t 1.5 で入る。出る線はどちらも入った後の最高値 − 1) ごとに 1 表（幅 1,760px 以上は左 大型 / 右 中小、それより狭いと上 大型 / 下 中小）。列は Code / Name・Sector（業種）・t21 (5d Δ)・t63 (5d Δ)・Gap（t21−t63）・Turnover ×60d（代金の勢い va_trend。色なし）・Since t21・Since t63（その一覧に入った日。いなければ —）。既定は t63 の一覧にいる銘柄を t63 の高い順、その後ろに t21 の高い順
  4. **業種 × 週** `SectorWeekHeatmap` — 業種 × 週（直近 52 週。`liquid_leaders_sector` の「業種の大きさから見込む件数との差」の週平均。上 t21 / 下 t63、左 大型 / 右 中小の 4 枚を同時表示。濃淡は緑 3 段（1 未満 / 1〜3 / 3 件以上）。並びだけ切替）
  - t63 × t21 の散布図（`LeaderScatter`）は 2026-11 に削除（使っていなかったため）
- データ: `lib/liquidLeadersFetch.ts`（`fetchLiquidLeadersSnapshot`（表示日と 5 営業日前の 2 回）/ `fetchLiquidLeaderDates` / `fetchLiquidSectorDays`）

---

### `/earnings` — Earnings Quality
サブタイトル: 決算品質 — 当日決算開示銘柄の品質スコア（0-9、1Q と FY は構造的に最大 7）・翌営業日（D+1）寄り買い候補。

- ヘッダー右: 最新開示日 + **FreshnessBadge**（`classifyFreshness` による鮮度色分け）/ 日付セレクト /「最新に戻る」
- 閑散期バナー: 3・6・9・12 月かつ 6 営業日以上前のときだけ赤バナーで「今日のデータではない」と明示
- 過去日バナー / ErrorBanner / ローディング / データなし
- 本体: `EarningsQualitySection`（スコア列、Q 別ランキング、重複行を最新 Q のみに絞るトグル 等）
- データ: `earnings_quality`（`lib/earningsQualityFetch.ts`）、型は `types/earningsQuality.ts`

---

### `/today` — Daily Watch
`DateContext` に連動。見出し日付は現役スキャナーの最大 date のみから決定（廃止テーブルは参照しない）。

1. `PageHeader` / 過去日バナー（フォールバック日も併記）/ ErrorBanner / ローディング
2. **StructurePivotSection** — 「Structure Pivot」
   押し安値切り上がり（HL）から作る構造の 1st（建玉ライン = HL + 0.618 戻し）/ 2nd（スイングハイ）ヒット。
   本日ヒット銘柄のみ。終了済み（TP2 / Stop）は除外。→ `StructurePivotCard`
3. **EmaSetupsSection** — 「EMA Setups」
   EMA 9 / 21 / 50 と EMA21L（安値で計算した EMA21）に到達し、安値が線の直下 0.1ATR 帯で踏みとどまった日。
   行の区別は `line` 列（PK `(date, code, line)`、2026-10-21 に `ema` から変更）。
   `ipo = true`（上場250本未満で EMA150 系条件を免除）の銘柄には IPO バッジ。
   ※統計的エッジ無し（勝率 23.6% vs ベースライン 23.1%）と明記した上でのスクリーニング用リスト。→ `EmaSetupCard`

- 複数シグナル重複（同一 code が 2 スキャナー以上に出現）は `multiHitCodes` で黄色強調
- 各カードから `PositionModal` を直接開ける。ウォッチリストへの追加ボタンは廃止し、
  `CopyTickerButton`（`TSE:XXXX` をクリップボードにコピー → TradingView に貼る）に置き換え
- 業種による印は無い（旧 composite_score ≥ 60 の業種を緑にしていたのは 2026-10-03 に廃止）
- Inside Day（`inside_day_setups`）は 2026-10-04 に廃止。画面・取得とも削除
- データ: `lib/todayFetch.ts`（`ema` / `struct`）

### `/watchlist` — Watchlist Journal
サブタイトル: TradingView の操作記録 — 何を拾い、何を落としたか。

**読み取り専用**。追加・編集・削除の導線は無い（編集は TradingView 側で行い、Chrome 拡張が
30 分おきのスナップショットの差分からイベントを復元して Supabase に配信する）。
旧「手入力の候補管理」画面は 1 件も入力されないまま 2026-09-05 に廃止し、`watchlist` テーブルも drop 済み。

- ヘッダー右: **SnapshotFreshnessBadge**（最終記録時刻 + 鮮度）のみ
  - 鮮度は **実時間ベース**（<24h 緑 / 24-48h 黄 / >48h 赤）。記録は土日祝にも走るため、
    `/earnings` の `classifyFreshness`（営業日ベース）は流用せず `types/watchlistJournal.ts` に専用実装。
    拡張は TradingView を開いた時にしか撮らない（＝古い＝異常とは限らない）ので、文言は事実のみ
  - **日付セレクトは持たない**。日付に依存するセクションが無い（`DateContext` も当然使わない）
- 本体 2 セクション
  1. **CurrentStateTable**（`Current State`）— `watchlist_current` を state でグループ化
     （`HOLD → READY → FOCUS → SECOND → SHORT → OTHERS → INBOX → SOLD`）。既定ソートは滞在日数の降順。
     `SOLD`（売却済アーカイブ）は既定で折りたたむ。列は 15 列:
     `Code / Name` `Sector` `Since` `Days` `Entry → Now` `Return` `ADR %` `ATR14`
     `1R（21EMA Low）` `1R %（21EMA Low）` `RR2（21EMA Low）` `RR2 %（21EMA Low）` `RS` `52W High` `Ext R (50MA)`
  2. **MissedBoard**（`Missed Board`）— 主役。Watch list に入れたが **その exit の date より前に HOLD に
     なっていない**銘柄を `from_state` 別に集計し、`max_ret_pct` 降順で並べる。READY からの離脱を強調。
     同一 code の exit は畳まず全件出す。全列ソート可（既定は `Max Gain` 降順、NULL は昇降とも末尾）。列は 11 列:
     `Date` `Days` `Code / Name` `Price` `Sector` `From` `Stay` `Return` `Max Gain` `Max Draw` `ADR %`
     — `Days` は落としてからの経過**営業日**数、`Stay` は落とす前にその状態に居た**暦日**数で数え方が違う
- 「今日の差分」セクションは**置かない**。当日の移動は「現在の状態」の `since` / 滞在日数に出るため
- 銘柄セルはプロジェクト共通のティッカークリック規約（`lib/tickerLinks.ts`）に従う:
  **コード → TradingView / 銘柄名 → 四季報**
- 列見出しとセクション名は英語、説明ツールチップは日本語（repo の表記規約どおり）
- **21EMA 系リスク列**（2026-09-05 に両テーブルへ 7 列追加）: `1R` は安値 21EMA にストップを置いた
  ときの値幅で、TradingView の Cockpit BT10 / ADR×ATR と同じ値。円建ては呼値に丸めていない生値なので
  TV 表示と数円ずれる（照合は % 側で行う。% は小数第 2 位まで一致）。`1R %` が 8 以上は
  RR2:1 が成立せずエントリー対象外だが、**画面では色も印も付けない**（判断は数値を見て手で行う）
- **勝率・PF・期待値は出さない**（サンプル過少。集計は中央値までで、件数を明記）
- `scanner_names` は両テーブルとも非表示（空の意味が「スキャナーが拾えなかった」と
  「その日リストを貼らなかった」で区別できず、読み手を誤らせるため）
- データ: `watchlist_events` / `watchlist_current`（`lib/watchlistJournalFetch.ts`）、型は `types/watchlistJournal.ts`

---

### `/journal` — Trading（3 タブ）
サブタイトル: 21 Cloud — ポジション・トレード記録・分析・リスク管理。ヘッダーに「＋ 新規トレード」。

| タブ | 内容 |
|---|---|
| **Positions**（既定） | `PositionsTab` — 保有中ポジション一覧 |
| **Journal** | `JournalStats` → `EquityCurveChart` → `PeriodPerformance` → `ReasonPerformance` → `TagPerformance` → `TradeList`（`sections={['closed']}`、行展開で `ReviewSection`） |
| **Risk** | `RiskTab` — 連敗・リスク設定 |

- モーダル: `PositionModal`（新規／エントリー + 任意のリスク・イグジット）/ `CloseTradeModal` / `EditTradeModal`
- データ: `trades` は `fetchAllPaged` で全件取得（旧 `.limit(500)` を廃止）、`risk_settings` は 1 行
- 補助: `lib/tradeResult.ts` / `lib/mfeMae.ts` / `lib/reviewTags.ts`

---

### `/notes` — Notes
サブタイトル: メモ / 気を付けること。Supabase に自動保存され、全端末で同期。

- 2 ペイン: 左＝メモ一覧（スニペット + 更新日時、ピン留め対応）/ 右＝タイトル + 本文エディタ
- 自動保存（デバウンス）。メモ切替・アンマウント時は `pendingRef` から flush して入力消失を防止
- 旧 localStorage の単一メモは初回アクセス時に `migrateLocalNotes()` で 1 件ずつ吸い上げ
- 削除は `ConfirmDialog`。エラーは `ErrorBanner`
- データ: `notes`（`lib/notesFetch.ts`）

---

### `/guide` — Guide
サブタイトル: ダッシュボードの見方 — Daily Watch（ウォッチリスト）・Trading（記録）・Screens・Market Condition v4。

セクション構成（すべて静的コンテンツ、`<h2>` 見出し + カード）:

1. Daily Watch — ウォッチリスト
2. Trading — トレード記録
3. Screens（`SCREEN_GUIDE_V4` テーブル。採用 2 screens: `DIV_DY_Incr_EpsGr` / `FCT_ValueQuality_CRS`、旧 11 screens は Phase 2.1 で legacy 表示のみ）
4. Market Condition (MC)
5. 8 Factors (v4) — 各ファクターの中身
6. Dynamics (v4) — Velocity / Duration / Shock（3 軸 13 列）
7. Glossary（用語テーブル）

---

### `/sectors33` — Sector Selection（単体表示）
`/` に統合済みだが、既存ブックマーク用に `SectorSection`（`showHeading={false}`）を単体で表示するだけのページ。

### `/portfolio` — リダイレクト
`redirect('/journal')` のみ。Trading への統合の名残。

### `/debug` — Supabase Debug（開発ビルド限定）
`process.env.NODE_ENV === 'production'` のとき実装ごとスタブに置換（公開サイトでの偵察情報化を防ぐ）。
Env 表示 / `market_conditions` 最新行プローブ / anon ロールでのテーブル別 HEAD count。
探査対象: `market_conditions`, `ema_setups`, `structure_pivot_events`, `mc_v4_raw_history`,
`sector_selection_s33`, `sector_index_prices`, `chart_ohlcv_cache`, `trades`,
`watchlist_events`, `watchlist_current`, `risk_settings`。

---

## 4. 共通コンポーネント

| ファイル | 用途 |
|---|---|
| `components/shared/PageHeader.tsx` | 全画面のヘッダー（title / subtitle / date / isLatest / onRefresh / children スロット） |
| `components/shared/ErrorBanner.tsx` | 取得失敗の明示（`onRetry` 付き）。空データと誤認させないため |
| `components/shared/Modal.tsx` | モーダルの土台 |
| `components/shared/ConfirmDialog.tsx` | 削除等の確認 |
| `components/shared/Tooltip.tsx` | 補足説明 |
| `components/auth/LoginModal.tsx` | NavBar からのログイン |
| `components/market/RefreshButton.tsx` | 再取得ボタン |

---

## 5. データソース（Supabase テーブル → 画面）

| テーブル | 使用画面 |
|---|---|
| `market_conditions` | `/`（Market Regime の指数・Breadth カードと各詳細）、`/debug` |
| `sector_selection_s33` | `/`, `/sectors33` |
| `earnings_quality` | `/earnings` |
| `liquid_leaders` | `/leaders`（日次一覧・5 日比・日付ピッカー） |
| `liquid_leaders_sector` | `/leaders`（業種 × 週ヒートマップ） |
| `ema_setups` / `structure_pivot_events` | `/today`（`lib/todayFetch.ts`） |
| `trades` / `risk_settings` | `/journal` |
| `watchlist_events` | `/watchlist`（差分・見逃しボード・鮮度判定） |
| `watchlist_current` | `/watchlist`（現在の状態） |
| `notes` | `/notes` |
| `chart_ohlcv_cache` | `components/journal/TradeChart.tsx`（`lib/chartData.ts`） |

---

## 6. 現在どのページからも到達しないコンポーネント

`components/chart/` `components/signals/` `components/structurePivot/` `components/watchlist/` は
2026-09-05 の Watchlist Journal 移行で削除しました（いずれもルートから到達不能で、`tsconfig.json` の
`include` が `**/*.tsx` のため型チェックだけが走り続けている状態でした）。道連れに未参照となった
`lib/chartFetch.ts` `lib/cockpit.ts` `lib/structurePivotDraw.ts` `lib/structurePivotFetch.ts`
`types/signals.ts` `types/structurePivot.ts`、および `types/portfolio.ts` の `WatchlistItem` 型も削除済み。

**到達不能ファイルは 2026-09-06 に一掃済み。現在 0 件。**

| 削除したファイル | 経緯 |
|---|---|
| `components/market/IndexCard.tsx` / `IndexChart.tsx` / `ScoreGauge.tsx` / `EntryGateCard.tsx` / `RefreshButton.tsx` | MC v4 廃止時に画面から外れた。`IndexChart` は `IndexCard` からのみ参照されていたので道連れ |
| `components/portfolio/HistoryTab.tsx` | Trading の 3 タブ統合（`7661c18`）で外れたあと、2 か月半のあいだ 3 回編集されていた |

道連れで消えたもの: `lib/marketChartData.ts#fetchGateScoreTimeSeries`（`EntryGateCard` 専用）、
`lib/chartColors.ts#REGIME_RAMP`（`ScoreGauge` 専用）。
`lib/marketChartData.ts` の残り 4 つの fetch は `BreadthPanel` 経由で現役。

> **なぜ 2 か月半も残ったか** — `tsconfig.json` が `**/*.tsx` を見るので、
> import されていないファイルも型チェックと lint の対象になる。ビルドには入らない
> （Next のツリーシェイクで落ちる）が、共通層を触るたびに修正コストだけが乗る。
> 実際 2026-09-06 のカラー移行では、直した生 16 進 57 個のうち 33 個がこの
> 死んだコードの中だった。画面から外したら同じコミットでファイルも消すこと。

> README の「ディレクトリ構成」にある `components/vcp/` と `components/sectors/` は存在しません
> （`sectors33/` に統合）。

---

## 7. 画面遷移図

```
NavBar ──┬─ /            Market ─── Market Regime（指数 3 + Breadth）/ 業種カード / SectorSection（畳み）
         ├─ /leaders     Liquid Leaders
         ├─ /earnings    Earnings Quality
         ├─ /today       Daily Watch ── Structure Pivot / EMA Setups
         │                 └─ カードから TSE:XXXX コピー・PositionModal
         ├─ /watchlist   Watchlist Journal ── 現在の状態 / 差分 / 見逃しボード（読み取り専用）
         ├─ /journal     Trading [Positions | Journal | Risk]
         ├─ /notes       Notes
         └─ /guide       Guide

（ナビ外）
  /sectors33  → SectorSection 単体（/ に統合済み・リンク互換用）
  /portfolio  → redirect → /journal
  /debug      → 開発ビルドのみ
```
