import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { UiShell } from './components/UiShell';
import { AssetEffect } from './components/AssetEffect';
import { UiIcon } from './components/UiIcon';
import { SettlementCard } from './components/SettlementCard';
import type { ChartInterval } from './components/MarketChart';
import { createInitialState } from './game/initialState';
import { gameReducer } from './game/reducer';
import { formatYuan } from './game/format';
import { getRemainingCreditCents } from './game/economy';
import { selectNetWorth, selectTotalDebt } from './game/selectors';
import { useGameClock } from './hooks/useGameClock';
import { useAutosave } from './hooks/useAutosave';
import { readSave } from './game/save';
import { NewGameDialog, RecoveryDialog, ResumeDialog } from './components/SessionDialogs';
import { useModalFocus } from './hooks/useModalFocus';
import { getAssetPath } from './assets/manifest';

const failureText = {
  'credit-default': '累计信用额度不足，无法补足今天的目标缺口。',
  'trading-funds-exhausted': '交易资金已耗尽，无法开始下一天。',
  insolvent: '未偿债务已超过账户权益，净身家跌至零以下。',
};

export function App() {
  const [boot] = useState(() => readSave());
  const [state, dispatch] = useReducer(gameReducer, boot, loaded => loaded.kind === 'ready'
    ? { ...loaded.state, pauseReasons: ['session-menu'] }
    : { ...createInitialState(), pauseReasons: loaded.kind === 'invalid' || loaded.kind === 'unsupported' ? ['session-menu'] : [] });
  const [sessionGate, setSessionGate] = useState<'resume' | 'recovery' | null>(() => boot.kind === 'ready' ? 'resume' : boot.kind === 'invalid' || boot.kind === 'unsupported' ? 'recovery' : null);
  const [temporary, setTemporary] = useState(boot.kind === 'unavailable');
  const [newGamePending, setNewGamePending] = useState(false);
  const [roundRevision, setRoundRevision] = useState(0);
  const modalRef = useRef<HTMLDivElement>(null);
  const [chartInterval, setChartInterval] = useState<ChartInterval>(() => boot.kind === 'ready' ? boot.preferences.chartInterval : '1m');
  const [repayment, setRepayment] = useState('');
  const [overlay, setOverlay] = useState<'settings' | 'help' | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => boot.kind === 'ready' ? boot.preferences.reducedMotion : window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const preferences = useMemo(() => ({ reducedMotion, chartInterval }), [reducedMotion, chartInterval]);
  const save = useAutosave(state, preferences, !sessionGate && !temporary, roundRevision);
  const saveLabel = temporary ? '临时试玩 · 不保存' : sessionGate ? '等待恢复进度' : save.status === 'error' ? '保存失败 · 查看设置' : save.status === 'saved' ? '已自动保存' : '准备保存';
  useGameClock(dispatch, !sessionGate && !newGamePending && !overlay && state.phase === 'trading' && !state.pauseReasons?.length);
  useEffect(() => { document.documentElement.dataset.reducedMotion = String(reducedMotion); }, [reducedMotion]);
  useEffect(() => { setRepayment(''); }, [state.day]);

  const openOverlay = (next: 'settings' | 'help') => {
    if (sessionGate || newGamePending || state.phase !== 'trading') return;
    dispatch({ type: 'SET_PAUSE', reason: 'overlay', paused: true });
    setOverlay(next);
  };
  const closeOverlay = useCallback(() => {
    setOverlay(null);
    dispatch({ type: 'SET_PAUSE', reason: 'overlay', paused: false });
  }, []);
  useModalFocus(modalRef, !sessionGate && !newGamePending && (!!overlay || state.phase === 'failed'), overlay ? closeOverlay : undefined);
  const snapshot = state.settlementSnapshot;
  const restart = () => {
    setRepayment('');
    setOverlay(null);
    setSessionGate(null);
    setTemporary(false);
    setNewGamePending(false);
    setRoundRevision(revision => revision + 1);
    dispatch({ type: 'RESTART' });
  };
  const requestNewGame = () => {
    dispatch({ type: 'SET_PAUSE', reason: 'new-game', paused: true });
    setNewGamePending(true);
  };
  const cancelNewGame = useCallback(() => {
    setNewGamePending(false);
    dispatch({ type: 'SET_PAUSE', reason: 'new-game', paused: false });
  }, []);
  const continueGame = () => {
    setSessionGate(null);
    dispatch({ type: 'SET_PAUSE', reason: 'session-menu', paused: false });
  };
  const playTemporary = () => { setTemporary(true); continueGame(); };

  return <>
    <UiShell state={state} dispatch={dispatch} reducedMotion={reducedMotion} chartInterval={chartInterval} onChartIntervalChange={setChartInterval} onOpenSettings={() => openOverlay('settings')} onOpenHelp={() => openOverlay('help')} saveLabel={saveLabel} saveError={save.status === 'error'} interactionBlocked={!!sessionGate || newGamePending || !!overlay || state.phase !== 'trading'} />
    {!sessionGate && !newGamePending && snapshot && state.phase === 'settling' ? <SettlementCard paused={!!state.pauseReasons?.length} reducedMotion={reducedMotion} borrowedCents={snapshot.borrowedCents} snapshot={{ day: snapshot.day, target: formatYuan(snapshot.dailyTargetCents), dailyNet: formatYuan(snapshot.dailyNetCents), borrowed: formatYuan(snapshot.borrowedCents), interest: formatYuan(snapshot.interestCents), debt: formatYuan(selectTotalDebt(state)), available: formatYuan(state.cashCents), creditRemaining: formatYuan(getRemainingCreditCents(state)), completed: snapshot.goalGapCents === 0 }} repayment={repayment} onRepaymentChange={setRepayment} error={state.notice} onConfirm={() => dispatch({ type: 'CONFIRM_SETTLEMENT', repaymentCents: repayment.trim() && !/^\d+(\.\d{1,2})?$/.test(repayment) ? NaN : Math.round(Number(repayment || 0) * 100) })} /> : null}
    {!sessionGate && !newGamePending && state.phase === 'failed' ? <div ref={modalRef} className="settlement-overlay settlement-scene end-scene" role="dialog" aria-modal="true" aria-label="本局结束"><section className="game-card settlement-card end-card">
      <aside className="settlement-story" aria-label="久留美的终局感想">
        <div className="settlement-story__day"><span>THE LAST TRADE / 最后一笔</span><b>DAY {String(state.day).padStart(2, '0')}</b></div>
        <div className="end-story__title"><span>本局结束</span><h1>这一笔，<br/>先到这里。</h1><p>把今天的失误，留给下一次复盘。</p></div>
        <div className="settlement-story__portrait"><div className="settlement-art" aria-hidden="true"><AssetEffect asset="settlement.effect.failure" paused={!!state.pauseReasons?.length} reducedMotion={reducedMotion} /></div><img className="settlement-kurumi" src={getAssetPath('expression.jiurumi.exhausted')} alt="疲惫的久留美" width={512} height={448}/></div>
        <blockquote className="settlement-story__quote"><span>久留美</span><p>“休息一下吧。下一笔，想清楚再出手。”</p></blockquote>
      </aside>
      <div className="settlement-ledger end-summary">
        <header className="settlement-ledger__heading"><div><small>RUN SUMMARY</small><h2>本局回顾</h2></div><span className="end-summary__status">交易已结束</span></header>
        <div className="end-survival"><span>生存天数</span><strong>{state.day}<small>天</small></strong></div>
        <section className="end-reason" aria-label="结束原因"><h3>结束原因</h3><p>{snapshot?.failureReason ? failureText[snapshot.failureReason] : '本局已结束。'}</p></section>
        <dl className="settlement-accounts end-accounts"><div><dt>可用资金</dt><dd>{formatYuan(state.cashCents)}</dd></div><div><dt>总债务</dt><dd>{formatYuan(selectTotalDebt(state))}</dd></div><div className="end-accounts__net" data-negative={selectNetWorth(state) < 0}><dt>净身家</dt><dd>{formatYuan(selectNetWorth(state))}</dd></div></dl>
        <div className="end-retry"><p>重新开始会重现相同行情，方便比较策略。</p><details><summary>查看本局行情种子</summary><p>{state.seed}</p></details><button type="button" className="end-restart" onClick={restart}>重新开始<span aria-hidden="true"> →</span></button></div>
      </div>
    </section></div> : null}
    {!sessionGate && !newGamePending && overlay ? <div ref={modalRef} className="settlement-overlay" role="dialog" aria-modal="true" aria-label={overlay === 'settings' ? '游戏设置' : '玩法说明'}><section className="game-card settings-card"><div className="card-heading"><h2>{overlay === 'settings' ? '游戏设置' : '玩法说明'}</h2><button type="button" onClick={closeOverlay} aria-label="关闭并继续">关闭并继续 <UiIcon name="close" /></button></div>
      {overlay === 'settings' ? <div className="settings-body"><label className="setting-toggle"><input type="checkbox" checked={reducedMotion} onChange={(event) => setReducedMotion(event.target.checked)} />减少动画与屏幕闪动</label><p>当前窗口打开时行情、事件和挑战全部暂停。切换到后台标签页也会暂停，回来后直接继续。</p><p>像素 UI 与结算特效已接入，事件插画仍为示意图，音效尚待接入。</p><section className="save-settings"><h3>本地存档</h3><p>{saveLabel}{save.savedAt ? ` · ${new Date(save.savedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : ''}</p>{save.status === 'error' ? <p className="form-error">{save.message}</p> : null}{temporary && boot.kind === 'unavailable' ? <p className="form-error">{boot.message} 当前临时试玩，保留可能存在的原存档；确认开始新局后才会尝试替换。</p> : null}<p>每秒自动保存，交易与结算立即保存。进度仅保存在当前浏览器与地址；离线期间行情不推进。</p><div className="save-settings-actions"><button type="button" className="primary-button" onClick={save.saveNow} disabled={temporary}>立即保存</button><button type="button" className="secondary-button" onClick={requestNewGame}><UiIcon name="reset" />开始新局</button></div></section></div> : <div className="settings-body"><p>选择币种、保证金、方向和杠杆后开仓。每次开仓、加仓和平仓均按名义仓位收取 0.01% 手续费。</p><p>每日目标只统计已实现交易净收益。结束当天会自动平仓；目标缺口转为独立债务，借款不会增加交易资金。</p><p>旧借款本金每日计息 5%，新借款次日开始计息，利息不滚息。还款先息后本，累计信用额度 ¥12,000，还款不恢复额度。</p><p>保证金剩余至初始保证金的 20% 时强平。切换观察币种不会改变持仓币种。</p><p>最后一搏：每天一次，固定 1000×，最多持续 12 秒，可以提前平仓。保证金为可用资金 1% 与 ¥100 中较小值，挑战免手续费，最大损失为挑战保证金。冲击会提前 2 秒预警。</p><p>普通交易没有倒计时。事件与推荐随天数增加；资金耗尽、净身家为负或信用不足会结束本局。</p><p>本地进度每秒自动保存，交易与结算即时保存。重新打开后点击继续游戏恢复原局，离线时间不影响价格或挑战倒计时。</p></div>}
    </section></div> : null}
    {!newGamePending && sessionGate === 'resume' && boot.kind === 'ready' ? <ResumeDialog state={state} savedAt={boot.savedAt} onContinue={continueGame} onNew={requestNewGame} /> : null}
    {!newGamePending && sessionGate === 'recovery' ? <RecoveryDialog message={boot.kind !== 'ready' && boot.kind !== 'empty' ? boot.message : undefined} onReplace={restart} onTemporary={playTemporary} /> : null}
    {newGamePending ? <NewGameDialog onConfirm={restart} onCancel={cancelNewGame} /> : null}
    {state.notice && state.phase === 'trading' ? <div className="toast-error" role="alert">{state.notice}<button type="button" onClick={() => dispatch({ type: 'CLEAR_NOTICE' })} aria-label="关闭提示"><UiIcon name="close" /></button></div> : null}
  </>;
}
