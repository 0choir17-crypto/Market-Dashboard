'use client'

// ルール検証: 「この状況なら見送る / 半分にする」を最大 3 つまで組み、過去の建玉に当てる。
//   上の表   … 全期間に当てた結果（閾値を全部見たうえで決めているので後知恵）
//   拡張ウィンドウ … 各建玉を買った日より前に決済が済んだ建玉だけで閾値を決め直し、その建玉に当てる。
//                    「学習」を外した条件は閾値を固定。閾値は「負けを 2 倍に数えた合計 R」が最大になる値
//   掛け合わせ表 … 2 列をそれぞれ 3 分割した 3×3 の成績
// 物差しは実際の R（r_atr）。集計は lib/entryStats.ts。

import { useMemo, useState } from 'react'
import { Trade } from '@/types/trades'
import { BIG_LOSS_R, NUM_FEATURES, Position, numOf, toPositions } from '@/lib/entryFeatures'
import {
  BIG_WIN_R, PosLite, Rule, RuleResult, WF_MIN_TRAIN, applyRules, crossTable, featureByKey, walkForward,
} from '@/lib/entryStats'

const LOSS = 'var(--negative)'
const MAX_RULES = 3

// 分析レポートのルール案（① は 2026-11-29 に 40 日 → 63 日高値に変わった列で置き換え）
const PRESET: Rule[] = [
  { key: 'days_since_63d_high', op: '<=', t: 0, action: 'skip', learn: false },
  { key: 'dist_ema9_adr', op: '>=', t: 1.0, action: 'skip', learn: true },
  { key: 'dist_ema9_adr', op: '>=', t: 0.5, action: 'half', learn: false },
]

function rr(v: number | null, d = 2): string {
  return v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}R`
}
function yen(v: number): string {
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}¥${Math.abs(Math.round(v)).toLocaleString('ja-JP')}`
}
function pctS(v: number | null): string {
  return v == null ? '—' : `${Math.round(v * 100)}%`
}
function nm(p: Position): string {
  return `${p.companyName ?? p.ticker} ${p.entryDate.slice(2)}`
}
function list(xs: PosLite[]): string {
  return xs.length ? xs.map(x => `${nm(x.p)} ${rr(x.r, 1)}`).join('、') : 'なし'
}
function ruleText(r: Rule, t?: number | null): string {
  const f = featureByKey(r.key)
  const v = t ?? r.t
  return `${f?.label ?? r.key} ${r.op === '>=' ? '≥' : '≤'} ${v}${f?.unit.trim() ?? ''} → ${r.action === 'skip' ? '見送り' : '半分'}`
}

const fieldCls = 'text-caption px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)]'

