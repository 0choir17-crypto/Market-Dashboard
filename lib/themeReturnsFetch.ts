import { supabase } from '@/lib/supabase'
import { fetchAllPaged } from '@/lib/pagedFetch'
import { bool, day, num, str, textArray } from '@/lib/rowNormalize'
import type { ByPeriod, ThemeReturnMember, ThemeReturnRow, TrLevel } from '@/types/themeReturns'

// theme_returns は全期間あるので、日付の一覧は「グループの 1W 1 位の行」だけを取って 1 日 1 行にする
// (1 日 約 84 行を全部取ると 1 年で 2 万行を超える)。同順位で 2 行来ても重複は除く。
const MAX_DATE_ROWS = 5000

function byPeriod(r: Record<string, unknown>, prefix: string): ByPeriod {
  return {
    today: num(r[`${prefix}_today`]),
    '1w': num(r[`${prefix}_1w`]),
    '1m': num(r[`${prefix}_1m`]),
    '6m': num(r[`${prefix}_6m`]),
  }
}

function normRow(r: Record<string, unknown>): ThemeReturnRow | null {
  const level = r.level === 'group' || r.level === 'theme' ? (r.level as TrLevel) : null
  const name = str(r.name)
  if (!level || !name) return null
  return {
    date: day(r.date),
    level,
    name,
    parent_group: str(r.parent_group) ?? name,
    sort_order: num(r.sort_order) ?? 999,
    n_stocks: num(r.n_stocks) ?? 0,
    r: byPeriod(r, 'r'),
    rank: byPeriod(r, 'rank'),
    up: byPeriod(r, 'up'),
    pct: byPeriod(r, 'pct'),
  }
}

function normMember(m: Record<string, unknown>): ThemeReturnMember | null {
  const code = str(m.code)
  if (!code) return null
  return {
    date: day(m.date),
    code,
    co_name: str(m.co_name),
    r: byPeriod(m, 'r'),
    pct: byPeriod(m, 'pct'),
    pct_3m: num(m.pct_3m),
    rs: { '1m': num(m.rs_1m), '3m': num(m.rs_3m), '6m': num(m.rs_6m) },
    rs_rating: num(m.rs_rating),
    sector_code: str(m.sector_code),
    sector_s33: str(m.sector_s33),
    close: num(m.close),
    atr_14: num(m.atr_14),
    turnover_oku: num(m.turnover_oku),
    adr_pct: num(m.adr_pct),
    volume_ma20: num(m.volume_ma20),
    in_universe: bool(m.in_universe),
    theme_groups: textArray(m.theme_groups),
    theme1: str(m.theme1),
    theme2: str(m.theme2),
    theme3: str(m.theme3),
  }
}

/** theme_returns にある日付 (新しい順)。 */
export async function fetchThemeReturnDates(): Promise<{ dates: string[]; error: string | null }> {
  const { rows, error } = await fetchAllPaged<Record<string, unknown>>(
    (from, to) =>
      supabase
        .from('theme_returns')
        .select('date, name')
        .eq('level', 'group')
        .eq('rank_1w', 1)
        .order('date', { ascending: false })
        .order('name', { ascending: true })
        .range(from, to),
    MAX_DATE_ROWS,
  )
  if (error) console.error('[theme_returns.date]', error)
  const dates: string[] = []
  for (const r of rows) {
    const d = day(r.date)
    if (d && dates[dates.length - 1] !== d) dates.push(d)
  }
  return { dates, error }
}

export type ThemeReturnsDay = {
  date: string
  rows: ThemeReturnRow[]
  members: ThemeReturnMember[]
  error: string | null
}

function fetchMembersRaw(date: string) {
  return fetchAllPaged<Record<string, unknown>>(
    (from, to) =>
      supabase
        .from('theme_returns_members')
        .select('*')
        .eq('date', date)
        .order('code', { ascending: true })
        .range(from, to),
    10_000,
  )
}

/** 1 日ぶんの銘柄だけ (約 900 行)。Theme Strength / Sector Strength で使う。 */
export async function fetchThemeReturnMembers(
  date: string,
): Promise<{ members: ThemeReturnMember[]; error: string | null }> {
  const { rows, error } = await fetchMembersRaw(date)
  if (error) console.error('[theme_returns_members]', error)
  return { members: rows.map(normMember).filter((m): m is ThemeReturnMember => m !== null), error }
}

/** 1 日ぶんのランキング (約 84 行) と銘柄 (約 880 行)。 */
export async function fetchThemeReturnsDay(date: string): Promise<ThemeReturnsDay> {
  const [ranking, members] = await Promise.all([
    fetchAllPaged<Record<string, unknown>>(
      (from, to) =>
        supabase
          .from('theme_returns')
          .select('*')
          .eq('date', date)
          .order('level', { ascending: true })
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true })
          .range(from, to),
      5000,
    ),
    fetchMembersRaw(date),
  ])
  if (ranking.error) console.error('[theme_returns]', ranking.error)
  if (members.error) console.error('[theme_returns_members]', members.error)
  return {
    date,
    rows: ranking.rows.map(normRow).filter((r): r is ThemeReturnRow => r !== null),
    members: members.rows.map(normMember).filter((m): m is ThemeReturnMember => m !== null),
    error: ranking.error ?? members.error,
  }
}
