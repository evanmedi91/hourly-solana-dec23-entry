// Seven Climbers — hourly bars paper bot, agent-fun/bars-replay/v1.
// Self-contained: node:readline only, deterministic, bounded work per bar
// (a fixed 11-slot ring of closes, so O(1)). All seven symbols may climb:
// entry when the 10-bar rate of change tops +1.5% with EMA(5) > EMA(15)
// and close above EMA(15); exit when momentum fades (ROC < 0), the EMAs
// cross down, -4% stop, or +10% take-profit. At most 7 positions (one
// per symbol), 4 orders per bar, buys at most 12% of equity and 2% of
// the shallowest pool depth, slippage capped at 100 bps.
import { createInterface } from 'node:readline';

const FAST = 5, SLOW = 15, ROC = 10, MAX_POS = 7, MAX_ORDERS = 4;
const WEIGHT = 0.12, SLIP = 100; // 12% of equity per buy, 1% slippage cap
const kf = 2 / (FAST + 1), ks = 2 / (SLOW + 1);

let hello = null, seq = -1, counter = 0;
const sym = new Map();
const scale = new Map();

function stateOf(s) {
  let st = sym.get(s);
  if (!st) {
    st = { n: 0, ef: 0, es: 0, close: 0, depth: 0, ring: new Array(ROC + 1).fill(0), ri: 0 };
    sym.set(s, st);
  }
  return st;
}

function onBar(bar) {
  const sc = scale.get(bar.symbol);
  if (!sc) return;
  const close = Number(bar.c) / 10 ** sc.price;
  if (!(close > 0)) return;
  const st = stateOf(bar.symbol);
  if (st.n === 0) { st.ef = close; st.es = close; }
  else { st.ef += kf * (close - st.ef); st.es += ks * (close - st.es); }
  st.ring[st.ri] = close;
  st.ri = (st.ri + 1) % (ROC + 1);
  st.n += 1; st.close = close;
  st.depth = Math.min(...bar.c_depth.map((x) => Number(x)));
}

function roc(st) {
  if (st.n <= ROC) return 0;
  const old = st.ring[st.ri]; // slot about to be overwritten: ROC bars ago
  return old > 0 ? st.close / old - 1 : 0;
}

function valueUnits(symbol, qtyRaw) {
  const sc = scale.get(symbol), st = sym.get(symbol);
  if (!sc || !st) return 0;
  return Number(BigInt(qtyRaw)) / 10 ** sc.qty * st.close * 10 ** hello.capital.quote_scale;
}

function decide(batch) {
  const orders = [];
  const cash = Number(batch.account.cash_quote_units);
  const equity = Number(batch.account.equity_quote_units);
  const held = new Map(batch.account.positions.map((p) => [p.symbol, p]));
  if ((hello.warmup_bars && seq < hello.warmup_bars) || !(equity > 0)) return orders;
  const minNotional = Number(hello.fees.min_notional_quote_units);
  const depthUnit = 10 ** (hello.capital.quote_scale - 6);

  for (const [symbol, pos] of held) {
    if (orders.length >= MAX_ORDERS) break;
    const st = sym.get(symbol);
    if (!st || st.n < 2) continue;
    const cost = Number(pos.cost_quote_units);
    const pnl = cost > 0 ? valueUnits(symbol, pos.qty) / cost - 1 : 0;
    if (roc(st) < 0 || st.ef < st.es || pnl <= -0.04 || pnl >= 0.10) {
      orders.push({ side: 'sell', client_id: 'o' + (++counter), symbol, qty: String(pos.qty), max_slippage_bps: SLIP });
    }
  }
  let open = held.size;
  const climbers = batch.bars
    .filter((b) => !held.has(b.symbol))
    .map((b) => ({ b, st: sym.get(b.symbol) }))
    .filter((x) => x.st && x.st.n >= SLOW && roc(x.st) > 0.015 && x.st.ef > x.st.es && x.st.close > x.st.es)
    .sort((a, z) => roc(z.st) - roc(a.st));
  for (const { b, st } of climbers) {
    if (orders.length >= MAX_ORDERS || open >= MAX_POS) break;
    let spend = Math.floor(Math.min(cash * 0.25, equity * WEIGHT, st.depth * depthUnit * 0.02));
    if (spend < minNotional) continue;
    orders.push({ side: 'buy', client_id: 'o' + (++counter), symbol: b.symbol, notional_quote_units: String(spend), max_slippage_bps: SLIP });
    open += 1;
  }
  return orders;
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.type === 'hello') {
    hello = msg;
    for (const s of msg.symbols) scale.set(s.symbol, { price: s.price_scale, qty: s.qty_scale });
  } else if (msg.type === 'batch') {
    seq = msg.seq;
    for (const bar of msg.bars) onBar(bar);
    process.stdout.write(JSON.stringify({ type: 'reply', seq: msg.seq, orders: decide(msg) }) + '\n');
  } else if (msg.type === 'done') {
    rl.close();
  }
});
