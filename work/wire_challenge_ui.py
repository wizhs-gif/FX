from pathlib import Path
p=Path(r'D:\FX\src\components\UiShell.tsx')
s=p.read_text(encoding='utf-8')
s=s.replace("  fxRecommendation?: string;", "  fxRecommendation?: string;\n  challengeAvailable?: boolean;\n  challengeActive?: boolean;\n  onStartChallenge?: () => void;\n  onCloseChallenge?: () => void;")
s=s.replace("  fxRecommendation,\n}: UiShellProps)", "  fxRecommendation,\n  challengeAvailable = false,\n  challengeActive = false,\n  onStartChallenge,\n  onCloseChallenge,\n}: UiShellProps)")
s=s.replace("          <TradingPanel\n", "          <TradingPanel\n")
needle="          />\n        </section>\n        <aside className=\"terminal-right\">"
replacement="          />\n          {challengeAvailable && !challengeActive ? <button className=\"challenge-button\" type=\"button\" onClick={onStartChallenge}>最后一搏 · 1000x</button> : null}\n          {challengeActive ? <button className=\"challenge-button challenge-button--active\" type=\"button\" onClick={onCloseChallenge}>结束 1000x 挑战</button> : null}\n        </section>\n        <aside className=\"terminal-right\">"
s=s.replace(needle,replacement)
p.write_text(s,encoding='utf-8')
