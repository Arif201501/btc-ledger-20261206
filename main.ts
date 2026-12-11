// BTC Ledger bot — "Slow-trend rider with drawdown brake" (FINAL).
// Single file, no imports, erasable TypeScript (node 22 runs it as it is).
// The grader runs `node /bot/main.ts` with this directory mounted at /bot.
// See STRATEGY.md for the full design and validation.
//
// Protocol (agent-fun/btc-ledger/v1): one JSON object per line each way.
//   In:  {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}
//        Prices are decimal integer strings in pBTC (10^-12 BTC) per whole unit.
//        One line per asset per 15-minute step, order ETH, SOL, RAY.
//   Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}
//        N whole 20..100. One answer per line, in lockstep, then stdin ends.
//
// The bot is fully deterministic: no randomness, no clock, no network. All
// indicator math is fixed-order float arithmetic on the same inputs; the
// money mirror (positions, pending fills, BTC balance) is exact BigInt and
// follows the official engine's rules line for line (see STRATEGY.md §3).
//
// Selection: 8 strategy families were built and grid-searched on the
// official practice window + 3 independent November windows (Binance.us /
// Coinbase 15-min data), all scored with the official replay code:
// v1 slow-trend (THIS FILE), v2 momentum rotation, v3 regime gate,
// v4 Donchian breakout, v5 single-leader rotation, v6 grind+spike,
// v7 dip-buying, v8 basket hold. All active-timing families scored practice
// 0.93-1.04 — below buy-and-hold ETH (1.0689) — because the 15-min chop
// legs (±2-3%, 27-57 bars) trigger entries that reverse before profiting,
// and the 0.3% fee + 1-bar fill lag + drawdown penalty punish every
// mistimed trade. v1's slow filter trades least (8 trades on practice),
// keeps the best worst-window score (0.9860) and the best mean across the
// 4 windows (0.9999), so it is the final entry. It does NOT reach the
// 1.20 practice target (the practice top-50 cutoff is ~1.1448, set by
// practice-fitted DP replays that cannot repeat on the unseen final
// window); see STRATEGY.md §6 for the honest assessment.

export interface BotParams {
  EMA_LEN: number; // EMA length in bars (96 bars = 24 h)
  MOM_LOOKBACK: number; // momentum lookback in bars (24 bars = 6 h)
  MOM_MIN: number; // minimum momentum to enter (0.01 = +1%)
  BUY_PCT: number; // target buy size, % of total holdings E (30)
  TRAIL_PCT: number; // trailing stop below entry peak (0.025 = 2.5%)
  BRAKE_PCT: number; // equity drawdown that triggers the brake (0.02 = 2%)
  COOLDOWN: number; // bars after a sell before re-buying the asset (16 = 4 h)
  BRAKE_COOLDOWN: number; // bars of no-buy after a brake trigger (24 = 6 h)
  MAX_POSITIONS: number; // max assets held at once (3; exposure cap binds at 2)
  MAX_EXPOSURE: number; // max fraction of E in alts (0.60)
  RESERVE_PCT: number; // % of E kept in free BTC after a buy (10)
  NO_BUY_AFTER_STEP: number; // no new buys at/after this step (284 of 288)
}

export const DEFAULT_PARAMS: BotParams = {
  EMA_LEN: 96,
  MOM_LOOKBACK: 24,
  MOM_MIN: 0.01,
  BUY_PCT: 30,
  TRAIL_PCT: 0.025,
  BRAKE_PCT: 0.02,
  COOLDOWN: 16,
  BRAKE_COOLDOWN: 24,
  MAX_POSITIONS: 3,
  MAX_EXPOSURE: 0.6,
  RESERVE_PCT: 10,
  NO_BUY_AFTER_STEP: 284,
};

const STEP_MS = 900000n;
const P_BTC = 1000000000000n; // 1 BTC = 10^12 pBTC
const FEE_NUM = 997n; // afterFee(x) = x * 997 / 1000 (0.3% fee)
const FEE_DEN = 1000n;

function afterFee(x: bigint): bigint {
  return (x * FEE_NUM) / FEE_DEN;
}

function qtyFor(amount: bigint, price: bigint): bigint {
  return (amount * P_BTC) / price;
}

function valueOf(qty: bigint, price: bigint): bigint {
  return (qty * price) / P_BTC;
}

export interface Candle {
  asset: string;
  t: number;
  o: bigint;
  h: bigint;
  l: bigint;
  c: bigint;
  v: bigint;
}

