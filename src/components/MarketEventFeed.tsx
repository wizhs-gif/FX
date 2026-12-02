import { publicAssetUrl } from '../assets/publicUrl';
import { getFeedEvent } from '../game/eventAnnouncements';
import { formatGameTime } from '../game/format';
import type { WorldFeedEntry } from '../game/world';

export function MarketEventFeed({ feed, onReview }: { feed: readonly WorldFeedEntry[]; onReview: (entry: WorldFeedEntry) => void }) {
  return <section className="game-card activity-card event-feed" aria-label="市场事件">
    <small className="eyebrow">SIGNAL FEED</small><h2>市场事件</h2>
    <p className="panel-note">新事件会弹出图文通知；点击记录可回看。重大冲击提前预警。</p>
    <div className="feed-scroll">{[...feed].reverse().map(entry => {
      const reviewable = entry.kind !== 'recommendation' && !!getFeedEvent(entry);
      const content = <><b>{entry.kind === 'warning' ? '!' : entry.kind === 'end' ? '✓' : '✦'}</b><span><strong>{entry.title}</strong><small>{entry.kind !== 'end' && getFeedEvent(entry)?.id === 'E10' ? 'SOL 网络拥堵，链上转账和交易确认受阻，短线价格承压。' : entry.message}</small>{reviewable ? <em>查看图文 →</em> : null}</span><time>{formatGameTime(entry.atMs)}</time></>;
      const className = `event-row event-row--${entry.kind}`;
      return reviewable ? <button type="button" className={className} key={entry.id} onClick={() => onReview(entry)} aria-label={`查看事件：${entry.title} · ${entry.kind === 'warning' ? '预警' : entry.kind === 'end' ? '结束' : '发生'}`}>{content}</button> : <div className={className} key={entry.id}>{content}</div>;
    })}</div>
    {!feed.length ? <p className="empty-state"><img src={publicAssetUrl('/assets/ui/states/empty-market.png')} alt="" aria-hidden="true" width={128} height={96} />观察行情，第一条市场消息即将到来。</p> : null}
  </section>;
}
