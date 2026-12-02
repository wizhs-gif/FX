from pathlib import Path
p=Path(r'D:\FX\src\game\character.ts')
s=p.read_text(encoding='utf-8').replace('  createdAtMs: number;\n  accepted:', '  createdAtMs: number;\n  referencePrice?: number;\n  accepted:')
p.write_text(s,encoding='utf-8')
p=Path(r'D:\FX\src\game\eventData.ts')
s=p.read_text(encoding='utf-8')
repl={'EURUSD':'BTC','USDJPY':'ETH','GBPUSD':'DOGE','USDCAD':'SOL','USDCHF':'PEPE'}
for a,b in repl.items(): s=s.replace('"'+a+'"','"'+b+'"')
p.write_text(s,encoding='utf-8')