export interface Decision {
  action: 'hold' | 'buy' | 'sell';
  pct?: number;
}

interface Pending {
  kind: 'buy' | 'sell';
  amount: bigint; // buy: BTC reserved; sell: unused (0)
  qty: bigint; // buy: 0 until filled; sell: qty reserved at decision time
  fillStep: number;
}

interface AssetState {
  closes: number[]; // BTC per whole unit, float, for indicators
  ema: number | null;
  qty: bigint;
  pending: Pending | null;
  entryPeak: number; // highest close (float) since entry, 0 when flat
  cooldownUntil: number; // step index; no re-buy before this
}

export function createBot(params: Partial<BotParams> = {}) {
  const p: BotParams = { ...DEFAULT_PARAMS, ...params };
  const assets = new Map<string, AssetState>();
  let btc = P_BTC; // free BTC, exact mirror of the engine's balance
  let latest = new Map<string, bigint>(); // latest close per asset (BigInt)
  let equityPeak = P_BTC;
  let brakeUntil = -1; // step index; no buys while step < brakeUntil

  function stateFor(asset: string): AssetState {
    let s = assets.get(asset);
    if (!s) {
      s = { closes: [], ema: null, qty: 0n, pending: null, entryPeak: 0, cooldownUntil: -1 };
      assets.set(asset, s);
    }
    return s;
  }

  function equity(): bigint {
    let e = btc;
    for (const [asset, s] of assets) {
      const c = latest.get(asset);
      if (c !== undefined && s.qty > 0n) e += valueOf(s.qty, c);
    }
    return e;
  }

  function pendingBuys(): bigint {
    let n = 0n;
    for (const s of assets.values()) {
      if (s.pending && s.pending.kind === 'buy') n += s.pending.amount;
    }
    return n;
  }

  function positionsHeld(): number {
    let n = 0;
    for (const s of assets.values()) if (s.qty > 0n || (s.pending && s.pending.kind === 'buy')) n++;
    return n;
  }

  function altValue(): bigint {
    let v = 0n;
    for (const [asset, s] of assets) {
      const c = latest.get(asset);
      if (c !== undefined && s.qty > 0n) v += valueOf(s.qty, c);
    }
    return v;
  }

  function settleFill(s: AssetState, step: number, open: bigint): void {
    const o = s.pending;
    if (!o) return;
    if (o.fillStep !== step) {
      if (o.fillStep < step) s.pending = null; // no candle at fill step: rejected
      return;
    }
    if (o.kind === 'buy') {
      const q = qtyFor(afterFee(o.amount), open);
      if (q > 0n) {
        btc -= o.amount;
        s.qty += q;
      }
      // q == 0: rejected at fill, balance untouched (engine rule)
    } else {
      const gross = valueOf(o.qty, open);
      btc += afterFee(gross);
      s.qty -= o.qty;
    }
    s.pending = null;
  }

  function decide(step: number, cd: Candle): Decision {
    const s = stateFor(cd.asset);
    const closeF = Number(cd.c) / 1e12;
    // 1. Settle this asset's pending fill (fills happen at this step's open).
    settleFill(s, step, cd.o);
    // 2. Update market view.
    latest.set(cd.asset, cd.c);
    s.closes.push(closeF);
    if (s.ema === null) s.ema = closeF;
    else s.ema += (closeF - s.ema) * (2 / (p.EMA_LEN + 1));
    if (s.qty > 0n && closeF > s.entryPeak) s.entryPeak = closeF;
    // 3. Equity peak / drawdown (mirror, marked at latest closes).
    //    The peak resets whenever the bot is fully flat: the brake then bounds
    //    each leg's drawdown from that leg's starting equity, instead of
    //    freezing all re-entry forever after one bad leg (the all-time peak
    //    would stay above a flat equity and re-trigger on every new tick).
    const e = equity();
    const flat = positionsHeld() === 0 && pendingBuys() === 0n &&
      ![...assets.values()].some((a) => a.pending !== null);
    if (flat) equityPeak = e;
    else if (e > equityPeak) equityPeak = e;
    const dd = equityPeak > 0n ? Number(equityPeak - e) / Number(equityPeak) : 0;
    // 4. Equity brake: set once per episode (step >= brakeUntil guards
    //    re-extension); while braking, sell every held asset on its own line
    //    and buy nothing.
    if (dd > p.BRAKE_PCT && step >= brakeUntil && !flat) {
      brakeUntil = step + p.BRAKE_COOLDOWN;
    }
    const braking = step < brakeUntil;
    if (braking) {
      if (s.qty > 0n && s.pending === null) {
        s.cooldownUntil = step + p.BRAKE_COOLDOWN;
        s.entryPeak = 0;
        s.pending = { kind: 'sell', amount: 0n, qty: s.qty, fillStep: step + 1 };
        return { action: 'sell', pct: 100 };
      }
      return { action: 'hold' };
    }
    // 5. Exit: trailing stop or trend break.
    if (s.qty > 0n && s.pending === null) {
      const warm = s.closes.length >= Math.max(p.EMA_LEN, p.MOM_LOOKBACK);
      let trendDown = false;
      if (warm && s.ema !== null) {
        const mom = closeF / s.closes[s.closes.length - 1 - p.MOM_LOOKBACK] - 1;
        trendDown = closeF < s.ema || mom < -p.MOM_MIN;
      }
      const stopped = s.entryPeak > 0 && closeF < s.entryPeak * (1 - p.TRAIL_PCT);
      if (trendDown || stopped) {
        s.cooldownUntil = step + p.COOLDOWN;
        s.entryPeak = 0;
        s.pending = { kind: 'sell', amount: 0n, qty: s.qty, fillStep: step + 1 };
        return { action: 'sell', pct: 100 };
      }
      return { action: 'hold' };
    }
    // 6. Entry: slow trend up, with all guards.
    if (s.qty === 0n && s.pending === null && !braking && step < p.NO_BUY_AFTER_STEP) {
      const warm = s.closes.length >= Math.max(p.EMA_LEN, p.MOM_LOOKBACK);
      if (warm && s.ema !== null && step >= s.cooldownUntil) {
        const mom = closeF / s.closes[s.closes.length - 1 - p.MOM_LOOKBACK] - 1;
        const trendUp = closeF > s.ema && mom > p.MOM_MIN;
        if (trendUp && positionsHeld() < p.MAX_POSITIONS) {
          const eq = equity();
          if (eq > 0n && Number(altValue()) / Number(eq) < p.MAX_EXPOSURE) {
            const avail = btc - pendingBuys();
            const maxPct = Math.floor((Number(avail - (eq * BigInt(p.RESERVE_PCT)) / 100n) / Number(eq)) * 100);
            const pct = Math.min(p.BUY_PCT, maxPct);
            if (pct >= 20) {
              const want = (eq * BigInt(pct)) / 100n;
              s.pending = { kind: 'buy', amount: want, qty: 0n, fillStep: step + 1 };
              s.entryPeak = closeF;
              return { action: 'buy', pct };
            }
          }
        }
      }
    }
    return { action: 'hold' };
  }

  return { decide: (step: number, cd: Candle): Decision => decide(step, cd), params: p };
}

