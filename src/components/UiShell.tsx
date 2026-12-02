import { useState, type Dispatch } from 'react';
import { UiIcon } from './UiIcon';
import { getAssetPath } from '../assets/manifest';
import { MarketEventPopup } from './MarketEventPopup';
import { MarketEventFeed } from './MarketEventFeed';
import { useEventAnnouncements } from '../hooks/useEventAnnouncements';
import { MarketTicker } from './MarketTicker';
import { CharacterPanel } from './CharacterPanel';
import { AccountPanel } from './AccountPanel';
import { MarketChart, type ChartInterval } from './MarketChart';
import { TradingPanel } from './TradingPanel';
import { MarketFX, type MarketFXState } from './MarketFX';
import { ChallengePanel } from './ChallengePanel';
import { TradeLog } from './TradeLog';
import { TradeFeedback } from './TradeFeedback';
import { useTradeFeedback } from '../hooks/useTradeFeedback';
import { MARKET_PAIRS } from '../game/config';
import { formatGameTime, formatPrice, formatYuan } from '../game/format';
import { selectEquity, selectGoalProgress, selectLiquidationPrice, selectNetWorth, selectProjectedDailyNet, selectTotalDebt } from '../game/selectors';
import type { GameState } from '../game/types';
import type { GameAction } from '../game/reducer';

export type UiShellProps = {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  reducedMotion: boolean;
  chartInterval: ChartInterval;
  onChartIntervalChange: (interval: ChartInterval) => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  saveLabel?: string;
  saveError?: boolean;
  interactionBlocked?: boolean;
};
const pairNames = { BTC: '比特币', ETH: '以太坊', SOL: 'Solana', DOGE: '狗狗币', SHIB: '柴犬币', PEPE: 'Pepe' };

