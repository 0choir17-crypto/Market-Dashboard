import { supabase } from '@/lib/supabase'
import type { EmaSetupCardRow, EmaSetupRow } from '@/types/emaSetups'
import { groupByCode } from '@/types/emaSetups'
import type { StructurePivotCardRow } from '@/types/structurePivotEvents'
import type { VahBreakoutRow } from '@/types/vahBreakouts'
import type { WeeklyMaReclaimRow } from '@/types/weeklyMaReclaim'

// Daily Watch — 「毎朝チャートを開く銘柄」を機械的に絞り込んだウォッチリスト。
// jquants-scanner が毎日・平日引け後 (~18:00 JST) に当日分を upsert（冪等）。
//
// 2026-08-29 の配信側スキャナー刷新に追随:
//   撤去 — coil_pullback_setups / ma_pullback_setups / volume_ignition /
//          spring_setups / box_breakout_events（+ 別タブの momentum_leaders）。
//          テーブル自体は DROP されていないが更新が止まったため、参照を残すと
//          2026-08-28 の内容を現役のように表示し続けてしまう。よってクエリごと削除。
//   新設 — ema_setups（Step1d）。押し目系（旧 ma / coil pullback）の後継。
//
// 2026-09-21 の配信側スキャナー新設に追随:
//   新設 — inside_day_setups（Step1e）。
// 2026-10-04: Inside Day を廃止。inside_day_setups はどこからも読まない。
// 2026-10-24: vah_breakouts（Step1k, VAH 上抜け）を新設。
// 2026-11-08: vah_breakouts を Pine v9 (v3.25) の 3 種のシグナルへ置換（signal / r_atr 列を追加。直近10営業日を毎晩入れ直し）。
const EMA_SETUPS_TABLE = 'ema_setups'
const VAH_BREAKOUTS_TABLE = 'vah_breakouts'
const STRUCTURE_PIVOT_TABLE = 'structure_pivot_events'
// 2026-12-01: structure_pivot_events を HL のままでピボット未到達の銘柄（signal='HL'、評価日の行）へ置換。
// 2026-11-09: weekly_ma_reclaim（Step1m, 週足 4 本線）を新設。週次（週の最後の営業日の夜だけ更新）。
const WEEKLY_MA_RECLAIM_TABLE = 'weekly_ma_reclaim'

// structure_pivot_events は 2026-12-01 から「評価日の行」モデル（signal='HL'）。
// 旧形式（signal '1st' / '2nd'）の行も残っているので signal で絞る。
const STRUCTURE_PIVOT_SIGNAL = 'HL'

export type TodayResponse = {
  emaDate: string | null
  ema: EmaSetupCardRow[]
  // ema_setups の Supabase DDL が未実行（テーブル未配備）なら true。
  // 「0 件の日」と「まだテーブルが無い」を UI で区別するために必要。
  emaTableMissing: boolean
  structDate: string | null
  struct: StructurePivotCardRow[]
  vahDate: string | null
  vah: VahBreakoutRow[]
  // vah_breakouts の DDL が未実行なら true（ema と同じく「0 件の日」と区別する）。
  vahTableMissing: boolean
  // weekly_ma_reclaim は週次。weeklyDate = その週の最後の営業日で、日次テーブルの日付とはずれる。
  weeklyDate: string | null
  weekly: WeeklyMaReclaimRow[]
  weeklyTableMissing: boolean
  // 取得失敗の詳細（null なら全クエリ成功）。「0 件」と「取得失敗」を UI で区別するため。
  error: string | null
}

// テーブル未存在（PostgREST の schema cache に無い）エラーか判定する。ema_setups /
// structure_pivot_events は外部 jquants-scanner が作る配信テーブルで、DDL 未実行の環境では
// PGRST205 が返る。これを「取得失敗」ではなく「未配備」として穏当に扱い、他セクションや
// バナーを巻き込まない。
function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (error.code === 'PGRST205' || error.code === '42P01') return true
  return /Could not find the table|schema cache/i.test(error.message ?? '')
}

