// Seven Climbers — hourly SOL/USDC trading bot for make.fun.
// Plain JavaScript in a .ts file: no dependencies, no TypeScript-only syntax.
// Reads one JSON document from stdin and writes {"orders":[...]} to stdout.
// Input parsing is deliberately tolerant about field names and nesting.

function isObject(value) {
  return value !== null && typeof value === 'object';
}

function num(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value === 'string') {
    const cleaned = value.replace(/,/g, '').replace(/[^0-9.+-]/g, '');
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }
  return NaN;
}

function pickNumber(obj, keys) {
  if (!isObject(obj)) return NaN;
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      const value = num(obj[key]);
      if (Number.isFinite(value)) return value;
    }
  }
  return NaN;
}

function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function normalizeCandle(raw) {
  let timestamp = 0;
  let open = NaN;
  let high = NaN;
  let low = NaN;
  let close = NaN;

  if (Array.isArray(raw)) {
    if (raw.length >= 6) {
      // [timestamp, open, high, low, close, volume, ...]
      timestamp = num(raw[0]);
      open = num(raw[1]);
      high = num(raw[2]);
      low = num(raw[3]);
      close = num(raw[4]);
    } else if (raw.length === 5) {
      const first = num(raw[0]);
      if (first > 1e9) {
        // [timestamp, open, high, low, close]
        timestamp = first;
        open = num(raw[1]);
        high = num(raw[2]);
        low = num(raw[3]);
        close = num(raw[4]);
      } else {
        // [open, high, low, close, volume]
        open = num(raw[0]);
        high = num(raw[1]);
        low = num(raw[2]);
        close = num(raw[3]);
      }
    } else if (raw.length === 4) {
      open = num(raw[0]);
      high = num(raw[1]);
      low = num(raw[2]);
      close = num(raw[3]);
    }
  } else if (isObject(raw)) {
    timestamp = pickNumber(raw, ['timestamp', 'time', 't', 'date', 'openTime', 'startTime']);
    open = pickNumber(raw, ['open', 'o', 'Open', 'openPrice']);
    high = pickNumber(raw, ['high', 'h', 'High', 'highPrice']);
    low = pickNumber(raw, ['low', 'l', 'Low', 'lowPrice']);
    close = pickNumber(raw, ['close', 'c', 'Close', 'closePrice', 'price', 'last']);
    if (!(open > 0) && close > 0) open = close;
  }

  if (!(open > 0) || !(close > 0)) return null;
  if (!(high > 0)) high = Math.max(open, close);
  if (!(low > 0)) low = Math.min(open, close);
  high = Math.max(high, open, close);
  low = Math.min(low, open, close);
  return {
    timestamp: Number.isFinite(timestamp) ? timestamp : 0,
    open,
    high,
    low,
    close,
  };
}

function asCandles(value, hint) {
  if (!Array.isArray(value) || value.length < 3) return null;

  const mapped = value.map(normalizeCandle).filter(Boolean);
  if (mapped.length >= 3 && mapped.length >= value.length * 0.6) return mapped;

  // A bare list of closes/prices: synthesize candles from consecutive closes.
  const key = String(hint || '').toLowerCase();
  if (value.length >= 8 && /price|close|candle|history|data|series/.test(key)) {
    const closes = value.map(num).filter((v) => v > 0);
    if (closes.length >= 8 && closes.length >= value.length * 0.8) {
      return closes.map((close, i) => {
        const open = i === 0 ? close : closes[i - 1];
        return {
          timestamp: 0,
          open,
          high: Math.max(open, close),
          low: Math.min(open, close),
          close,
        };
      });
    }
  }
  return null;
}

