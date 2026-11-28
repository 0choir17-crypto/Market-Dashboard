// 振り返りタグ（trades.review_tags に id の配列で保存）。
// 「なぜ買ったか（エントリー）」と「なぜ売ったか（イグジット）」の 2 種類。複数選択可。

export type ReviewTagCategory = 'entry' | 'exit'

export interface ReviewTag {
  id: string
  category: ReviewTagCategory
  label: string
  description: string
}

// 2026-11-28: エントリーは Setup（lib/setups.ts、trades.screen_name）に置き換え。
// 旧エントリータグは選択肢から外し、保存済みの表示用に LEGACY_TAGS へ移した。
export const REVIEW_TAGS: ReviewTag[] = [
  // イグジット（売った理由）
  { id: 'out_profit',      category: 'exit',  label: 'Profit Target', description: '目標・ルールどおりの利益確定' },
  { id: 'out_ema_break',   category: 'exit',  label: 'EMA Break',     description: 'EMA を割り込んで売った' },
  { id: 'out_support_break', category: 'exit', label: 'Support Break', description: 'サポートラインを割り込んで売った' },
  { id: 'out_surprise',    category: 'exit',  label: 'Surprise',      description: '想定外の材料・ニュースで売った' },
]

export const CATEGORY_LABELS: Record<ReviewTagCategory, string> = {
  entry: 'Entry',
  exit: 'Exit',
}

// 旧タグ（2026-11 以前）。選択肢には出さないが、保存済みの表示用に残す。
const LEGACY_TAGS: Omit<ReviewTag, 'category'>[] = [
  // 旧エントリータグ（2026-11-28 に Setup へ置き換え）
  { id: 'in_earnings',     label: '好決算',           description: '旧タグ: 良い決算を受けて買った' },
  { id: 'in_ema_pb',       label: 'EMA押し目',        description: '旧タグ: 9/21EMA などへの押しで買った' },
  { id: 'in_support_pb',   label: 'サポート押し目',   description: '旧タグ: 水平のサポートラインへの押しで買った' },
  { id: 'in_resist_break', label: 'レジスタンス抜け', description: '旧タグ: レジスタンスラインを上抜けて買った' },
  { id: 'in_surprise',     label: 'サプライズ',       description: '旧タグ: 想定外の材料・ニュースで買った' },
  { id: 'entry_good',         label: '良いエントリー', description: '旧タグ' },
  { id: 'entry_too_early',    label: '早すぎた',       description: '旧タグ' },
  { id: 'entry_too_late',     label: '遅すぎた',       description: '旧タグ' },
  { id: 'entry_regime_wrong', label: 'レジーム誤認',   description: '旧タグ' },
  { id: 'exit_good',          label: '適切な利確/損切', description: '旧タグ' },
  { id: 'exit_too_early',     label: '利確早すぎ',     description: '旧タグ' },
  { id: 'exit_too_late',      label: '損切遅延',       description: '旧タグ' },
  { id: 'exit_mechanical',    label: '機械的執行',     description: '旧タグ' },
  { id: 'ext_market_shock',   label: '地合い急変',     description: '旧タグ' },
  { id: 'ext_earnings_hit',   label: '決算被弾',       description: '旧タグ' },
  { id: 'ext_sector_drop',    label: 'セクター急落',   description: '旧タグ' },
  { id: 'ext_news_event',     label: '個別材料',       description: '旧タグ' },
]

export function getTagById(id: string): Pick<ReviewTag, 'id' | 'label' | 'description'> & { category?: ReviewTagCategory } | undefined {
  return REVIEW_TAGS.find(t => t.id === id) ?? LEGACY_TAGS.find(t => t.id === id)
}

export function tagsOf(category: ReviewTagCategory): ReviewTag[] {
  return REVIEW_TAGS.filter(t => t.category === category)
}
