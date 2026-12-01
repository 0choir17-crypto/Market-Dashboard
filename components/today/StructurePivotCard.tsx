'use client'

import type { StructurePivotCardRow } from '@/types/structurePivotEvents'
import { statusMeta } from '@/types/structurePivotEvents'
import { toneVars } from '@/types/semantic'
import { formatPct } from '@/lib/format'
import { tradingViewUrl, shikihoUrl } from '@/lib/tickerLinks'
import CopyTickerButton from '@/components/shared/CopyTickerButton'

type Props = {
  row: StructurePivotCardRow
  multiHit?: boolean
  onAddPosition?: (row: StructurePivotCardRow) => void
}

function isNum(v: number | null | undefined): v is number {
  return v !== null && v !== undefined && Number.isFinite(v)
}

function fmt(v: number | null | undefined, decimals = 1): string {
  return isNum(v) ? v.toFixed(decimals) : '—'
}

function fmtSignedPct(v: number | null | undefined, decimals = 1): string {
  return formatPct(v, { digits: decimals, sign: true })
}

function fmtPrice(v: number | null | undefined): string {
  return isNum(v) ? v.toLocaleString('ja-JP', { maximumFractionDigits: 1 }) : '—'
}

// rs (0–100, 高いほど強い)。他スキャナーと同じ配色。
function rsColor(v: number | null): string {
  if (!isNum(v)) return 'var(--text-muted)'
  if (v >= 80) return 'var(--positive)'
  if (v >= 60) return 'var(--accent)'
  if (v >= 40) return 'var(--text-secondary)'
  return 'var(--negative)'
}

// 日付を MM/DD に整形（カード表面）。tooltip では YYYY-MM-DD をそのまま出す。
function fmtDate(d: string | null | undefined): string {
  if (!d) return '—'
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(d)
  return m ? `${m[1]}/${m[2]}` : d
}

// 構造の 1 段（ピボット / 1st / HL / LL）。価格と日付を横に並べる。
// date を渡さない段（1st）は日付欄を空ける。
function LevelRow({
  label,
  price,
  date,
  title,
  strong = false,
}: {
  label: string
  price: number | null | undefined
  date?: string | null
  title: string
  strong?: boolean
}) {
  return (
    <div className="flex items-baseline gap-2" title={title}>
      <span
        className="w-14 flex-shrink-0 text-caption font-medium"
        style={{ color: strong ? 'var(--sem-focus-fg)' : 'var(--text-secondary)' }}
      >
        {label}
      </span>
      <span
        className="flex-1 text-right font-mono text-caption font-medium tabular-nums"
        style={{ color: 'var(--text-primary)' }}
      >
        {fmtPrice(price)}
      </span>
      <span className="w-11 flex-shrink-0 text-right font-mono text-caption tabular-nums text-[var(--text-muted)]">
        {date === undefined ? '' : fmtDate(date)}
      </span>
    </div>
  )
}

function Metric({
  label,
  value,
  color,
  title,
}: {
  label: string
  value: string
  color?: string
  title?: string
}) {
  return (
    <div className="rounded bg-[var(--bg-card-hover)] border border-[var(--border-subtle)] px-2 py-1.5" title={title}>
      <p className="text-caption font-medium uppercase tracking-wide text-[var(--text-secondary)] leading-tight">{label}</p>
      <p
        className="mt-0.5 font-mono text-small font-medium leading-tight tabular-nums"
        style={{ color: color ?? 'var(--text-primary)' }}
      >
        {value}
      </p>
    </div>
  )
}