function findCandles(value, depth, hint) {
  if (depth > 5 || value === null || value === undefined) return null;

  if (Array.isArray(value)) {
    const direct = asCandles(value, hint);
    if (direct) return direct;
    for (const item of value) {
      const found = findCandles(item, depth + 1, hint);
      if (found) return found;
    }
    return null;
  }

  if (isObject(value)) {
    const preferred = [
      'candles', 'ohlcv', 'ohlc', 'bars', 'klines', 'history',
      'priceHistory', 'prices', 'closes', 'marketData', 'data',
      'SOL/USDC', 'SOL', 'solana', 'market', 'markets', 'symbols',
    ];
    for (const key of preferred) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        const found = findCandles(value[key], depth + 1, key);
        if (found) return found;
      }
    }
    const skip = new Set(['positions', 'holdings', 'orders', 'balances', 'assets']);
    for (const [key, child] of Object.entries(value)) {
      if (preferred.includes(key) || skip.has(key)) continue;
      const found = findCandles(child, depth + 1, key);
      if (found) return found;
    }
  }
  return null;
}

function scopesOf(input) {
  if (!isObject(input)) return [];
  const scopes = [input];
  for (const key of ['portfolio', 'account', 'wallet', 'state']) {
    if (isObject(input[key])) scopes.push(input[key]);
  }
  return scopes;
}

function extractCash(input) {
  const cashKeys = [
    'cash', 'cashUsd', 'cashUSD', 'availableCash', 'usdc', 'USDC',
    'usd', 'USD', 'quoteBalance', 'buyingPower', 'available', 'free',
    'cashBalance', 'usdcBalance',
  ];
  for (const scope of scopesOf(input)) {
    for (const key of cashKeys) {
      const raw = scope[key];
      const direct = num(raw);
      if (Number.isFinite(direct)) return direct;
      if (isObject(raw)) {
        const nested = pickNumber(raw, ['USDC', 'usdc', 'USD', 'usd', 'amount', 'balance', 'available', 'free']);
        if (Number.isFinite(nested)) return nested;
      }
    }
    const balanceNumber = num(scope.balance);
    if (Number.isFinite(balanceNumber)) return balanceNumber;
    if (Array.isArray(scope.balances)) {
      for (const entry of scope.balances) {
        if (!isObject(entry)) continue;
        const asset = String(entry.asset || entry.symbol || entry.currency || '').toUpperCase();
        if (asset === 'USDC' || asset === 'USD' || asset === 'USDT') {
          const value = pickNumber(entry, ['free', 'available', 'balance', 'amount', 'quantity']);
          if (Number.isFinite(value)) return value;
        }
      }
    } else if (isObject(scope.balances)) {
      const value = pickNumber(scope.balances, ['USDC', 'usdc', 'USD', 'usd', 'cash']);
      if (Number.isFinite(value)) return value;
    }
  }
  // Fall back to total equity, then to a neutral simulation default.
  for (const scope of scopesOf(input)) {
    const equity = pickNumber(scope, [
      'equity', 'totalValue', 'portfolioValue', 'netAssetValue', 'nav', 'totalBalance',
    ]);
    if (Number.isFinite(equity) && equity > 0) return equity;
  }
  return 1000;
}

function positionFromValue(value, price) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { quantity: value, entryPrice: 0, pnlPercent: NaN };
  }
  if (!isObject(value)) return null;
  let quantity = pickNumber(value, [
    'quantity', 'qty', 'size', 'units', 'baseAmount', 'amount', 'balance', 'shares',
  ]);
  const valueUsd = pickNumber(value, ['valueUsd', 'valueUSD', 'marketValue', 'value', 'notional']);
  if (!(quantity > 0) && valueUsd > 0 && price > 0) quantity = valueUsd / price;
  let entryPrice = pickNumber(value, [
    'entryPrice', 'averagePrice', 'avgPrice', 'averageEntryPrice',
    'entry', 'buyPrice', 'costBasisPerUnit', 'costBasis',
  ]);
  // A total cost basis is much larger than one unit's price; convert it.
  if (entryPrice > 0 && price > 0 && quantity > 1 && entryPrice > price * 10) {
    entryPrice = entryPrice / quantity;
  }
  const pnlPercent = pickNumber(value, [
    'pnlPercent', 'pnlPct', 'unrealizedPnlPercent', 'returnPercent', 'pnl_percent',
  ]);
  return {
    quantity: Number.isFinite(quantity) ? quantity : 0,
    entryPrice: Number.isFinite(entryPrice) ? entryPrice : 0,
    pnlPercent,
  };
}