export function UiShell({ state, dispatch, reducedMotion, chartInterval, onChartIntervalChange, onOpenSettings, onOpenHelp, saveLabel, saveError, interactionBlocked = false }: UiShellProps) {
  const quotes = MARKET_PAIRS.map(({ pair, initialPrice }) => {
    const change = (state.market.prices[pair] / initialPrice - 1) * 100;
    return { symbol: pair, label: pairNames[pair], price: formatPrice(state.market.prices[pair]), change: `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`, direction: change > 0 ? 'up' as const : change < 0 ? 'down' as const : 'flat' as const };
  });
  const selectedQuote = quotes.find(({ symbol }) => symbol === state.selectedPair)!;
  const goal = selectGoalProgress(state);
  const position = state.position;
  const liquidationPrice = selectLiquidationPrice(state);
  const marginRatio = position ? (position.marginCents + position.unrealizedPnlCents) / position.marginCents : 1;
  const tone = !position ? 'safe' : marginRatio <= 0.4 ? 'danger' : marginRatio <= 0.7 ? 'warning' : 'safe';
  const paused = !!state.pauseReasons?.length;
  const disabled = state.phase !== 'trading' || paused;
  const feedback = useTradeFeedback(state);
  const [chartExpanded, setChartExpanded] = useState(false);
  const eventsSuspended = disabled || interactionBlocked || chartExpanded;
  const eventPopup = useEventAnnouncements(state, eventsSuspended);
  const fxStates: MarketFXState[] = [];
  if (tone === 'danger') fxStates.push('liquidation-warning');
  const feed = state.world?.feed ?? [];
  const recommendation = state.world?.character.lastRecommendation;
  const session = state.phase === 'failed' ? '本局结束' : state.phase === 'settling' ? '结算暂停' : paused ? '已暂停' : '模拟交易中';

  return <main className="game-shell" inert={interactionBlocked}>
    <MarketFX states={fxStates} paused={disabled} reducedMotion={reducedMotion} />
    <TradeFeedback feedback={feedback} paused={paused} reducedMotion={reducedMotion} />
    {eventPopup.announcement && !eventsSuspended ? <MarketEventPopup key={`${eventPopup.announcement.id}:${eventPopup.announcement.mode}`} announcement={eventPopup.announcement} queuedCount={eventPopup.queuedCount} nowMs={state.simulationTimeMs ?? 0} onClose={eventPopup.dismiss} reducedMotion={reducedMotion} /> : null}
    <header className="game-topbar">
      <div className="game-brand"><span className="game-brand__mark"><img src={getAssetPath('ui.logo.mark')} width={128} height={128} alt="FX" draggable={false} /></span><div><strong>最后一笔</strong><small>KURUMI TERMINAL</small></div></div>
      <div className="game-session"><span className="status-dot" />{session}<i /><strong data-testid="day-label">DAY {String(state.day).padStart(2, '0')}</strong><span>种子 · {state.seed}</span></div>
      <div className="game-actions">{saveLabel ? <span className={`save-indicator${saveError ? ' save-indicator--error' : ''}`} data-testid="save-status">{saveLabel}</span> : null}<button type="button" onClick={onOpenSettings} aria-label="游戏设置">设置</button><button type="button" onClick={onOpenHelp}>玩法说明</button>{state.phase === 'trading' ? <button className="end-day-button" type="button" disabled={disabled} onClick={() => dispatch({ type: 'SETTLE_DAY' })}>结束今天</button> : null}</div>
    </header>
    <MarketTicker quotes={quotes} selectedSymbol={state.selectedPair} onSelectSymbol={(symbol) => dispatch({ type: 'SELECT_SYMBOL', symbol: symbol as GameState['selectedPair'] })} />
    <div className="terminal-grid">
      <aside className="terminal-left"><CharacterPanel character={state.world?.character} message={state.world?.message} onAccept={() => dispatch({ type: 'RESPOND_RECOMMENDATION', accepted: true })} onReject={() => dispatch({ type: 'RESPOND_RECOMMENDATION', accepted: false })} disabled={disabled} defeated={state.phase === 'failed'} /></aside>
      <section className="terminal-center">
        <MarketChart paused={disabled} reducedMotion={reducedMotion} eventBurstId={state.world?.active.filter(event => event.definition.priceImpact && (event.definition.targetPair === 'all' || event.definition.targetPair === state.selectedPair)).map(event => `${event.definition.id}:${event.startedAtMs}`).join('|') || undefined} onExpandedChange={setChartExpanded} symbol={state.selectedPair} price={selectedQuote.price} change={selectedQuote.change} interval={chartInterval} onIntervalChange={onChartIntervalChange} candles={state.market.candles?.[state.selectedPair]} position={position?.pair === state.selectedPair && liquidationPrice !== null ? { entryPrice: position.entryPrice, liquidationPrice, side: position.side } : undefined} />
        {position && position.pair !== state.selectedPair ? <p className="position-notice">正在观察 {state.selectedPair}；当前持仓为 {position.pair}。加仓、平仓和风险提示均针对 {position.pair}。</p> : null}
        {state.challenge?.status !== 'active' ? <TradingPanel
          symbol={state.selectedPair} price={selectedQuote.price} availableMargin={formatYuan(state.cashCents)} availableCashCents={state.cashCents} leverageOptions={state.leverageOptions} disabled={disabled}
          position={position ? { pair: position.pair, side: position.side, quantity: position.quantity.toPrecision(5), margin: formatYuan(position.marginCents), leverage: position.leverage, entryPrice: formatPrice(position.entryPrice), unrealizedPnl: formatYuan(position.unrealizedPnlCents) } : null}
          onOpenPosition={(order) => dispatch({ type: 'OPEN_POSITION', side: order.side, marginCents: Math.round(Number(order.margin) * 100), leverage: order.leverage })}
          onAddPosition={(order) => dispatch({ type: 'ADD_POSITION', marginCents: Math.round(Number(order.margin) * 100) })}
          onClosePosition={() => dispatch({ type: 'CLOSE_POSITION' })}
        /> : null}
        <ChallengePanel state={state} disabled={disabled} onStart={(side) => dispatch({ type: 'START_CHALLENGE', side })} onClose={() => dispatch({ type: 'CLOSE_CHALLENGE' })} />
      </section>
      <aside className="terminal-right">
        <AccountPanel account={{ equity: formatYuan(selectEquity(state)), available: formatYuan(state.cashCents), margin: formatYuan(position?.marginCents ?? 0), debt: formatYuan(selectTotalDebt(state)), leverage: position ? `${position.leverage}×` : '空仓', netWorth: formatYuan(selectNetWorth(state)), dailyNet: formatYuan(state.dailyNetCents) }} risk={{ marginRatio: position ? `${(marginRatio * 100).toFixed(1)}%` : '—', liquidationPrice: liquidationPrice !== null ? formatPrice(liquidationPrice) : '—', status: position ? tone === 'danger' ? `${position.pair} 接近强平` : tone === 'warning' ? `${position.pair} 风险上升` : `${position.pair} 持仓中` : '空仓', tone }} />
        <section className="game-card goal-card">
          <small className="eyebrow">DAILY CONTRACT</small><h2>今日目标</h2>
          <div className="goal-amount"><strong>{formatYuan(goal.achievedCents)}</strong><span>/ {formatYuan(goal.targetCents)}</span></div>
          <div className="progress-track"><span style={{ width: `${goal.ratio * 100}%` }} /></div>
          <div className="goal-meta"><span>距离目标还差 {formatYuan(goal.remainingCents)}</span><b>{Math.round(goal.ratio * 100)}%</b></div>
          {position ? <p>现在平仓预计今日净收益：{formatYuan(selectProjectedDailyNet(state))}</p> : null}
          <p>每日目标是业绩要求，不会再次扣款；补缺口借款只增加债务。</p>
        </section>
      </aside>
    </div>
    <section className="activity-grid">
      <MarketEventFeed feed={feed} onReview={eventPopup.review} />
      <TradeLog records={state.tradeLog ?? []} />
    </section>
    <footer className="game-status"><span><UiIcon name={disabled ? 'pause' : 'play'} />{session}</span><span>模拟时长 {formatGameTime(state.simulationTimeMs ?? 0)} · {recommendation ? `建议 ${recommendation.pair}` : '等待市场信号'}</span><span>SEED · {state.seed}</span></footer>
  </main>;
}
export default UiShell;