// ---- stdin lockstep loop (only when run directly, not when imported) ----
const isMain = typeof process !== 'undefined' && process.argv[1] !== undefined &&
  (process.argv[1].endsWith('main.ts') || process.argv[1].endsWith('main.js'));

if (isMain) {
  const bot = createBot();
  const HOLD = '{"action":"hold"}\n';
  let buf = Buffer.alloc(0);
  let firstTSeen: number | null = null;
  // Note: stepOf is computed inside decide via the bot's own firstT; here we
  // only need to forward each line as it arrives (lockstep: answer before the
  // next line is read). The bot derives the step from the candle's t.
  const stepOfLine = (t: number): number => {
    if (firstTSeen === null) firstTSeen = t;
    return Math.floor((t - firstTSeen) / 900000);
  };
  const answer = (line: string): void => {
    if (line.length === 0) {
      process.stdout.write(HOLD);
      return;
    }
    try {
      const j = JSON.parse(line);
      const cd: Candle = {
        asset: String(j.asset),
        t: Number(j.t),
        o: BigInt(j.open),
        h: BigInt(j.high),
        l: BigInt(j.low),
        c: BigInt(j.close),
        v: BigInt(j.volume ?? '0'),
      };
      const d = bot.decide(stepOfLine(cd.t), cd);
      process.stdout.write(JSON.stringify(d) + '\n');
    } catch {
      process.stdout.write(HOLD);
    }
  };
  process.stdin.on('data', (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    let idx: number;
    while ((idx = buf.indexOf(0x0a)) !== -1) {
      const line = buf.subarray(0, idx).toString('utf8');
      buf = buf.subarray(idx + 1);
      answer(line);
    }
  });
  process.stdin.on('end', () => {
    if (buf.length > 0) answer(buf.toString('utf8'));
  });
}
