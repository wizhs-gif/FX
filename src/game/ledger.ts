import type { GameState, TradeRecord } from './types';

/** Keep accounting changes inspectable without altering any balance. */
export function recordTransaction(
  before: GameState,
  after: GameState,
  action: TradeRecord['action'],
  details: Partial<TradeRecord> = {},
): GameState {
  const position = after.position ?? before.position;
  const previous = before.tradeLog ?? [];
  const record: TradeRecord = {
    id: (previous.at(-1)?.id ?? 0) + 1,
    day: before.day,
    atMs: after.simulationTimeMs ?? 0,
    action,
    ...(position ? { pair: position.pair, side: position.side, quantity: position.quantity, marginCents: position.marginCents, price: after.market.prices[position.pair] } : {}),
    cashDeltaCents: after.cashCents - before.cashCents,
    dailyNetDeltaCents: after.dailyNetCents - before.dailyNetCents,
    debtDeltaCents: after.debt.principalCents + after.debt.unpaidInterestCents - before.debt.principalCents - before.debt.unpaidInterestCents,
    ...details,
  };
  return { ...after, tradeLog: [...previous, record].slice(-200) };
}