function RuleEditor({ rules, onChange, ps }: { rules: Rule[]; onChange: (r: Rule[]) => void; ps: Position[] }) {
  const set = (i: number, patch: Partial<Rule>) => onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="space-y-2">
      {rules.map((r, i) => {
        const f = featureByKey(r.key)
        const xs = f ? ps.map(p => numOf(p, f)).filter((v): v is number => v != null).sort((a, b) => a - b) : []
        const q = (k: number) => xs.length ? xs[Math.min(xs.length - 1, Math.floor(k * (xs.length - 1)))] : null
        return (
          <div key={i} className="flex flex-wrap items-center gap-1.5">
            <span className="text-caption text-[var(--text-muted)] w-4">{i + 1}</span>
            <select value={r.key} onChange={e => set(i, { key: e.target.value })} className={`${fieldCls} max-w-[13rem]`} aria-label={`条件 ${i + 1} の列`}>
              {NUM_FEATURES.map(f => (
                <option key={String(f.key)} value={String(f.key)}>{f.label}{f.lookahead ? '（先読み）' : ''}</option>
              ))}
            </select>
            <select value={r.op} onChange={e => set(i, { op: e.target.value as Rule['op'] })} className={fieldCls} aria-label="向き">
              <option value=">=">≥</option>
              <option value="<=">≤</option>
            </select>
            <input
              type="number" step="any" value={Number.isFinite(r.t) ? r.t : ''}
              onChange={e => set(i, { t: e.target.value === '' ? NaN : Number(e.target.value) })}
              className={`${fieldCls} w-20 num`} aria-label="閾値"
            />
            <span className="text-caption text-[var(--text-muted)]">{f?.unit.trim()}</span>
            <select value={r.action} onChange={e => set(i, { action: e.target.value as Rule['action'] })} className={fieldCls} aria-label="当たったとき">
              <option value="skip">見送り</option>
              <option value="half">半分サイズ</option>
            </select>
            <label className="inline-flex items-center gap-1 text-caption text-[var(--text-secondary)]" title="拡張ウィンドウの検証で、閾値をその時点のデータで決め直す">
              <input type="checkbox" checked={r.learn} onChange={e => set(i, { learn: e.target.checked })} />
              検証で閾値を学習
            </label>
            <button onClick={() => onChange(rules.filter((_, j) => j !== i))} className="text-caption text-[var(--text-muted)] hover:text-[var(--negative)] px-1" aria-label={`条件 ${i + 1} を消す`}>✕</button>
            {xs.length > 0 && (
              <span className="basis-full pl-5 text-[10px] text-[var(--text-muted)] num">
                値の分布: 最小 {xs[0]} ・ 1/3 {q(1 / 3)} ・ 中央 {q(0.5)} ・ 2/3 {q(2 / 3)} ・ 最大 {xs[xs.length - 1]}（n={xs.length}）
                {f?.lookahead && <span className="ml-1 text-[var(--sem-watch-fg)]">先読みの列: 買う時点では値が決まっていません</span>}
              </span>
            )}
          </div>
        )
      })}
      <div className="flex flex-wrap gap-2 pt-1">
        {rules.length < MAX_RULES && (
          <button
            onClick={() => onChange([...rules, { key: 'dist_ema9_adr', op: '>=', t: 1, action: 'skip', learn: true }])}
            className="text-caption px-2 py-1 rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            ＋ 条件を追加
          </button>
        )}
        <button onClick={() => onChange(PRESET)} className="text-caption px-2 py-1 rounded-md border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          レポートの案 ①②③ を入れる
        </button>
        {rules.length > 0 && (
          <button onClick={() => onChange([])} className="text-caption px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] underline">
            全部消す
          </button>
        )}
      </div>
    </div>
  )
}

