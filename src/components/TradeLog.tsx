import { publicAssetUrl } from '../assets/publicUrl';
import { formatGameTime, formatPrice, formatYuan } from '../game/format';
import type { TradeRecord } from '../game/types';
import { CurrencyIcon } from './CurrencyIcon';

const actions: Record<TradeRecord['action'], string> = {
  open: '开仓', add: '加仓', close: '平仓', liquidation: '强平',
  'challenge-open': '挑战开仓', 'challenge-close': '挑战平仓', borrow: '补足目标缺口', interest: '旧债计息', repay: '主动还款',
};

export function TradeLog({ records }: { records: readonly TradeRecord[] }) {
  return <section className="game-card activity-card trade-log" id="transaction-log" aria-label="交易与账务记录">
    <small className="eyebrow">EXECUTION & LEDGER</small><h2>交易与账务记录</h2>
    <p className="panel-note">资金变动、交易净收益、债务分列记账。保留最近 200 笔。</p>
    <div className="ledger-scroll"><table className="ledger-table"><thead><tr><th>时间 / 动作</th><th>资金变动</th><th>交易净收益</th><th>债务变动</th></tr></thead>
      <tbody>{[...records].reverse().map((entry) => <tr key={entry.id}>
        <td><small>D{entry.day} · {formatGameTime(entry.atMs)}</small><strong>{entry.pair ? <CurrencyIcon symbol={entry.pair} /> : null}{actions[entry.action]} {entry.pair ?? ''} {entry.side ? entry.side === 'long' ? '多' : '空' : ''}</strong>{entry.price ? <small>{formatPrice(entry.price)} · {entry.reason === 'timeout' ? '到时平仓' : entry.reason === 'settlement' ? '日结平仓' : entry.quantity?.toPrecision(4)}</small> : null}</td>
        <td>{formatYuan(entry.cashDeltaCents)}</td><td className={entry.dailyNetDeltaCents >= 0 ? 'value-positive' : 'value-negative'}>{formatYuan(entry.dailyNetDeltaCents)}</td><td>{formatYuan(entry.debtDeltaCents)}</td>
      </tr>)}</tbody></table></div>
    {records.length === 0 ? <p className="empty-state"><img src={publicAssetUrl('/assets/ui/states/empty-ledger.png')} alt="" aria-hidden="true" width={128} height={96} />尚无记录。第一笔订单会从这里开始。</p> : null}
  </section>;
}
