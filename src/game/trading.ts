import {
  LIQUIDATION_EQUITY_RATIO,
  OPEN_CLOSE_FEE_RATE,
} from "./config";
import type { Cents, GameState, Position, PositionSide } from "./types";
import { recordTransaction } from './ledger';

export interface OpenPositionInput {
  side: PositionSide;
  marginCents: Cents;
  leverage: number;
}

type OpenPositionArgument = OpenPositionInput | PositionSide | Cents;
type AddPositionArgument = Cents | { marginCents: Cents };

function getCurrentPrice(state: GameState, pair: Position["pair"]): number {
  const price = state.market.prices[pair];
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`invalid market price for ${pair}`);
  }
  return price;
}

function assertValidMargin(marginCents: Cents): void {
  if (!Number.isInteger(marginCents) || marginCents <= 0) {
    throw new Error("margin must be a positive integer number of cents");
  }
}

function assertValidLeverage(state: GameState, leverage: number): void {
  if (!Number.isFinite(leverage) || !state.leverageOptions.includes(leverage)) {
    throw new Error(`leverage ${leverage} is unavailable`);
  }
}

function getOpeningFeeCents(marginCents: Cents, leverage: number): Cents {
  return Math.round(marginCents * leverage * OPEN_CLOSE_FEE_RATE);
}

function getQuantity(marginCents: Cents, leverage: number, price: number): number {
  return (marginCents * leverage) / (price * 100);
}

function getNotionalCents(quantity: number, price: number): Cents {
  return Math.round(quantity * price * 100);
}

function normalizeOpenInput(
  first: OpenPositionArgument,
  second?: Cents | number,
  third?: number | PositionSide,
): OpenPositionInput {
  if (typeof first === "object") {
    return first;
  }

  if (typeof first === "string") {
    if (typeof second !== "number" || typeof third !== "number") {
      throw new Error("open position requires side, margin, and leverage");
    }
    return { side: first, marginCents: second, leverage: third };
  }

  if (typeof second !== "number" || typeof third !== "string") {
    throw new Error("open position requires margin, leverage, and side");
  }
  return { side: third, marginCents: first, leverage: second };
}

export function openPosition(
  state: GameState,
  input: OpenPositionInput,
): GameState;
export function openPosition(
  state: GameState,
  side: PositionSide,
  marginCents: Cents,
  leverage: number,
): GameState;
export function openPosition(
  state: GameState,
  marginCents: Cents,
  leverage: number,
  side: PositionSide,
): GameState;
export function openPosition(
  state: GameState,
  first: OpenPositionArgument,
  second?: Cents | number,
  third?: number | PositionSide,
): GameState {
  if (state.position !== null) {
    throw new Error("single position constraint: close the existing position first");
  }

  const { side, marginCents, leverage } = normalizeOpenInput(first, second, third);
  if (state.phase !== 'trading') throw new Error('当前阶段不能开仓');
  if (side !== 'long' && side !== 'short') throw new Error('请选择有效的交易方向');
  assertValidMargin(marginCents);
  assertValidLeverage(state, leverage);

  const pair = state.selectedPair;
  const entryPrice = getCurrentPrice(state, pair);
  const openingFeeCents = getOpeningFeeCents(marginCents, leverage);
  const requiredCashCents = marginCents + openingFeeCents;

  if (state.cashCents < requiredCashCents) {
    throw new Error("insufficient available cash for margin and opening fee");
  }

  const quantity = getQuantity(marginCents, leverage, entryPrice);
  const position: Position = {
    pair,
    side,
    entryPrice,
    quantity,
    leverage,
    marginCents,
    unrealizedPnlCents: 0,
  };

  return recordTransaction(state, {
    ...state,
    cashCents: state.cashCents - requiredCashCents,
    position,
    dailyNetCents: state.dailyNetCents - openingFeeCents,
  }, 'open');
}

export function addToPosition(
  state: GameState,
  marginCents: Cents,
): GameState;
export function addToPosition(
  state: GameState,
  input: { marginCents: Cents },
): GameState;
export function addToPosition(
  state: GameState,
  input: AddPositionArgument,
): GameState {
  const position = state.position;
  if (state.phase !== 'trading') throw new Error('当前阶段不能加仓');
  if (state.challenge?.status === "active") {
    throw new Error("challenge does not allow adding to a position");
  }
  if (position === null) {
    throw new Error("cannot add to a position when no position is open");
  }

  const marginCents = typeof input === "number" ? input : input.marginCents;
  assertValidMargin(marginCents);

  const price = getCurrentPrice(state, position.pair);
  const addedQuantity = getQuantity(marginCents, position.leverage, price);
  const addedNotionalCents = getNotionalCents(addedQuantity, price);
  const openingFeeCents = Math.round(addedNotionalCents * OPEN_CLOSE_FEE_RATE);
  const requiredCashCents = marginCents + openingFeeCents;

  if (state.cashCents < requiredCashCents) {
    throw new Error("insufficient available cash for additional margin and fee");
  }

  const totalQuantity = position.quantity + addedQuantity;
  const totalMarginCents = position.marginCents + marginCents;
  const weightedEntryPrice =
    (position.entryPrice * position.quantity + price * addedQuantity) / totalQuantity;
  const updatedPosition: Position = {
    ...position,
    entryPrice: weightedEntryPrice,
    quantity: totalQuantity,
    marginCents: totalMarginCents,
    unrealizedPnlCents: 0,
  };
  updatedPosition.unrealizedPnlCents = getUnrealizedPnlCents(updatedPosition, price);

  return recordTransaction(state, {
    ...state,
    cashCents: state.cashCents - requiredCashCents,
    position: updatedPosition,
    dailyNetCents: state.dailyNetCents - openingFeeCents,
  }, 'add', { quantity: addedQuantity, marginCents });
}

export function getUnrealizedPnlCents(
  position: Position,
  currentPrice: number,
): Cents {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
    throw new Error("current price must be positive");
  }

  const direction = position.side === "long" ? 1 : -1;
  return Math.round(
    direction * (currentPrice - position.entryPrice) * position.quantity * 100,
  );
}

export function closePosition(state: GameState, reason = "manual"): GameState {
  const position = state.position;
  if (position === null) {
    throw new Error("cannot close a position when no position is open");
  }

  const currentPrice = getCurrentPrice(state, position.pair);
  const rawPnlCents = getUnrealizedPnlCents(position, currentPrice);
  const realizedPnlCents = Math.max(-position.marginCents, rawPnlCents);
  const closeNotionalCents = getNotionalCents(position.quantity, currentPrice);
  const closingFeeCents = Math.round(closeNotionalCents * OPEN_CLOSE_FEE_RATE);
  const recoveredCents = Math.max(
    0,
    position.marginCents + realizedPnlCents - closingFeeCents,
  );

  return recordTransaction(state, {
    ...state,
    cashCents: state.cashCents + recoveredCents,
    position: null,
    dailyNetCents: state.dailyNetCents + recoveredCents - position.marginCents,
  }, reason === 'liquidation' ? 'liquidation' : 'close', { reason });
}

export function shouldLiquidate(
  position: Position,
  currentPrice: number,
): boolean {
  const equityCents =
    position.marginCents + getUnrealizedPnlCents(position, currentPrice);
  return equityCents <= position.marginCents * LIQUIDATION_EQUITY_RATIO;
}



