# Seven Climbers

[![make.fun](https://img.shields.io/badge/make.fun-u--anhtan7d123--hourly--solana--trading--3554cf3e-blue)](https://make.fun)

Competition slug: `u-anhtan7d123-hourly-solana-trading-3554cf3e`

An hourly SOL/USDC trading bot for the make.fun hourly Solana competition
(deadline 27 Dec, 07:00). It is a single dependency-free file, `main.ts`,
written in plain JavaScript (no TypeScript-only syntax), so it runs under
Node with type stripping, tsx, or Bun.

## Strategy

**Entry — the seven climbers.** Buy with **18% of available cash** when all
of these hold on the hourly candles:

- the last **7 candles are green** (close above open), one after another;
- those candles make **higher highs** (each high above the previous high);
- the **EMA50 is rising** and price is above it;
- **RSI(14) is below 70**, so the climb is strong but not yet exhausted;
- a **volatility guard** passes: ATR(14), the last candle's range, recent
  return volatility, and the last hourly move are all below extreme
  thresholds, so the bot does not chase a blow-off spike.

**Exit — sell the whole position** when any of these triggers:

- **two large red candles** in a row (body at least 1.2% and at least
  1.5x the recent average body);
- **RSI(14) above 80**;
- **stop-loss at -4.5%** from the entry price;
- **take-profit at +10%** from the entry price.

The bot never pyramids: while a position is open it only holds or exits.

## Interface

The bot reads one JSON document from stdin and writes one JSON document to
stdout. Input parsing is tolerant: candles may be objects
(`{open, high, low, close}` or `{o, h, l, c}`), OHLCV arrays, or a bare list
of closes, nested under keys such as `candles`, `ohlcv`, `history`, or
`data`. Cash is read from `cash`/`usdc`/`availableCash` (or portfolio /
account / balances equivalents), and an open position from `positions`,
`holdings`, `position`, or `solBalance`, including its entry price when
available. Empty or invalid input safely produces no orders.

Example input:

```json
{
  "cash": 10000,
  "candles": [
    {"timestamp": 1700000000, "open": 100, "high": 101, "low": 99, "close": 100.5}
  ],
  "positions": []
}
```

Example output (buy `amount`/`notional`/`amountUsd` are USDC spent, 18% of
cash; `quantity` is the estimated SOL received):

```json
{"orders":[{"symbol":"SOL/USDC","side":"buy","type":"market","amount":1800,"notional":1800,"amountUsd":1800,"quoteAmount":1800,"quantity":16.455,"percentOfCash":18,"reason":"Seven Climbers entry: 7 green candles, higher highs, EMA50 rising, RSI 66.7 < 70"}]}
```

A sell order closes the position: `quantity`/`amount` are SOL sold,
`notional`/`amountUsd` their USDC value, with `percentOfPosition: 100`,
`closePosition: true`, and `reduceOnly: true`. When nothing triggers, the
output is `{"orders":[]}`.

## Run

```bash
echo '{"cash":10000,"candles":[...]}' | node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