// EMA タッチ候補（ema_setups）を単一 date で読む。
// PK は (date, code, line) で 1タッチ=1行（2026-10-21 に ema → line。EMA21 low 追加のため）。
// 同じ銘柄が同日に複数の線へタッチすれば最大 4 行出るので、表示前に groupByCode() で銘柄単位へ畳む（案1）。
//
// 他スキャナーと違い「連続ヒットの除外」は掛けない。同じ銘柄が何日続けて出るかは
// fresh 列が情報として持っており、配信側もフィルタ条件にしていないため。
async function fetchEmaSetups(date: string | null): Promise<{
  date: string | null
  rows: EmaSetupCardRow[]
  tableMissing: boolean
  error: string | null
}> {
  // 上限日（過去スナップショット閲覧時はその日まで）を決める。省略時は全体の最新タッチ日。
  // = 指定日以前で行が存在する直近の date。指定日がテーブルに無くても直近日へ落ちる。
  let latestQuery = supabase.from(EMA_SETUPS_TABLE).select('date')
  if (date) latestQuery = latestQuery.lte('date', date)
  const { data: latest, error: latestErr } = await latestQuery
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestErr) {
    if (isMissingTableError(latestErr)) {
      console.warn(`[${EMA_SETUPS_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${EMA_SETUPS_TABLE}] latest date error`, latestErr)
    return { date: null, rows: [], tableMissing: false, error: `${EMA_SETUPS_TABLE}: ${latestErr.message}` }
  }

  const targetDate = (latest?.date as string | undefined) ?? null
  if (!targetDate) return { date: null, rows: [], tableMissing: false, error: null }

  // select('*') で供給側のスキーマ増減に耐性を持たせる（他テーブルと同方針）。
  const { data, error } = await supabase.from(EMA_SETUPS_TABLE).select('*').eq('date', targetDate)
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`[${EMA_SETUPS_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${EMA_SETUPS_TABLE}] fetch error`, error)
    return { date: targetDate, rows: [], tableMissing: false, error: `${EMA_SETUPS_TABLE}: ${error.message}` }
  }

  const raw = (data ?? []) as unknown as EmaSetupRow[]
  return { date: targetDate, rows: groupByCode(raw), tableMissing: false, error: null }
}

// VAH 上抜け（vah_breakouts）を単一 date で読む。PK は (date, code) で 1銘柄1行。
// ema_setups と同じく「指定日以前で行がある直近日」の全行を出す。シグナルの種類は signal（base / prev / switch）、
// ベースの何回目のブレイクかは cross_n が持つので、連続ヒットの除外は掛けない（配信側もフィルタ条件にしていない）。
async function fetchVahBreakouts(date: string | null): Promise<{
  date: string | null
  rows: VahBreakoutRow[]
  tableMissing: boolean
  error: string | null
}> {
  let latestQuery = supabase.from(VAH_BREAKOUTS_TABLE).select('date')
  if (date) latestQuery = latestQuery.lte('date', date)
  const { data: latest, error: latestErr } = await latestQuery
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestErr) {
    if (isMissingTableError(latestErr)) {
      console.warn(`[${VAH_BREAKOUTS_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${VAH_BREAKOUTS_TABLE}] latest date error`, latestErr)
    return { date: null, rows: [], tableMissing: false, error: `${VAH_BREAKOUTS_TABLE}: ${latestErr.message}` }
  }

  const targetDate = (latest?.date as string | undefined) ?? null
  if (!targetDate) return { date: null, rows: [], tableMissing: false, error: null }

  const { data, error } = await supabase.from(VAH_BREAKOUTS_TABLE).select('*').eq('date', targetDate)
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`[${VAH_BREAKOUTS_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${VAH_BREAKOUTS_TABLE}] fetch error`, error)
    return { date: targetDate, rows: [], tableMissing: false, error: `${VAH_BREAKOUTS_TABLE}: ${error.message}` }
  }

  return { date: targetDate, rows: (data ?? []) as unknown as VahBreakoutRow[], tableMissing: false, error: null }
}

