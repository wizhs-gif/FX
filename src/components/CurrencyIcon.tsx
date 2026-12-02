import type { CurrencyPair } from '../game/types';
import { getAssetPath, type AssetKey } from '../assets/manifest';

const CURRENCY_ASSETS = {
  BTC: 'currency.btc', ETH: 'currency.eth', SOL: 'currency.sol',
  DOGE: 'currency.doge', SHIB: 'currency.shib', PEPE: 'currency.pepe',
} as const satisfies Record<CurrencyPair, AssetKey>;

/** Adjacent text supplies the name; the icon is decorative. */
export function CurrencyIcon({ symbol }: { symbol: string }) {
  const pair = symbol.split('/')[0].toUpperCase();
  if (!Object.hasOwn(CURRENCY_ASSETS, pair)) return null;
  return <img className="currency-icon" data-currency={pair}
    src={getAssetPath(CURRENCY_ASSETS[pair as CurrencyPair])}
    width={32} height={32} alt="" aria-hidden="true" draggable={false} />;
}