function extractPosition(input, price) {
  for (const scope of scopesOf(input)) {
    for (const key of ['positions', 'holdings', 'assets']) {
      const container = scope[key];
      if (Array.isArray(container)) {
        for (const entry of container) {
          if (!isObject(entry)) continue;
          const label = String(entry.symbol || entry.asset || entry.currency || entry.name || '').toUpperCase();
          if (label.includes('SOL')) {
            const position = positionFromValue(entry, price);
            if (position) return position;
          }
        }
      } else if (isObject(container)) {
        for (const key2 of ['SOL/USDC', 'SOL', 'sol', 'solana']) {
          if (Object.prototype.hasOwnProperty.call(container, key2)) {
            const position = positionFromValue(container[key2], price);
            if (position) return position;
          }
        }
      }
    }
    for (const key of ['position', 'currentPosition', 'holding']) {
      if (Object.prototype.hasOwnProperty.call(scope, key)) {
        const position = positionFromValue(scope[key], price);
        if (position) return position;
      }
    }
    const solBalance = pickNumber(scope, ['solBalance', 'baseBalance', 'solQuantity', 'solAmount']);
    if (Number.isFinite(solBalance)) {
      const entryPrice = pickNumber(scope, ['entryPrice', 'averagePrice', 'avgPrice']);
      return {
        quantity: solBalance,
        entryPrice: Number.isFinite(entryPrice) ? entryPrice : 0,
        pnlPercent: NaN,
      };
    }
  }
  return { quantity: 0, entryPrice: 0, pnlPercent: NaN };
}

function emaSeries(values, period) {
  const k = 2 / (period + 1);
  const series = [];
  let ema = values[0];
  for (let i = 0; i < values.length; i += 1) {
    ema = i === 0 ? values[0] : values[i] * k + ema * (1 - k);
    series.push(ema);
  }
  return series;
}

function rsi(closes) {
  const period = Math.min(14, closes.length - 1);
  if (period < 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i += 1) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }
  if (losses === 0) return gains > 0 ? 100 : 50;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

// Average true range over the last `period` candles, as a fraction of price.
function atrPercent(candles, price) {
  const period = Math.min(14, candles.length - 1);
  if (period < 1 || !(price > 0)) return 0;
  let total = 0;
  for (let i = candles.length - period; i < candles.length; i += 1) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    total += Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose),
    );
  }
  return total / period / price;
}

// Standard deviation of the last 14 hourly returns.
function returnVolatility(closes) {
  const period = Math.min(14, closes.length - 1);
  if (period < 2) return 0;
  const returns = [];
  for (let i = closes.length - period; i < closes.length; i += 1) {
    returns.push(closes[i] / closes[i - 1] - 1);
  }
  const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
  const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance);
}

// Volatility guard: refuse new entries into a blow-off / disorderly market.
// Exits are never blocked by this guard.
function volatilityBlocked(candles, closes, price) {
  const last = candles[candles.length - 1];
  const lastRangePct = (last.high - last.low) / last.close;
  const lastReturn = Math.abs(closes[closes.length - 1] / closes[closes.length - 2] - 1);
  return (
    atrPercent(candles, price) > 0.06 || // ATR(14) above 6% of price
    lastRangePct > 0.09 || // last hourly range above 9%
    returnVolatility(closes) > 0.045 || // hourly return stdev above 4.5%
    lastReturn > 0.07 // last hourly move above 7%
  );
}

