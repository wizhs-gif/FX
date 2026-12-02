import type { CurrencyPair } from "./types";

export type EventId = `E${string}`;
export type EventTargetPair = CurrencyPair | "all";

export type EventEffect =
  | { type: "rise"; magnitude: number }
  | { type: "fall"; magnitude: number }
  | { type: "volatility"; magnitude: number }
  | { type: "reversal"; magnitude: number }
  | { type: "pause"; magnitude: number }
  | { type: "signal"; direction: "long" | "short"; magnitude: number }
  | { type: "feeDiscount"; magnitude: number }
  | { type: "challengeInvite"; magnitude: number };

export interface EventDefinition {
  id: EventId;
  title: string;
  message: string;
  soundKey: string;
  targetPair: EventTargetPair;
  effect: EventEffect;
  weight: number;
  minDay: number;
  durationMs: number;
  cooldownMs: number;
  extreme: boolean;
  priceImpact: boolean;
  /** Flat fields mirror the editable event table for callers that do not need the effect union. */
  readonly effectType?: EventEffect["type"];
  readonly intensity?: number;
  readonly pair?: EventTargetPair;
  /** Events with this flag do not reset the calm-period timer. */
  resetsPriceImpactTimer: boolean;
}

const rise = (magnitude: number): EventEffect => ({ type: "rise", magnitude });
const fall = (magnitude: number): EventEffect => ({ type: "fall", magnitude });
const volatility = (magnitude: number): EventEffect => ({ type: "volatility", magnitude });
const reversal = (magnitude: number): EventEffect => ({ type: "reversal", magnitude });

/** Editable content table for all market events. */
const BASE_EVENT_DEFINITIONS: readonly EventDefinition[] = [
  { id: "E01", title: "比特币现货买盘涌入", message: "BTC 现货买单集中入场，短线价格走强。", soundKey: "news-positive", targetPair: "BTC", effect: rise(0.004), weight: 10, minDay: 1, durationMs: 6000, cooldownMs: 30000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E02", title: "以太坊大额转入交易所", message: "ETH 大额转入交易所，卖压增加。", soundKey: "news-negative", targetPair: "ETH", effect: fall(0.004), weight: 10, minDay: 1, durationMs: 6000, cooldownMs: 30000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E03", title: "狗狗币社区热度上升", message: "DOGE 社区讨论升温，短线买盘活跃。", soundKey: "policy", targetPair: "DOGE", effect: rise(0.005), weight: 8, minDay: 1, durationMs: 7000, cooldownMs: 35000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E04", title: "加密市场资金流入", message: "风险偏好回升，六个币种同步获得买盘。", soundKey: "risk-on", targetPair: "all", effect: rise(0.0025), weight: 8, minDay: 1, durationMs: 6000, cooldownMs: 30000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E05", title: "避险资金流入", message: "加密市场资金避险，六个币种波动放大。", soundKey: "risk-off", targetPair: "all", effect: volatility(1.8), weight: 8, minDay: 1, durationMs: 7000, cooldownMs: 35000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E06", title: "流动性变薄", message: "盘口变薄，短线波动开始放大。", soundKey: "liquidity", targetPair: "all", effect: volatility(2.2), weight: 7, minDay: 1, durationMs: 5000, cooldownMs: 30000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E07", title: "以太坊协议突发消息", message: "ETH 协议突发消息，价格先受压后反弹。", soundKey: "extreme-policy", targetPair: "ETH", effect: reversal(0.018), weight: 2, minDay: 2, durationMs: 9000, cooldownMs: 70000, extreme: true, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E08", title: "技术位突破", message: "关键技术位被突破，趋势动能增强。", soundKey: "breakout", targetPair: "DOGE", effect: rise(0.007), weight: 6, minDay: 2, durationMs: 7000, cooldownMs: 40000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E09", title: "稳定币避险回流", message: "资金回流稳定币，六个币种短线承压。", soundKey: "dollar-flow", targetPair: "all", effect: fall(0.003), weight: 7, minDay: 2, durationMs: 7000, cooldownMs: 35000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E10", title: "Solana 网络拥堵", message: "Solana 网络拥堵，加元受到快速影响。", soundKey: "commodity-shock", targetPair: "SOL", effect: fall(0.008), weight: 5, minDay: 3, durationMs: 8000, cooldownMs: 45000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E11", title: "闪电行情", message: "突发消息触发闪电波动，盘口瞬间失真。", soundKey: "flash-crash", targetPair: "all", effect: volatility(3.5), weight: 1, minDay: 3, durationMs: 7000, cooldownMs: 90000, extreme: true, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E12", title: "PEPE 巨鲸调仓", message: "PEPE 巨鲸集中调仓，价格先跌后反弹。", soundKey: "central-bank", targetPair: "PEPE", effect: reversal(0.006), weight: 5, minDay: 3, durationMs: 8000, cooldownMs: 45000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E13", title: "交易所短暂停牌", message: "交易所短暂停牌，相关报价暂时冻结。", soundKey: "halt", targetPair: "all", effect: { type: "pause", magnitude: 1 }, weight: 4, minDay: 2, durationMs: 4000, cooldownMs: 60000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E14", title: "反转信号出现", message: "动能背离，反转信号正在形成。", soundKey: "signal", targetPair: "BTC", effect: { type: "signal", direction: "short", magnitude: 0.7 }, weight: 6, minDay: 2, durationMs: 5000, cooldownMs: 35000, extreme: false, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E15", title: "黑天鹅冲击", message: "黑天鹅消息席卷市场，多个币种剧烈跳动。", soundKey: "black-swan", targetPair: "all", effect: fall(0.02), weight: 1, minDay: 4, durationMs: 10000, cooldownMs: 120000, extreme: true, priceImpact: true, resetsPriceImpactTimer: true },
  { id: "E16", title: "久留美的观察建议", message: "久留美提醒：关注币种建议会定时更新，采纳只切换观察。", soundKey: "kurumi-advice", targetPair: "BTC", effect: { type: "signal", direction: "long", magnitude: 0.55 }, weight: 7, minDay: 1, durationMs: 2000, cooldownMs: 25000, extreme: false, priceImpact: false, resetsPriceImpactTimer: false },
  { id: "E17", title: "盘口深度观察", message: "盘口深度出现变化，留意后续成交量。", soundKey: "discount", targetPair: "all", effect: { type: "signal", direction: "long", magnitude: 0 }, weight: 5, minDay: 1, durationMs: 5000, cooldownMs: 45000, extreme: false, priceImpact: false, resetsPriceImpactTimer: false },
  { id: "E18", title: "1000x 挑战邀请", message: "久留美发来挑战邀请，今天要试试极限吗？", soundKey: "challenge-invite", targetPair: "all", effect: { type: "challengeInvite", magnitude: 1 }, weight: 3, minDay: 1, durationMs: 3000, cooldownMs: 90000, extreme: false, priceImpact: false, resetsPriceImpactTimer: false },
] as const;

export const EVENT_DEFINITIONS: readonly EventDefinition[] = BASE_EVENT_DEFINITIONS.map((event) => ({
  ...event,
  effectType: event.effect.type,
  intensity: event.effect.magnitude,
  pair: event.targetPair,
}));

export const EVENT_DATA = EVENT_DEFINITIONS;


