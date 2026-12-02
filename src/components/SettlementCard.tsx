import { useRef, type FormEvent } from 'react'
import { useModalFocus } from '../hooks/useModalFocus'
import { AssetEffect } from './AssetEffect'
import { getAssetPath } from '../assets/manifest'

export type SettlementSnapshot = {
  day: number
  target: string
  dailyNet: string
  borrowed: string
  interest: string
  debt: string
  available: string
  creditRemaining: string
  completed: boolean
}

export type SettlementCardProps = {
  snapshot: SettlementSnapshot
  repayment: string
  onRepaymentChange: (value: string) => void
  onConfirm: () => void
  onClose?: () => void
  disabled?: boolean
  error?: string
  borrowedCents?: number
  reducedMotion?: boolean
  paused?: boolean
}

export function SettlementCard({ snapshot, repayment, onRepaymentChange, onConfirm, onClose, disabled = false, error, borrowedCents = 0, reducedMotion = false, paused = false }: SettlementCardProps) {
  const dialog = useRef<HTMLDivElement>(null)
  useModalFocus(dialog)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onConfirm()
  }

  return <div ref={dialog} className="settlement-overlay settlement-scene" role="dialog" aria-modal="true" aria-label="每日结算">
    <section className="game-card settlement-card" data-result={snapshot.completed ? 'success' : 'missed'}>
      <aside className="settlement-story" aria-label="久留美的日终感想">
        <div className="settlement-story__day"><span>LAST TRADE / 日终记录</span><b>DAY {String(snapshot.day).padStart(2, '0')}</b></div>
        <div className="settlement-result"><span className="settlement-result__label">{snapshot.completed ? '今日任务完成' : '今日目标尚有缺口'}</span><strong>{snapshot.completed ? '目标达成' : '目标未达成'}</strong><p>{snapshot.completed ? '今天，终于可以松口气了。' : '先记下今天。\n明天，再做决定。'}</p></div>
        <div className="settlement-story__portrait">
          <div className="settlement-art" aria-hidden="true"><AssetEffect asset={snapshot.completed ? 'settlement.effect.success' : 'settlement.effect.failure'} paused={paused} reducedMotion={reducedMotion} />{snapshot.completed ? <AssetEffect asset="settlement.effect.rewardParticles" paused={paused} reducedMotion={reducedMotion} className="settlement-art__particles" /> : null}</div>
          <img className="settlement-kurumi" src={getAssetPath(snapshot.completed ? 'expression.jiurumi.victory' : 'expression.jiurumi.tense')} alt={snapshot.completed ? '松了口气的久留美' : '有些紧张的久留美'} width={512} height={448}/>
        </div>
        <blockquote className="settlement-story__quote"><span>久留美</span><p>{snapshot.completed ? '“把账算清楚，再迎接下一天吧。”' : '“不要急着翻本……先把账算清楚吧。”'}</p></blockquote>
      </aside>
      <div className="settlement-ledger">
        <header className="settlement-ledger__heading"><div><small>DAILY STATEMENT</small><h2>第 {snapshot.day} 天结算</h2></div>{onClose ? <button type="button" onClick={onClose}>稍后处理</button> : null}<span aria-hidden="true" className="settlement-ledger__issue">#{String(snapshot.day).padStart(3, '0')}</span></header>
        <div className="settlement-performance"><span>今日净收益</span><strong>{snapshot.dailyNet}</strong><div><span>今日目标 <b>{snapshot.target}</b></span><span className="settlement-performance__status">{snapshot.completed ? '已完成' : '未完成'}</span></div></div>
        <section className="settlement-debt" aria-labelledby="settlement-debt-heading"><h3 id="settlement-debt-heading">债务账目 <small>独立记账</small></h3><dl className="settlement-accounts"><div><dt>新增借款</dt><dd>{snapshot.borrowed}</dd></div><div><dt>今日利息</dt><dd>{snapshot.interest}</dd></div><div className="settlement-accounts__total"><dt>当前总债务</dt><dd>{snapshot.debt}</dd></div><div><dt>剩余信用额度</dt><dd>{snapshot.creditRemaining}</dd></div></dl>
          <div className="settlement-account-note" data-borrowed={borrowedCents > 0}><p>{borrowedCents > 0 ? '新增借款已记入债务账。' : snapshot.completed ? '今天不用向金主借钱。' : '今日借款为零。'}每日目标仅作业绩考核，不再扣款；借款不进入交易本金。</p></div>
        </section>
        <form className="settlement-repayment" onSubmit={submit}><div className="settlement-repayment__heading"><label htmlFor="repayment-input">主动还款</label><span>可用资金 <b>{snapshot.available}</b></span></div><div className="settlement-repayment__controls"><input id="repayment-input" type="number" min="0" step="0.01" value={repayment} onChange={(event) => onRepaymentChange(event.target.value)} disabled={disabled} placeholder="可填 0" aria-describedby="settlement-repayment-note"/><button type="submit" disabled={disabled}>确认并进入下一天<span aria-hidden="true"> →</span></button></div><small id="settlement-repayment-note">还款先抵利息，额度不会恢复。超过总债务时只收取实际欠款。</small>{error ? <p role="alert" className="form-error">{error}</p> : null}</form>
      </div>
    </section>
  </div>
}