function decide(input) {
  const found = findCandles(input, 0, '');
  if (!found || found.length < 8) return { orders: [] };

  const candles = found.slice();
  if (candles.every((c) => c.timestamp > 0)) {
    candles.sort((a, b) => a.timestamp - b.timestamp);
  }

  const closes = candles.map((c) => c.close);
  const price = closes[closes.length - 1];
  if (!(price > 0)) return { orders: [] };

  const last7 = candles.slice(-7);
  const sevenGreen = last7.every((c) => c.close > c.open);
  let higherHighs = true;
  for (let i = 1; i < last7.length; i += 1) {
    if (!(last7[i].high > last7[i - 1].high)) higherHighs = false;
  }

  const emaPeriod = Math.min(50, closes.length);
  const emas = emaSeries(closes, emaPeriod);
  const emaNow = emas[emas.length - 1];
  const emaBefore = emas[Math.max(0, emas.length - 4)];
  const emaUp = emaNow > emaBefore && price > emaNow;

  const rsiNow = rsi(closes);

  const position = extractPosition(input, price);
  const holding = position.quantity > 1e-9;

  // ---- Exit rules (only while holding; never blocked by the guard) ----
  if (holding) {
    const reasons = [];

    const last2 = candles.slice(-2);
    const prior = candles.slice(-16, -2);
    const avgBodyPct = prior.length
      ? prior.reduce((sum, c) => sum + Math.abs(c.close - c.open) / c.open, 0) / prior.length
      : 0.01;
    const largeRed = (c) => {
      const bodyPct = (c.open - c.close) / c.open;
      return c.close < c.open && bodyPct >= Math.max(0.012, 1.5 * avgBodyPct);
    };
    if (last2.length === 2 && last2.every(largeRed)) {
      reasons.push('two large red candles');
    }
    if (rsiNow > 80) reasons.push('RSI ' + rsiNow.toFixed(1) + ' > 80');

    let pnl = NaN;
    if (position.entryPrice > 0) pnl = price / position.entryPrice - 1;
    else if (Number.isFinite(position.pnlPercent)) {
      pnl = Math.abs(position.pnlPercent) > 1
        ? position.pnlPercent / 100
        : position.pnlPercent;
    }
    if (Number.isFinite(pnl) && pnl <= -0.045) {
      reasons.push('stop-loss ' + (pnl * 100).toFixed(2) + '% <= -4.5%');
    }
    if (Number.isFinite(pnl) && pnl >= 0.10) {
      reasons.push('take-profit ' + (pnl * 100).toFixed(2) + '% >= +10%');
    }

    if (reasons.length > 0) {
      const quantity = round(position.quantity, 8);
      const notional = round(position.quantity * price, 2);
      return {
        orders: [{
          symbol: 'SOL/USDC',
          side: 'sell',
          type: 'market',
          quantity,
          amount: quantity,
          notional,
          amountUsd: notional,
          percentOfPosition: 100,
          closePosition: true,
          reduceOnly: true,
          reason: 'Seven Climbers exit: ' + reasons.join('; '),
        }],
      };
    }
    return { orders: [] }; // Hold; never pyramid into an open position.
  }

  // ---- Entry rule: the seven climbers, behind the volatility guard ----
  if (sevenGreen && higherHighs && emaUp && rsiNow < 70) {
    if (volatilityBlocked(candles, closes, price)) return { orders: [] };
    const cash = extractCash(input);
    if (!(cash >= 10)) return { orders: [] };
    const notional = round(cash * 0.18, 2); // Buy with 18% of cash.
    if (!(notional >= 1)) return { orders: [] };
    return {
      orders: [{
        symbol: 'SOL/USDC',
        side: 'buy',
        type: 'market',
        amount: notional,
        notional,
        amountUsd: notional,
        quoteAmount: notional,
        quantity: round(notional / price, 6),
        percentOfCash: 18,
        reason:
          'Seven Climbers entry: 7 green candles, higher highs, EMA50 rising, RSI ' +
          rsiNow.toFixed(1) + ' < 70, volatility guard passed (ATR ' +
          (atrPercent(candles, price) * 100).toFixed(2) + '%)',
      }],
    };
  }

  return { orders: [] };
}

function parseInput(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === 'string') {
      try { return JSON.parse(parsed); } catch (err) { return {}; }
    }
    return parsed;
  } catch (err) {
    // Tolerate noise around the JSON document.
    const start = Math.min(
      ...[trimmed.indexOf('{'), trimmed.indexOf('[')].filter((i) => i >= 0),
    );
    const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'));
    if (Number.isFinite(start) && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch (err2) { return {}; }
    }
    return {};
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { buffer += chunk; });
process.stdin.on('end', () => {
  let output = { orders: [] };
  try {
    output = decide(parseInput(buffer));
  } catch (err) {
    output = { orders: [] };
  }
  process.stdout.write(JSON.stringify(output) + '\n');
});

// Seven Climbers — make.fun bounty entry
// Bounty: https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-3554cf3e
