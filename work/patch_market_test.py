from pathlib import Path
p=Path(r'D:\FX\tests\game\market.test.ts')
s=p.read_text(encoding='utf-8')
needle='  it("treats each 250ms interval as one step", () => {'
insert='  it("does not reuse one directional random move on every interval", () => {\n    const state = createInitialState("random-sequence");\n    const stepped = stepMarket(state, 5_000);\n    const initial = state.market.prices.BTC;\n    const relativeChange = stepped.market.prices.BTC / initial - 1;\n    expect(Math.abs(relativeChange)).toBeLessThan(0.05);\n  });\n\n'
s=s.replace(needle,insert+needle)
p.write_text(s,encoding='utf-8')
