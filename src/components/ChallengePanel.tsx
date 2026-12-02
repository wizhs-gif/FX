import {
  canStartChallenge,
  CHALLENGE_MIN_CASH_CENTS,
  getChallengeMarginCents,
  getChallengeRiskSpace,
} from '../game/challenge';
import type { GameState, PositionSide } from '../game/types';
import { CurrencyIcon } from './CurrencyIcon';
import { UiIcon } from './UiIcon';

export type ChallengePanelProps = {
  state: GameState;
  onStart: (side: PositionSide) => void;
  onClose: () => void;
  disabled?: boolean;
};

const money = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2 });
const price = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });
const closeLabels = { manual: '已提前平仓', timeout: '12 秒到期平仓', liquidation: '已触发强平', settlement: '已随当日结算平仓' };

export function ChallengePanel({ state, onStart, onClose, disabled = false }: ChallengePanelProps) {
  const challenge = state.challenge;
  const active = challenge?.status === 'active';
  const nowMs = challenge ? challenge.startedAtMs + (challenge.elapsedMs ?? 0) : 0;
  const risk = active && state.position ? getChallengeRiskSpace(state, nowMs) : null;
  const marginCents = active ? challenge.marginCents : getChallengeMarginCents(state.cashCents);
  const canEnter = !disabled && canStartChallenge(state);
  const shockWarning = active && challenge.nextShockAtMs !== undefined && challenge.warningStartedAtMs !== undefined &&
    nowMs >= challenge.warningStartedAtMs && nowMs < challenge.nextShockAtMs;
  const unavailable = disabled ? '当前操作暂不可用' : state.phase !== 'trading' ? '交易时段结束后不可开启挑战' :
    challenge?.day === state.day && !active ? '今日机会已用完，下一交易日可再次挑战' :
      state.position && !active ? '请先平掉当前持仓' : state.cashCents < CHALLENGE_MIN_CASH_CENTS ? '可用资金需达到 ¥1,000' : '';
  const pnlCents = active ? state.position?.unrealizedPnlCents ?? 0 : challenge?.realizedPnlCents;

  return (
    <section className={`game-card challenge-card${active ? ' challenge-card--active' : ''}`} aria-label="1000倍挑战">
      <div className="card-heading">
        <div><small className="eyebrow">LAST GAMBLE / 每日一次</small><h2>1000× 最后一搏</h2></div>
        <span className="challenge-badge">{active ? <><CurrencyIcon symbol={challenge.pair} />{challenge.pair} · {challenge.side === 'long' ? '做多' : '做空'}</> : '高风险挑战'}</span>
      </div>

      <p className="challenge-description">微小波动也会迅速放大盈亏。独立行情每 0.5 秒更新，12 秒后自动平仓，可随时提前退出。</p>

      <dl className="challenge-metrics">
        <div><dt>{active ? '本次保证金' : '入场保证金'}</dt><dd>{money.format(marginCents / 100)}</dd></div>
        <div><dt>最大损失</dt><dd>{money.format(marginCents / 100)}</dd></div>
        {risk ? <>
          <div><dt>挑战剩余</dt><dd>{(risk.remainingMs / 1_000).toFixed(1)} 秒</dd></div>
          <div><dt>浮动盈亏</dt><dd className={(pnlCents ?? 0) >= 0 ? 'is-long' : 'is-short'}>{money.format((pnlCents ?? 0) / 100)}</dd></div>
          <div><dt>当前价格</dt><dd>{price.format(risk.currentPrice)}</dd></div>
          <div><dt>强平价格</dt><dd>{price.format(risk.liquidationPrice)}</dd></div>
          <div><dt>距离强平</dt><dd>{(risk.relativeDistanceToLiquidation * 100).toFixed(4)}%</dd></div>
          <div><dt>入场价格</dt><dd>{price.format(challenge!.entryPrice)}</dd></div>
        </> : null}
      </dl>

      {shockWarning ? <p className="challenge-warning" role="status">冲击预警：{((challenge.nextShockAtMs! - nowMs) / 1_000).toFixed(1)} 秒后可能向{challenge.shockDirection === 'long' ? '上' : '下'}波动，冲击幅度最多 0.02%。</p> :
        risk?.warning ? <p className="challenge-warning" role="status">即将到期自动平仓，也可现在提前退出。</p> : null}

      <div className="challenge-actions">
        {active ? <button className="trade-button challenge-close" type="button" onClick={onClose} disabled={disabled}>提前平仓</button> : <>
          <button className="trade-button challenge-start-long" type="button" onClick={() => onStart('long')} disabled={!canEnter}>1000× 做多</button>
          <button className="trade-button challenge-start-short is-short" type="button" onClick={() => onStart('short')} disabled={!canEnter}>1000× 做空</button>
        </>}
      </div>

      {unavailable ? <p className="challenge-unavailable"><UiIcon name="lock" />{unavailable}</p> : null}
      {challenge?.status === 'completed' ? <p className="challenge-result">第 {challenge.day} 日 · {closeLabels[challenge.closeReason ?? 'manual']} · 本次盈亏 {money.format((challenge.realizedPnlCents ?? 0) / 100)}</p> : null}
      <p className="challenge-rules">保证金为可用资金的 1%，最高 ¥100。挑战免开平仓手续费，最多损失本次保证金，不可加仓。常规交易仍按原规则收取手续费。</p>
    </section>
  );
}
