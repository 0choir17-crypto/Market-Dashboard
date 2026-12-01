// Supabase から取った値の形をそろえる小さな関数。
// テーブルの型が変わっても (numeric が文字列で来る、text[] が "{a,b}" の文字列で来る、
// date が時刻つきで来るなど) 画面が落ちないよう、使う前にここで直す。

export function num(v: unknown): number | null {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

export function day(v: unknown): string {
  return String(v ?? '').slice(0, 10)
}

export function str(v: unknown): string | null {
  return v == null || v === '' ? null : String(v)
}

export function bool(v: unknown): boolean {
  return v === true || v === 'true' || v === 't' || v === 1
}

export function textArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter(x => x != null && x !== '').map(String)
  if (typeof v === 'string') {
    const t = v.trim().replace(/^\{|\}$/g, '')
    return t ? t.split(',').map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean) : []
  }
  return []
}
