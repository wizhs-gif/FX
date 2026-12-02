from pathlib import Path
p=Path(r'D:\FX\src\main.tsx')
s=p.read_text(encoding='utf-8')
s=s.replace("import { settleDay } from './game/settlement'", "import { settleDay } from './game/settlement'\nimport type { SettlementSnapshot } from './game/settlement'")
s=s.replace("  const [repayment, setRepayment] = useState('')", "  const [repayment, setRepayment] = useState('')\n  const [settlementSnapshot, setSettlementSnapshot] = useState<SettlementSnapshot | null>(null)")
s=s.replace("  const settlement = state.phase === 'settling' ? settleDay(state).snapshot : null", "  const settlement = settlementSnapshot")
s=s.replace("    {state.phase === 'trading' ? <button className=\"settle-day-button\" type=\"button\" onClick={() => runAction({ type: 'SETTLE_DAY' })}>结束今天</button> : null}", "    {state.phase === 'trading' ? <button className=\"settle-day-button\" type=\"button\" onClick={() => { const result = settleDay(state); setSettlementSnapshot(result.snapshot); runAction({ type: 'SETTLE_DAY' }) }}>结束今天</button> : null}")
s=s.replace("onConfirm={() => { runAction({ type: 'REPAY_DEBT', amountCents: Math.round(Number(repayment || 0) * 100) }); setRepayment(''); runAction({ type: 'ADVANCE_DAY' }) }}", "onConfirm={() => { runAction({ type: 'REPAY_DEBT', amountCents: Math.round(Number(repayment || 0) * 100) }); setRepayment(''); runAction({ type: 'ADVANCE_DAY' }); setSettlementSnapshot(null) }}")
p.write_text(s,encoding='utf-8')
