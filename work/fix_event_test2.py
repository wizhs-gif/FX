from pathlib import Path
p=Path(r'D:\FX\tests\game\events.test.ts'); s=p.read_text(encoding='utf-8'); s=s.replace('["EURUSD", "USDJPY", "GBPUSD", "AUDUSD", "USDCAD", "USDCHF"]','["BTC", "ETH", "SOL", "DOGE", "SHIB", "PEPE"]'); p.write_text(s,encoding='utf-8')
