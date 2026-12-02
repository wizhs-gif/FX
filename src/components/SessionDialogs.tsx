import { useRef, type ReactNode } from 'react';
import { formatYuan } from '../game/format';
import type { GameState } from '../game/types';
import { selectTotalDebt } from '../game/selectors';
import { useModalFocus } from '../hooks/useModalFocus';
import { UiIcon } from './UiIcon';

function SessionDialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel?: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useModalFocus(panel, true, onCancel);
  return <div className="settlement-overlay session-overlay" role="dialog" aria-modal="true" aria-label={title}>
    <section ref={panel} className="game-card session-card"><small className="eyebrow">THE NEXT TRADE</small><h1>{title}</h1>{children}</section>
  </div>;
}

export function ResumeDialog({ state, savedAt, onContinue, onNew }: { state: GameState; savedAt: number; onContinue: () => void; onNew: () => void }) {
  return <SessionDialog title="继续上次交易">
    <p>久留美还在等你。行情停在离开时的那一刻，确认继续后才会恢复。</p>
    <dl className="session-metrics">
      <div><dt>交易进度</dt><dd>第 {state.day} 天 · {state.phase === 'settling' ? '等待结算' : state.phase === 'failed' ? '本局已结束' : '交易中'}</dd></div>
      <div><dt>可用资金</dt><dd>{formatYuan(state.cashCents)}</dd></div>
      <div><dt>未偿债务</dt><dd>{formatYuan(selectTotalDebt(state))}</dd></div>
      <div><dt>持仓</dt><dd>{state.position ? `${state.position.pair} · ${state.position.side === 'long' ? '做多' : '做空'}${state.challenge?.status === 'active' ? ' · 1000×' : ''}` : '空仓'}</dd></div>
    </dl>
    <p className="session-save-time">上次保存：{new Date(savedAt).toLocaleString('zh-CN', { hour12: false })}</p>
    <div className="session-buttons"><button type="button" className="primary-button" onClick={onContinue}><UiIcon name="play" />继续游戏</button><button type="button" className="secondary-button" onClick={onNew}><UiIcon name="reset" />开始新局</button></div>
    <small className="session-footnote">存档保存在当前浏览器与地址中。请使用启动脚本打开相同地址。</small>
  </SessionDialog>;
}

export function RecoveryDialog({ message, onReplace, onTemporary }: { message?: string; onReplace: () => void; onTemporary: () => void }) {
  return <SessionDialog title="存档暂时无法读取">
    <p>{message ?? '存档内容不完整，无法安全恢复。'}</p>
    <p>可以临时试玩并保留原存档，也可以明确开始新局替换它。</p>
    <div className="session-buttons"><button type="button" className="primary-button" onClick={onTemporary}>临时试玩</button><button type="button" className="secondary-button" onClick={onReplace}>开始新局并替换存档</button></div>
  </SessionDialog>;
}

export function NewGameDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return <SessionDialog title="确认开始新局" onCancel={onCancel}>
    <p>开始新局会替换当前浏览器里的交易进度，资金、债务、持仓与天数全部重置。</p>
    <p className="panel-note">沿用本局行情种子，方便比较不同策略。</p>
    <div className="session-buttons"><button type="button" className="primary-button" onClick={onCancel}>保留当前进度</button><button type="button" className="secondary-button" onClick={onConfirm}>确认开始新局</button></div>
  </SessionDialog>;
}
