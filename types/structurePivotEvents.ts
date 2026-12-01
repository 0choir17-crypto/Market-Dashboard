import type { SemanticTone } from '@/types/semantic'
// Structure Pivot（ロング）— Daily Watch のテーブル。
// Source table: public.structure_pivot_events  (PK: date + code + signal, RLS public read)
// Pipeline: scripts/daily/scan_structure_pivot.py（本番 run_daily Step1j）が毎営業日・引け後に
//   評価日の行だけ消して入れ直す（冪等）。前日以前の行は履歴として残る。DDL は生成元リポ側。
//
// 2026-12-01 に中身を入れ替え:
//   旧（〜2026-11-30）: Advanced Structure Pivot（length 2〜5）の 1st / 2nd に高値が届いた日。
//                       signal '1st' / '2nd'、status ACTIVE / REACHED_2ND / TP1 / TP2 / STOPPED。
//                       旧形式の行はテーブルに残っているが、ダッシュボードでは読まない。
//   新（2026-12-01〜）: TradingView「Structure Pivot (LL-HL / HH-LH)」（length 2〜10・Tightest）と同じ構造で、
//                       ロングの勝者構造が HL のままで、終値がまだピボットより下の銘柄。
//                       date = 評価日、signal = 'HL'（1 銘柄 1 行）、status = ABOVE_1ST / BELOW_1ST。
//
// 構造: LL（前の押し安値）→ ピボット（LL と HL の間の最高値）→ HL（LL より高い押し安値）。
//   1st = HL + (ピボット − HL) × 0.618（参考）。HL が確定するのは HL の足から length 本後（confirm_date）。
//
// 位置づけ: 素のシグナル単体に保有エッジは薄い。エッジはトレード管理側にある
//   → 買い指示ではなくウォッチリスト。ピボットに逆指値を置くかは手動チャート判断。
//
// ユニバース（ADR%20≥4.0 / 売買代金20日≥5億 / 150日線上向き / 終値>50MA / 個別株のみ / TOB 除外）は
//   配信前に適用済み。テーブルに乗っている時点で通過済み。

// 'HL' が現行。'1st' / '2nd' は 2026-11-30 以前の旧形式の行。
export type StructurePivotSignal = 'HL' | '1st' | '2nd'

// 終値が 1st 以上か。
export type StructurePivotStatus = 'ABOVE_1ST' | 'BELOW_1ST'

export type StructurePivotEventRow = {
  date: string // 評価日（PK）
  code: string
  signal: StructurePivotSignal | string // 'HL'（PK）
  status: StructurePivotStatus | string | null // 終値が 1st より上 / 下

  co_name: string | null
  sector_s33: string | null

  close: number | null // 評価日の終値
  adr_pct: number | null // ADR%（20日）
  turnover_oku: number | null // 売買代金 20日平均（億円/日）。流動性
  rs_topix_avg: number | null // 対TOPIX RS 平均 0–100。強さ主指標
  rs_topix_63d: number | null // 対TOPIX RS 63日 0–100
  dist_from_high_pct: number | null // 52週高値からの乖離%（0 に近いほど高値圏）
  vol_ratio: number | null // 出来高比（対 平均）

  structure_len: number | null // 勝者構造の length（2–10, Tightest）
  // 以下 ? 付きは 2026-12-01 に足した列。Supabase の ALTER 前は返ってこない。
  confirm_date?: string | null // HL が確定した日（HL の足から length 本後。TV で HL のラベルが出る日）
  hl_date: string | null // HL の日
  hl_price: number | null // HL の価格
  ll_date?: string | null // LL の日
  prev_pivot_price: number | null // LL の価格
  pivot_date?: string | null // ピボット（LL と HL の間の最高値）の日
  pivot_2nd: number | null // ピボットの価格
  first_pivot: number | null // 1st = HL + (ピボット − HL) × 0.618
  to_pivot_pct?: number | null // 終値からピボットまで（%）
  to_pivot_atr?: number | null // 終値からピボットまで（ATR14 換算）

  is_active: boolean | null // 新形式では常に true

  updated_at?: string | null
}

// カード 1 枚 = 1 行（1 銘柄 1 行なので集約しない）。
export type StructurePivotCardRow = StructurePivotEventRow

// status バッジの表示定義。
export type StatusMeta = {
  label: string
  tone: SemanticTone
  title: string
}

export const STATUS_META: Record<StructurePivotStatus, StatusMeta> = {
  ABOVE_1ST: {
    label: '1st より上',
    tone: 'ok' as const,
    title: '終値が 1st（HL + (ピボット − HL) × 0.618）以上。ピボットに近い側。',
  },
  BELOW_1ST: {
    label: '1st より下',
    tone: 'idle' as const,
    title: '終値が 1st（HL + (ピボット − HL) × 0.618）より下。HL に近い側。',
  },
}

export function statusMeta(status: StructurePivotStatus | string | null | undefined): StatusMeta {
  if (status && status in STATUS_META) return STATUS_META[status as StructurePivotStatus]
  return {
    label: status ?? '—',
    tone: 'archive' as const,
    title: '',
  }
}