function ResultTable({ rows }: { rows: { label: string; r: RuleResult }[] }) {
  const th = 'font-normal px-2 py-1 text-right whitespace-nowrap'
  const td = 'px-2 py-1 text-right whitespace-nowrap'
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-caption num">
        <thead className="text-[var(--text-muted)]">
          <tr>
            <th className="font-normal px-2 py-1 text-left"></th>
            <th className={th}>見送り / 半分</th>
            <th className={th}>合計 R</th>
            <th className={th}>PF</th>
            <th className={th} title="取った建玉（半分も含む）の勝率">勝率</th>
            <th className={th} title="取った建玉の中央 R（サイズを掛ける前）">中央</th>
            <th className={th}>大負け</th>
            <th className={th}>最悪</th>
            <th className={th} title="決済日順">最大 DD</th>
            <th className={th}>前半</th>
            <th className={th}>後半</th>
            <th className={th} title="実際のサイズのまま、見送りは 0、半分は 1/2">円</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, r }) => (
            <tr key={label} className="border-t border-[var(--border)]">
              <td className="px-2 py-1 text-[var(--text-primary)] whitespace-nowrap">{label}</td>
              <td className={td}>{r.nSkip} / {r.nHalf}</td>
              <td className={`${td} font-medium`} style={{ color: r.sumR >= 0 ? 'var(--positive)' : LOSS }}>{rr(r.sumR, 1)}</td>
              <td className={td}>{r.pf == null ? '—' : r.pf.toFixed(2)}</td>
              <td className={td}>{pctS(r.winRateKept)}</td>
              <td className={td}>{rr(r.medianKept)}</td>
              <td className={td} style={{ color: r.bigLeft > 0 ? LOSS : undefined }}>{r.bigLeft}</td>
              <td className={td}>{rr(r.worst, 1)}</td>
              <td className={td}>{rr(r.maxDD, 1)}</td>
              <td className={td}>{rr(r.h1, 1)}</td>
              <td className={td}>{rr(r.h2, 1)}</td>
              <td className={td} style={{ color: r.yen >= 0 ? 'var(--positive)' : LOSS }}>{yen(r.yen)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Effects({ r }: { r: RuleResult }) {
  return (
    <ul className="text-caption text-[var(--text-secondary)] space-y-0.5">
      <li><span className="text-[var(--text-muted)]">避けた大負け（{BIG_LOSS_R}R 以下）:</span> {list(r.bigAvoided)}</li>
      {r.bigHalved.length > 0 && <li><span className="text-[var(--text-muted)]">半分にした大負け:</span> {list(r.bigHalved)}</li>}
      <li><span className="text-[var(--text-muted)]">捨てた大勝ち（+{BIG_WIN_R}R 以上）:</span> <span style={{ color: r.winsLost.length ? LOSS : undefined }}>{list(r.winsLost)}</span></li>
      {r.winsHalved.length > 0 && <li><span className="text-[var(--text-muted)]">半分にした大勝ち:</span> {list(r.winsHalved)}</li>}
    </ul>
  )
}

function CrossSection({ ps }: { ps: Position[] }) {
  const [a, setA] = useState('dist_ema9_adr')
  const [b, setB] = useState('days_since_63d_high')
  const fa = featureByKey(a), fb = featureByKey(b)
  const ct = useMemo(() => (fa && fb && a !== b ? crossTable(ps, fa, fb, 'r_atr') : null), [ps, fa, fb, a, b])
  return (
    <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <h3 className="text-small font-medium text-[var(--text-primary)] mr-auto">2 列の掛け合わせ</h3>
        <select value={a} onChange={e => setA(e.target.value)} className={fieldCls} aria-label="縦の列">
          {NUM_FEATURES.map(f => <option key={String(f.key)} value={String(f.key)}>縦: {f.label}</option>)}
        </select>
        <select value={b} onChange={e => setB(e.target.value)} className={fieldCls} aria-label="横の列">
          {NUM_FEATURES.map(f => <option key={String(f.key)} value={String(f.key)}>横: {f.label}</option>)}
        </select>
      </div>
      {!ct ? (
        <p className="text-caption text-[var(--text-muted)]">{a === b ? '違う列を選んでください。' : '両方の値がある建玉が少なすぎて分けられません。'}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-caption num border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="font-normal text-left text-[var(--text-muted)] px-1">{fa?.label} ＼ {fb?.label}</th>
                  {ct.cols.map(c => <th key={c} className="font-normal text-[var(--text-muted)] px-1">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {ct.cells.map((row, i) => (
                  <tr key={ct.rows[i]}>
                    <th className="font-normal text-left text-[var(--text-muted)] px-1 whitespace-nowrap">{ct.rows[i]}</th>
                    {row.map((c, j) => {
                      const few = c.n < 5
                      const bg = c.n === 0 || c.median == null ? 'transparent' : c.median > 0 ? 'var(--sem-focus-bg)' : 'var(--sem-weak-bg)'
                      return (
                        <td key={j} className="rounded-md px-2 py-1.5 text-center align-top" style={{ background: bg, opacity: few ? 0.55 : 1 }}
                            title={few ? '5 件未満（参考程度）' : undefined}>
                          {c.n === 0 ? <span className="text-[var(--text-muted)]">0 件</span> : (
                            <>
                              <div className="text-[var(--text-primary)] font-medium">{rr(c.median)}</div>
                              <div className="text-[var(--text-secondary)]">n={c.n} ・ 合計 {rr(c.sum, 1)}</div>
                              <div style={{ color: c.nBig ? LOSS : 'var(--text-muted)' }}>大負け {c.nBig}</div>
                            </>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-caption text-[var(--text-muted)] mt-1">
            各マス: 中央 R（大きい数字）・件数・合計 R・大負けの件数。それぞれの列を、同じ値が同じ区分に入るよう 3 分割。
            薄いマスは 5 件未満で参考程度。物差しは実際の R（{n(ct.n)} 建玉）。
          </p>
        </>
      )}
    </div>
  )
}

function n(v: number): string {
  return v.toLocaleString('ja-JP')
}

export default function RuleLab({ trades }: { trades: Trade[] }) {
  const ps = useMemo(() => toPositions(trades).filter(p => p.m.r_atr != null), [trades])
  const [rules, setRules] = useState<Rule[]>(PRESET)
  // 閾値が空でも「学習」なら検証には使える。全期間の表は閾値のある条件だけ
  const valid = useMemo(() => rules.filter(r => Number.isFinite(r.t) || r.learn), [rules])
  const res = useMemo(() => applyRules(ps, valid.filter(r => Number.isFinite(r.t))), [ps, valid])
  const wf = useMemo(() => (valid.length ? walkForward(ps, valid) : null), [ps, valid])

  return (
    <div className="space-y-4">
      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-3">
        <div>
          <h3 className="text-small font-medium text-[var(--text-primary)]">見送りルールのシミュレーター</h3>
          <p className="text-caption text-[var(--text-muted)]">
            条件に当たった建玉を「見送り」（0）か「半分サイズ」（R を 1/2）にして、過去の {ps.length} 建玉に当てます。
            見送りが 1 つでも当たれば見送り。値が空の建玉には当てません。物差しは実際の R。
          </p>
        </div>
        <RuleEditor rules={rules} onChange={setRules} ps={ps} />
      </div>

      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-2">
        <h3 className="text-small font-medium text-[var(--text-primary)]">全期間に当てた結果</h3>
        <ResultTable rows={[{ label: '全部取る', r: res.all }, { label: 'ルール', r: res.rule }]} />
        <Effects r={res.rule} />
        <p className="text-caption text-[var(--sem-watch-fg)]">
          閾値を全期間のデータを見て決めているなら後知恵です。下の拡張ウィンドウの結果で確かめてください。
        </p>
      </div>

      <div className="bg-[var(--bg-card)] rounded-xl border border-[var(--border)] shadow-sm p-4 space-y-2">
        <h3 className="text-small font-medium text-[var(--text-primary)]">拡張ウィンドウの検証</h3>
        <p className="text-caption text-[var(--text-muted)]">
          各建玉を買った日より前に決済が済んだ建玉だけで閾値を決め直し、その建玉に当てます（決済済みが {WF_MIN_TRAIN} 件そろってから）。
          「学習」の条件は、負けを 2 倍に数えた合計 R が最大になる閾値（見送りが 10〜50% になる範囲）を毎回選びます。学習しない条件は上の閾値のまま。
        </p>
        {!wf ? (
          <p className="text-caption text-[var(--text-muted)]">{valid.length ? `決済済みの建玉が ${WF_MIN_TRAIN} 件そろう前の建玉しかありません。` : '条件を入れてください。'}</p>
        ) : (
          <>
            <p className="text-caption text-[var(--text-secondary)] num">検証した建玉 {wf.testN} 件（{wf.testFrom} 以降）</p>
            <ResultTable rows={[{ label: '全部取る', r: wf.all }, { label: 'ルール', r: wf.rule }]} />
            <p className="text-caption text-[var(--text-secondary)] num">
              大負けの回避 {wf.rule.bigAvoided.length} / {wf.all.bigLeft} 件
            </p>
            <Effects r={wf.rule} />
            <ul className="text-caption text-[var(--text-muted)] num">
              {valid.map((r, i) => (
                <li key={i}>
                  条件 {i + 1}: {r.learn
                    ? `使った閾値 ${wf.thresholds[i].map(t => `${t.value ?? '決まらず'}（${t.count} 回）`).join('、')}`
                    : ruleText(r)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <CrossSection ps={ps} />
    </div>
  )
}
