'use client'

// 小さな切り替え (期間 / 並び / 母集団)。RS Themes / RS Leaders で使う。

/** 小さな切り替え (段 / 期間 / 並び)。選択中は枠と文字色だけで示す。 */
export default function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { key: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border-[0.5px] border-[var(--border-strong)] overflow-hidden">
      {options.map(o => {
        const on = o.key === value
        return (
          <button
            key={o.key}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={`text-caption px-2 py-0.5 transition-colors ${
              on
                ? 'bg-[var(--bg-card-hover)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
