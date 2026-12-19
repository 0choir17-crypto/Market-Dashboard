'use client'

// RS Themes — 上: Theme Returns (テーマごとの値幅を ATR で割った R。今どのテーマが動いているか)。
// 下: Theme Strength (テーマの銘柄の RS の中央値と上位 25% の線。強さがテーマ全体に広がっているか、一部だけか)。
// どちらも行をクリックすると銘柄一覧が開く。日付は各セクションが theme_returns から持つ。
// (以前の Theme Lines・Today's Members (rs_themes の件数) は Theme Strength に置き換えて削除)

import { useState } from 'react'
import ThemeReturns from '@/components/rsThemes/ThemeReturns'
import ThemeStrength from '@/components/rsThemes/ThemeStrength'
import PageHeader from '@/components/shared/PageHeader'

export default function RsThemesPage() {
  const [reloadKey, setReloadKey] = useState(0)

  return (
    <main className="min-h-screen p-6" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <PageHeader
        title="RS Themes"
        subtitle="今どのテーマが動いているか（R）と、その強さがテーマ全体に広がっているか（RS の中央値・上位 25%）"
        onRefresh={() => setReloadKey(k => k + 1)}
      />

      <div className="mb-6">
        <ThemeReturns reloadKey={reloadKey} />
      </div>

      <ThemeStrength reloadKey={reloadKey} />

      <p className="mt-4 text-caption text-[var(--text-muted)]">
        テーマは有報の「事業の内容」から付けたもので、量子・防衛などの市場の物語テーマは拾えていないことがある。
      </p>
    </main>
  )
}
