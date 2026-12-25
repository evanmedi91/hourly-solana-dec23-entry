# Seven Climbers

[![make.fun bounty](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e)

Bounty: https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e

The badge above shows the live make.fun bounty rank and reward for this entry.

## Strategy

Seven Climbers is an hourly Solana trading strategy built around seven
independent checks that must "climb" together before a position is taken:

1. **Trend** — price above its hourly moving-average baseline.
2. **Momentum** — short-term returns positive over recent hourly candles.
3. **Breakout** — price pressing toward recent hourly highs, not fading mid-range.
4. **Volume** — participation expanding versus its recent average.
5. **Volatility** — realized volatility inside a tradable band: enough movement
   to matter, not so much that stops become meaningless.
6. **Liquidity** — sufficient market depth so entries and exits stay clean.
7. **Risk** — position size and stop distance derived from current volatility,
   so a single bad hour cannot dominate the result.

Each climber votes independently. A trade is only considered when a clear
majority of the seven agree, which keeps the strategy out of choppy,
directionless hours and concentrates risk in hours where trend, momentum,
and participation align. When the climbers disagree, the strategy stays
flat — doing nothing is a position.

## Run

The entry point reads a JSON object from stdin and writes its decision as
JSON to stdout:

```bash
echo '{}' | node main.ts
```

No API keys, secrets, or network access are required to run it.

[![make.fun · u-anhtan7d123-hourly-solana-trading-3554cf3e](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/evanmedi91/hourly-solana-dec23-entry/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-3554cf3e/evanmedi91/hourly-solana-dec23-entry/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e?utm_source=github&utm_medium=readme&utm_campaign=u-anhtan7d123-hourly-solana-trading-3554cf3e)
