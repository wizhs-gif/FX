from pathlib import Path
p=Path(r'D:\FX\src\game\types.ts')
s=p.read_text(encoding='utf-8')
s=s.replace('export interface MarketState {\n  prices: Record<CurrencyPair, number>;\n  observedPair: CurrencyPair;\n}', 'export interface MarketState {\n  prices: Record<CurrencyPair, number>;\n  observedPair: CurrencyPair;\n  stepIndex: number;\n}')
p.write_text(s,encoding='utf-8')
p=Path(r'D:\FX\src\game\initialState.ts')
s=p.read_text(encoding='utf-8')
s=s.replace('market: { prices, observedPair: DEFAULT_SELECTED_PAIR },','market: { prices, observedPair: DEFAULT_SELECTED_PAIR, stepIndex: 0 },')
p.write_text(s,encoding='utf-8')
