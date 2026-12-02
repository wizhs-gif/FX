from pathlib import Path
p=Path(r'D:\FX\src\main.tsx')
s=p.read_text(encoding='utf-8')
s=s.replace("      dailyProgress={goal.ratio * 100}\n      fxRecommendation=", "      dailyProgress={goal.ratio * 100}\n      challengeAvailable={canStartChallenge(state)}\n      challengeActive={challengeActive}\n      onStartChallenge={() => runAction({ type: 'START_CHALLENGE', side: 'long', startedAtMs: clockMs })}\n      onCloseChallenge={() => runAction({ type: 'CLOSE_CHALLENGE', nowMs: clockMs })}\n      fxRecommendation=")
p.write_text(s,encoding='utf-8')