export default function StructurePivotCard({
  row,
  multiHit = false,
  onAddPosition,
}: Props) {
  // 枠/背景: 複数シグナル重複（黄）→ 既定。
  const borderColor = multiHit ? 'var(--sem-watch-bd)' : 'var(--border)'
  const backgroundColor = multiHit ? 'var(--sem-watch-bg)' : 'var(--bg-card)'

  const st = statusMeta(row.status)
  const stTone = toneVars(st.tone)

  return (
    <div
      className="bg-[var(--bg-card)] rounded-lg border shadow-sm hover:shadow-md transition-shadow flex flex-col"
      style={{ borderColor, backgroundColor }}
    >
      {/* 銘柄 */}
      <div className="px-3 py-2 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {/* 1行目は銘柄名にできるだけ幅を割く（コードのみ右に固定）。
              バッジ類は2行目へ逃がさないと名前が数文字で切れる。 */}
          <div className="flex items-baseline gap-2 min-w-0">
            <a
              href={shikihoUrl(row.code)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-small font-medium text-[var(--text-primary)] hover:underline truncate min-w-0 flex-1"
              title={`${row.co_name ?? '—'}（四季報を開く）`}
            >
              {row.co_name ?? '—'}
            </a>
            <a
              href={tradingViewUrl(row.code)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-small font-medium text-[var(--accent)] hover:underline flex-shrink-0"
              title={`${row.code}（TradingView を開く）`}
            >
              {row.code}
            </a>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
            <span
              className="text-caption truncate min-w-0 text-[var(--text-secondary)]"
              title={row.sector_s33 ?? ''}
            >
              {row.sector_s33 ?? '—'}
            </span>
            {/* 終値が 1st より上か下か */}
            <span
              className="inline-flex items-center px-1.5 py-0.5 rounded text-caption font-medium leading-none flex-shrink-0"
              style={{ backgroundColor: stTone.bg, color: stTone.fg, border: `0.5px solid ${stTone.bd}` }}
              title={st.title || undefined}
            >
              {st.label}
            </span>
          </div>
        </div>
        <div className="flex-shrink-0 text-right">
          <p className="text-caption font-medium tracking-wide text-[var(--text-muted)] leading-tight">終値</p>
          <p className="font-mono text-small font-medium text-[var(--text-primary)] tabular-nums leading-tight">
            {fmtPrice(row.close)}
          </p>
        </div>
      </div>

      {/* ピボットまで: % と ATR */}
      <div className="px-3">
        <div
          className="rounded border px-2 py-1.5 flex items-baseline gap-2"
          style={{ backgroundColor: 'var(--sem-focus-bg)', borderColor: 'var(--sem-focus-bd)' }}
          title="終値からピボット（LL と HL の間の最高値）までの距離。ATR は ATR14 換算"
        >
          <span className="text-caption font-medium" style={{ color: 'var(--sem-focus-fg)' }}>
            ピボットまで
          </span>
          <span className="ml-auto font-mono text-small font-medium tabular-nums text-[var(--text-primary)]">
            {fmtSignedPct(row.to_pivot_pct)}
          </span>
          <span className="font-mono text-small font-medium tabular-nums text-[var(--text-primary)]">
            {isNum(row.to_pivot_atr) ? `${row.to_pivot_atr.toFixed(2)} ATR` : '— ATR'}
          </span>
        </div>
      </div>

      {/* 構造: 上からピボット / 1st / HL / LL（価格と日付） */}
      <div className="px-3 pt-2">
        <div className="rounded bg-[var(--bg-card-hover)] border border-[var(--border-subtle)] px-2 py-1.5 flex flex-col gap-0.5">
          <LevelRow
            label="ピボット"
            price={row.pivot_2nd}
            date={row.pivot_date ?? null}
            title={`ピボット = LL と HL の間の最高値${row.pivot_date ? `（${row.pivot_date}）` : ''}`}
            strong
          />
          <LevelRow
            label="1st"
            price={row.first_pivot}
            title="1st = HL + (ピボット − HL) × 0.618（参考）"
          />
          <LevelRow
            label="HL"
            price={row.hl_price}
            date={row.hl_date}
            title={`HL = LL より高い押し安値${row.hl_date ? `（${row.hl_date}）` : ''}。安値がここを割ると構造が消える`}
          />
          <LevelRow
            label="LL"
            price={row.prev_pivot_price}
            date={row.ll_date ?? null}
            title={`LL = HL の前の押し安値${row.ll_date ? `（${row.ll_date}）` : ''}`}
          />
          <div className="mt-1 pt-1 border-t border-[var(--border-subtle)] flex items-baseline justify-between gap-2 text-caption text-[var(--text-secondary)]">
            <span title="勝者構造の length（2〜10。ピボットが一番低いもの）">
              length <span className="font-mono font-medium text-[var(--text-primary)]">{row.structure_len ?? '—'}</span>
            </span>
            <span title={`HL が確定した日（HL の足から length 本後。TradingView で HL のラベルが出る日）${row.confirm_date ? `: ${row.confirm_date}` : ''}`}>
              確定日 <span className="font-mono font-medium text-[var(--text-primary)]">{fmtDate(row.confirm_date)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* 共通指標: RS / 52週高値から / ADR% / 出来高比 */}
      <div className="px-3 pt-2 grid grid-cols-2 gap-2">
        <Metric
          label="RS"
          value={fmt(row.rs_topix_avg, 0)}
          color={rsColor(row.rs_topix_avg)}
          title={`対TOPIX 相対強さ（0–100）。63日: ${fmt(row.rs_topix_63d, 0)}`}
        />
        <Metric
          label="52週高値から"
          value={fmtSignedPct(row.dist_from_high_pct)}
          title="52週高値からの乖離(%)。0 に近いほど高値圏"
        />
        <Metric
          label="ADR%"
          value={fmt(row.adr_pct)}
          title="ADR%（20日）。日中の値幅"
        />
        <Metric
          label="出来高比"
          value={isNum(row.vol_ratio) ? `${fmt(row.vol_ratio, 1)}x` : '—'}
          title="評価日の出来高 / 平均"
        />
      </div>

      {/* アクション */}
      <div className="px-3 pt-2 pb-2 mt-2 border-t border-[var(--border-subtle)] flex items-center justify-end gap-1.5">
        {/* ウォッチリストの管理は TradingView 側。ここからできるのは
            TradingView に貼れる形でティッカーを渡すことまで。 */}
        <CopyTickerButton code={row.code} />
        {onAddPosition && (
          <button
            onClick={() => onAddPosition(row)}
            className="px-2 py-1 text-caption font-medium text-[var(--sem-strong-fg)] bg-[var(--sem-ok-bg)] hover:brightness-95 border border-[var(--sem-strong-bd)] rounded transition-colors"
            title="Position として保存"
          >
            ＋ Position
          </button>
        )}
      </div>
    </div>
  )
}
