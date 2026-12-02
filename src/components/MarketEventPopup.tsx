import { useLayoutEffect, useRef, useState } from 'react';
import { EVENT_ART } from '../assets/eventArt';
import { publicAssetUrl } from '../assets/publicUrl';
import type { EventAnnouncement } from '../game/eventAnnouncements';
import { WORLD_WARNING_MS } from '../game/world';
import { CurrencyIcon } from './CurrencyIcon';
import { UiIcon } from './UiIcon';

const effects = { rise: '上涨冲击', fall: '下跌冲击', volatility: '双向波动放大', reversal: '方向反转', pause: '报价短暂停滞', signal: '观察信号', feeDiscount: '手续费优惠', challengeInvite: '挑战邀请' };
export function MarketEventPopup({ announcement, queuedCount, nowMs, onClose, reducedMotion }: {
  announcement: EventAnnouncement; queuedCount: number; nowMs: number; onClose: () => void; reducedMotion: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const [top, setTop] = useState<number>();
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    // Keep trading targets reachable even when the player has scrolled the desk.
    const place = () => {
      const element = root.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      const defaultTop = window.innerWidth <= 620 ? 112 : 88;
      const controls = [...document.querySelectorAll<HTMLElement>('.trade-button, .game-actions button')]
        .map(control => control.getBoundingClientRect())
        .filter(control => control.width > 0 && control.bottom > 0 && control.top < window.innerHeight && control.right > box.left && control.left < box.right);
      const candidates = [defaultTop, window.innerHeight - box.height - 12, ...controls.flatMap(control => [control.bottom + 8, control.top - box.height - 8])];
      const next = candidates.find(candidate => candidate >= 8 && candidate + box.height <= window.innerHeight - 8 && controls.every(control => candidate >= control.bottom + 8 || candidate + box.height <= control.top - 8));
      if (next === undefined && !compact) { setCompact(true); return; }
      setTop(next ?? 8);
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (root.current) observer?.observe(root.current);
    const desk = document.querySelector('.terminal-center');
    if (desk) observer?.observe(desk);
    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { observer?.disconnect(); window.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [compact]);
  const { definition, mode, kind } = announcement;
  const art = EVENT_ART[definition.id];
  const history = mode === 'history';
  const warning = kind === 'warning';
  const ended = kind === 'end' || (!warning && nowMs >= announcement.atMs + definition.durationMs);
  const badge = history ? '历史回看' : warning ? '极端行情预警' : definition.extreme ? '极端行情发生' : '突发市场消息';
  const status = history ? kind === 'end' ? '结束记录' : warning ? '预警记录' : '发生记录' : warning ? `约 ${Math.max(0, Math.ceil((announcement.atMs + WORLD_WARNING_MS - nowMs) / 1000))} 秒后发生` : ended ? '事件已结束' : '事件正在发生';
  return <aside ref={root} style={{ top }} className={`market-event-popup${warning || definition.extreme ? ' market-event-popup--danger' : ''}${compact ? ' market-event-popup--compact' : ''}`} role="region" aria-label="市场事件弹窗" data-testid="market-event-popup" data-event-id={definition.id} data-kind={kind} data-mode={mode} data-reduced-motion={reducedMotion} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); } }}>
    <div className="market-event-popup__heading"><strong>{badge}</strong><button type="button" onClick={onClose} aria-label="关闭市场事件弹窗"><UiIcon name="close" /></button></div>
    <div className="market-event-popup__body">
      <div className="market-event-popup__art">{!failed && art ? <img src={publicAssetUrl(art.src)} alt={`${definition.title}事件插图`} width={1024} height={576} draggable={false} onError={() => setFailed(true)} /> : <div className="market-event-popup__art-fallback" aria-label="事件图片暂不可用"><img src={publicAssetUrl('/assets/ui/states/empty-image.png')} alt="" aria-hidden="true" width={128} height={96} /><span>{definition.title}</span></div>}{art?.placeholder ? <small>事件示意图 · 待替换</small> : null}</div>
      <div className="market-event-popup__copy"><div aria-live="polite" aria-atomic="true"><h2>{definition.title}</h2><p>{announcement.description}</p></div>
        <div className="market-event-popup__tags"><span className="currency-label">{definition.targetPair === 'all' ? '全市场 · 六币种' : <><CurrencyIcon symbol={definition.targetPair} />{definition.targetPair}</>}</span><span>{effects[definition.effect.type]}</span><span>效果 {definition.durationMs / 1000} 模拟秒</span></div>
        <small className="market-event-popup__status">{status}{history ? ' · 仅回看，不重复生效' : ''}</small>
      </div>
    </div>
    <footer><span>行情继续运行{history ? ' · 手动关闭' : ' · 8秒自动收起'}</span>{queuedCount ? <b>待看 {queuedCount} 条</b> : null}</footer>
  </aside>;
}
