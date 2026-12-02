export type AccountSnapshot = {
  equity: string;
  available: string;
  margin: string;
  debt: string;
  leverage: string;
  netWorth: string;
  dailyNet: string;
};

export type AccountRiskSnapshot = {
  marginRatio?: string;
  liquidationPrice?: string;
  status?: string;
  tone?: 'safe' | 'warning' | 'danger';
};

type AccountPanelProps = {
  account?: Partial<AccountSnapshot>;
  risk?: AccountRiskSnapshot;
};

const defaults: AccountSnapshot = {
  equity: '¥ 18,420',
  available: '¥ 12,860',
  margin: '¥ 5,560',
  debt: '¥ 0',
  leverage: '500×',
  netWorth: '¥ 0',
  dailyNet: '¥ 0',
};

const defaultRisk: Required<AccountRiskSnapshot> = {
  marginRatio: '—',
  liquidationPrice: '—',
  status: '安全',
  tone: 'safe',
};

export function AccountPanel({ account, risk }: AccountPanelProps) {
  const data = { ...defaults, ...account };
  const riskData = { ...defaultRisk, ...risk };

  return (
    <section className="game-card account-card">
      <div className="card-heading">
        <div><small className="eyebrow">ACCOUNT STATUS</small><h2>账户概览</h2></div>
        <a href="#transaction-log">明细 ↓</a>
      </div>
      <div className="account-hero">
        <small>净身家 · 账户权益减债务</small>
        <strong>{data.netWorth}</strong>
        <em>今日已实现 {data.dailyNet}</em>
      </div>
      <div className="account-rows">
        <div><span>账户权益</span><b>{data.equity}</b></div>
        <div><span>可用资金</span><b>{data.available}</b></div>
        <div><span>已用保证金</span><b>{data.margin}</b></div>
        <div><span>未偿债务</span><b>{data.debt}</b></div>
      </div>
      <div className="leverage-chip"><span>当前杠杆</span><b>{data.leverage}</b><em>{riskData.status}</em></div>
      <div className={`risk-summary risk-summary--${riskData.tone}`}>
        <div className="risk-summary__heading"><span>强平风险</span><b>{riskData.status}</b></div>
        <div className="risk-summary__grid">
          <span>保证金率<strong>{riskData.marginRatio}</strong></span>
          <span>预估强平价<strong>{riskData.liquidationPrice}</strong></span>
        </div>
      </div>
    </section>
  );
}
