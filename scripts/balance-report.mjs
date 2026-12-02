import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';

// Uses the project's existing Vite TypeScript loader; no simulation-only
// economy or additional runtime dependency is introduced.
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
try {
  const { runBalanceSuite, BALANCE_SEEDS, SMOOTHER_TARGET_CANDIDATE_CENTS } = await server.ssrLoadModule('/src/game/balance.ts');
  const { TARGET_CURVE_CENTS } = await server.ssrLoadModule('/src/game/config.ts');
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const range = (values) => [Math.min(...values), Math.max(...values)];
  function createReport(targetCurveCents) {
    const suite = runBalanceSuite({ targetCurveCents });
    return {
    schemaVersion: 1,
    sample: { seeds: BALANCE_SEEDS, maxDays: 20, dayDurationMs: 120_000, marketTickMs: 250, observationMs: 2_000, repaymentCents: 0, targetCurveCents },
    groups: suite.map((group) => ({
      strategy: group.strategy,
      summary: {
        runs: group.runs.length,
        totalSettledDays: group.totalSettledDays,
        survivedDaysMean: mean(group.runs.map((run) => run.survivedDays)),
        survivedDaysRange: range(group.runs.map((run) => run.survivedDays)),
        targetHits: group.runs.reduce((sum, run) => sum + run.days.filter((day) => day.targetHit).length, 0),
        targetHitRate: group.targetHitRate,
        cashMeanCents: mean(group.runs.map((run) => run.finalState.cashCents)),
        debtMeanCents: mean(group.runs.map((run) => run.days.at(-1).debtCents)),
        netWorthMeanCents: mean(group.runs.map((run) => run.days.at(-1).netWorthCents)),
        netWorthRangeCents: range(group.runs.map((run) => run.days.at(-1).netWorthCents)),
        feesMeanCents: group.totalFeesCents / group.runs.length,
        ordinaryClosedTrades: group.runs.reduce((sum, run) => sum + run.ordinaryClosedTrades, 0),
        ordinaryLiquidations: group.runs.reduce((sum, run) => sum + run.ordinaryLiquidations, 0),
        failureCounts: Object.fromEntries(['insolvent', 'credit-default', 'trading-funds-exhausted'].map((reason) => [reason, group.runs.filter((run) => run.failureReason === reason).length])),
        dayLimitStops: group.runs.filter((run) => run.stopReason === 'day-limit').length,
        decisions: Object.fromEntries(['daily-target', 'daily-loss-limit', 'window-ended'].map((reason) => [reason, group.runs.reduce((sum, run) => sum + run.days.filter((day) => day.decisionStop === reason).length, 0)])),
        challengeCount: group.runs.reduce((sum, run) => sum + run.challenges.length, 0),
        challengeWins: group.runs.reduce((sum, run) => sum + run.challenges.filter((challenge) => challenge.pnlCents > 0).length, 0),
        challengePnlCents: group.runs.reduce((sum, run) => sum + run.challenges.reduce((total, challenge) => total + challenge.pnlCents, 0), 0),
        challengeLiquidations: group.runs.reduce((sum, run) => sum + run.challenges.filter((challenge) => challenge.reason === 'liquidation').length, 0),
        challengeElapsedRangeMs: group.strategy === 'daily-challenge' ? range(group.runs.flatMap((run) => run.challenges.map((challenge) => challenge.elapsedMs))) : null,
        invariantViolations: group.runs.flatMap((run) => run.invariantViolations),
      },
      runs: group.runs.map(({ finalState, ...run }) => run),
    })),
    };
  }
  // Frozen original curve keeps the before/after comparison reproducible even
  // if the candidate is later adopted in the real game configuration.
  const baselineCurve = [120_000, 150_000, 180_000, 240_000, 300_000, 420_000, 600_000];
  const report = { baseline: createReport(baselineCurve), candidate: createReport(SMOOTHER_TARGET_CANDIDATE_CENTS), currentGameTargetCurveCents: TARGET_CURVE_CENTS };
  await writeFile(new URL('../docs/数值平衡样本.json', import.meta.url), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(Object.fromEntries(['baseline', 'candidate'].map((name) => [name, report[name].groups.map(({ strategy, summary }) => ({ strategy, ...summary }))])), null, 2));
} finally {
  await server.close();
}
