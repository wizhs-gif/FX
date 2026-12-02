import { CurrencyIcon } from './CurrencyIcon';
import { UiIcon } from './UiIcon';

export type Quote = { symbol: string; label: string; price: string; change: string; direction?: 'up' | 'down' | 'flat' };
type MarketTickerProps = { quotes: Quote[]; selectedSymbol: string; onSelectSymbol: (symbol: string) => void };
export function MarketTicker({ quotes, selectedSymbol, onSelectSymbol }: MarketTickerProps) {
  return <section className="market-ticker" aria-label="六币种行情">{quotes.map((quote) => <button key={quote.symbol} className={'ticker-card ' + (quote.symbol === selectedSymbol ? 'is-selected' : '')} type="button" onClick={() => onSelectSymbol(quote.symbol)} aria-pressed={quote.symbol === selectedSymbol}><span className="ticker-card__top"><span className="ticker-card__identity"><CurrencyIcon symbol={quote.symbol} /><span><b>{quote.symbol}</b><small>{quote.label}</small></span></span><em className={'trend trend--' + (quote.direction ?? 'flat')}>{quote.direction === 'flat' ? '→' : <UiIcon name={quote.direction === 'up' ? 'caretUp' : 'caretDown'} />}</em></span><span className="ticker-card__bottom"><strong>{quote.price}</strong><em className={'quote-change quote-change--' + (quote.direction ?? 'flat')}>{quote.change}</em></span></button>)}</section>;
}