// 週足 4 本線（weekly_ma_reclaim）を単一 date で読む。PK は (date, code) で 1銘柄1行。
// fetchVahBreakouts と同じく「指定日以前で行がある直近の date」の全行を出す。
// 週次テーブル（date = 週の最後の営業日）なので、月〜木を選ぶと前の週が出る。これで正しい。
async function fetchWeeklyMaReclaim(date: string | null): Promise<{
  date: string | null
  rows: WeeklyMaReclaimRow[]
  tableMissing: boolean
  error: string | null
}> {
  let latestQuery = supabase.from(WEEKLY_MA_RECLAIM_TABLE).select('date')
  if (date) latestQuery = latestQuery.lte('date', date)
  const { data: latest, error: latestErr } = await latestQuery
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (latestErr) {
    if (isMissingTableError(latestErr)) {
      console.warn(`[${WEEKLY_MA_RECLAIM_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${WEEKLY_MA_RECLAIM_TABLE}] latest date error`, latestErr)
    return { date: null, rows: [], tableMissing: false, error: `${WEEKLY_MA_RECLAIM_TABLE}: ${latestErr.message}` }
  }

  const targetDate = (latest?.date as string | undefined) ?? null
  if (!targetDate) return { date: null, rows: [], tableMissing: false, error: null }

  const { data, error } = await supabase.from(WEEKLY_MA_RECLAIM_TABLE).select('*').eq('date', targetDate)
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`[${WEEKLY_MA_RECLAIM_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], tableMissing: true, error: null }
    }
    console.error(`[${WEEKLY_MA_RECLAIM_TABLE}] fetch error`, error)
    return { date: targetDate, rows: [], tableMissing: false, error: `${WEEKLY_MA_RECLAIM_TABLE}: ${error.message}` }
  }

  return { date: targetDate, rows: (data ?? []) as unknown as WeeklyMaReclaimRow[], tableMissing: false, error: null }
}

// Structure Pivot（HL のままでピボット未到達）を単一 date で読む。
// 2026-12-01〜 配信側は毎晩「評価日の行」を signal='HL'（1 銘柄 1 行）で入れ直す。
// 前日以前の行は履歴として残るので、上限日以前で signal='HL' の行がある直近日の行をそのまま出す。
// 2026-11-30 以前の旧形式（signal '1st' / '2nd'、10営業日窓・後追い更新）の行もテーブルに残るが読まない。
async function fetchStructurePivotEvents(
  date: string | null,
): Promise<{ date: string | null; rows: StructurePivotCardRow[]; error: string | null }> {
  // 上限日（過去スナップショット閲覧時はその日まで）以前で、HL 行がある直近日を決める。
  let latestQuery = supabase
    .from(STRUCTURE_PIVOT_TABLE)
    .select('date')
    .eq('signal', STRUCTURE_PIVOT_SIGNAL)
  if (date) latestQuery = latestQuery.lte('date', date)
  const { data: latest, error: latestErr } = await latestQuery
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (latestErr) {
    if (isMissingTableError(latestErr)) {
      console.warn(`[${STRUCTURE_PIVOT_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], error: null }
    }
    console.error(`[${STRUCTURE_PIVOT_TABLE}] latest date error`, latestErr)
    return { date: null, rows: [], error: `${STRUCTURE_PIVOT_TABLE}: ${latestErr.message}` }
  }
  const anchor = (latest?.date as string | undefined) ?? null
  if (!anchor) return { date: null, rows: [], error: null }

  const { data, error } = await supabase
    .from(STRUCTURE_PIVOT_TABLE)
    .select('*')
    .eq('date', anchor)
    .eq('signal', STRUCTURE_PIVOT_SIGNAL)
  if (error) {
    if (isMissingTableError(error)) {
      console.warn(`[${STRUCTURE_PIVOT_TABLE}] table not deployed yet — skipping`)
      return { date: null, rows: [], error: null }
    }
    console.error(`[${STRUCTURE_PIVOT_TABLE}] fetch error`, error)
    return { date: anchor, rows: [], error: `${STRUCTURE_PIVOT_TABLE}: ${error.message}` }
  }

  return { date: anchor, rows: (data ?? []) as unknown as StructurePivotCardRow[], error: null }
}

export async function fetchToday(opts: { date?: string }): Promise<TodayResponse> {
  const requested = opts.date ?? null

  const [emaRes, structRes, vahRes, weeklyRes] = await Promise.all([
    fetchEmaSetups(requested),
    fetchStructurePivotEvents(requested),
    fetchVahBreakouts(requested),
    fetchWeeklyMaReclaim(requested),
  ])

  const errors = [emaRes.error, structRes.error, vahRes.error, weeklyRes.error].filter(
    (e): e is string => !!e,
  )

  return {
    emaDate: emaRes.date,
    ema: emaRes.rows,
    emaTableMissing: emaRes.tableMissing,
    structDate: structRes.date,
    struct: structRes.rows,
    vahDate: vahRes.date,
    vah: vahRes.rows,
    vahTableMissing: vahRes.tableMissing,
    weeklyDate: weeklyRes.date,
    weekly: weeklyRes.rows,
    weeklyTableMissing: weeklyRes.tableMissing,
    error: errors.length > 0 ? errors.join(' / ') : null,
  }
}
