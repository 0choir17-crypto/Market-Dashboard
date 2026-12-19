'use client'

// RS Themes — 上: Theme Returns (テーマごとの値幅を ATR で割った R。今どのテーマが動いているか)。
// 下: 強い銘柄 (RS 上位 約 2%) がどのテーマに集まっているかを毎日数え、主役のテーマがいつ切り替わったかを見る。
// RS は加重せず 21 日と 63 日を別々に出す。ヘッダーの日付は rs_themes の max(date) (今日の日付は使わない)。
// Theme Returns は自分の日付を持つ (theme_returns の日付から選ぶ)。

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchRsThemesSnapshot, type RsThemesSnapshot } from '@/lib/rsThemesFetch'
import ThemeLines from '@/components/rsThemes/ThemeLines'
import ThemeMembers from '@/components/rsThemes/ThemeMembers'
import ThemeReturns from '@/components/rsThemes/ThemeReturns'
import ThemeStrength from '@/components/rsThemes/ThemeStrength'
import ErrorBanner from '@/components/shared/ErrorBanner'
import PageHeader from '@/components/shared/PageHeader'

export default function RsThemesPage() {
  const [snap, setSnap] = useState<RsThemesSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const requestIdRef = useRef(0)

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current
    setLoading(true)
    const s = await fetchRsThemesSnapshot()
    if (reqId !== requestIdRef.current) return
    setSnap(s)
    setLoading(false)
  }, [])

  useEffect(() => {
    load() // eslint-disable-line react-hooks/set-state-in-effect
  }, [load])

  const refresh = useCallback(() => {
    setReloadKey(k => k + 1)
    load()
  }, [load])

  const hasData = !!snap && snap.grids[21].dates.length + snap.grids[63].dates.length > 0

  return (
    <main className="min-h-screen p-6" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <PageHeader
        title="RS Themes"
        subtitle="今どのテーマが動いているか（R）と、強い銘柄（RS 上位 約 2%）がどのテーマに集まっているか"
        onRefresh={refresh}
        refreshing={loading}
      >
        {/* 毎晩の更新にまだ入っていないので、他のページより古いことがある。日付が見えれば十分 (警告・色分けはしない) */}
        {snap?.date && (
          <span className="text-small text-[var(--text-secondary)] num" title="rs_themes の最新日（Theme Returns は自分の日付を持つ）">
            RS as of <span className="font-mono text-[var(--text-primary)]">{snap.date}</span>
          </span>
        )}
      </PageHeader>

      <div className="mb-6">
        <ThemeReturns reloadKey={reloadKey} />
      </div>

      {/* 試作: 件数ではなく RS の分布 (中央値・上位 25%) で見るテーマの強さ。Theme Lines と見比べる用 */}
      <div className="mb-6">
        <ThemeStrength reloadKey={reloadKey} />
      </div>

      {snap?.error && <ErrorBanner detail={snap.error} onRetry={load} />}

      <div className="mb-4 text-caption text-[var(--text-secondary)] space-y-0.5">
        <p>
          21d は早い（テーマが抜けるのを 2〜3 週早く拾う）がノイズがあり、下げ相場では「下げなかっただけ」のディフェンシブ株も入る。
          63d は遅いが確か。主役のテーマの確認用。
        </p>
        <p>
          読み方: 21d で増えたのに 63d にはまだ無い ＝ テーマの出始め、63d にはあるが 21d から消えた ＝ 勢いの落ち始め。
        </p>
        <p className="text-[var(--text-muted)]">
          テーマは有報の「事業の内容」から付けたもので、量子・防衛などの市場の物語テーマは拾えていないことがある。
        </p>
      </div>

      {loading && !snap ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-8 text-center text-[var(--text-muted)]">
          <p className="text-title font-medium">Loading…</p>
        </div>
      ) : !hasData ? (
        <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-8 text-center text-[var(--text-muted)]">
          <p className="text-title font-medium mb-2">No data</p>
          <p className="text-small">
            Supabase の <code className="font-mono">rs_themes</code> /{' '}
            <code className="font-mono">rs_themes_members</code> テーブルにデータがあるか確認してください。
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <ThemeLines grids={snap!.grids} />
          <ThemeMembers members={snap!.members} grids={snap!.grids} />
        </div>
      )}
    </main>
  )
}
