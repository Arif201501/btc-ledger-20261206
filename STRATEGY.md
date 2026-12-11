# STRATEGY.md — BTC Ledger bot ("Slow-trend rider with drawdown brake")

Competition: `u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`
(BTC Ledger: Trade 3 Assets, Keep the Most BTC). Harness `btc-ledger/v1`.
Entry repo: `main.ts` (single file, no imports, erasable TypeScript, run as
`node /bot/main.ts`), this file, `README.md`, `LICENSE`, `transcripts/`.

## 1. What the score rewards (read from the official harness, not assumed)

- Start 1.0 BTC paper. Score = `floor(F × (1 − D))` in pBTC, where F = final BTC
  after all positions are force-sold at the last close (0.3% fee), and D = worst
  drawdown of the equity curve (equity marked at every step's closes).
- Every trade pays 0.3% and fills at the NEXT candle's open — one bar of lag.
- Minimum trade 20% of TOTAL holdings E (not of free BTC). A buy is rejected
  if its size exceeds free BTC minus already-pending buys.
- A rotation costs TWO steps: a sell decided at step k fills at step k+1's
  open, so the buy it funds is only affordable from step k+1 (if the buy
  asset's line comes after the sold asset's line in the step) or k+2.
  A same-step sell+buy is rejected for insufficient BTC — verified directly
  against the official engine (a naive ETH→RAY@26→SOL@252 schedule scored
  1.0075 instead of the close-based oracle's 1.1527 for exactly this reason).
- The entry runs twice; decisions must be byte-identical. **The bot is fully
  deterministic: no randomness, no clock, no network, no floats that depend on
  environment** (all indicator math is fixed-order float arithmetic on the same
  inputs; the mirror ledger is exact BigInt).
- The bar: at least one filled trade, or the entry ranks below every traded
  entry and takes no prize — even with a 1.0 score.

## 2. What the practice window teaches (1–4 Dec 2026, 288 steps)

- All three alts rallied vs BTC over the window: ETH/BTC +9.5%, SOL/BTC +7.1%,
  RAY/BTC +9.9%. Buy-and-hold any single asset gains +7–10% but carries
  1.8–4.7% max drawdown. Buy-and-hold ETH scores 1.0689 (final 1.0886,
  DD 1.81%); a 33/33/33 split scores 1.0544.
- The naive 1-candle momentum baseline LOSES: score 0.621 (final 0.788) on
  practice — it buys every up candle and sells every down candle, bleeding
  0.3% fees and buying tops / selling bottoms through the 1-bar fill lag.
- The practice leaderboard's top 8 are IDENTICAL scores (1.4295, +43.7% final,
  0.53% DD, 49–50 trades): one fixed schedule replayed (dynamic-programming
  fit to the practice candles). It cannot be the final-window winner: the final
  window is different data, and a fixed schedule's ~49 trades + fee drag
  collapse on unseen candles. The real competition is the adaptive bots at
  1.14–1.21 (dip-buying, trend filters, trailing stops, 9–22 trades).
- The window's legs (2% zigzag): ETH grinds +9.5% over 288 bars (no 2%
  down-leg); SOL is flat (-3.1% over 229 bars) then spikes +9.0% in 42 bars;
  RAY is choppy (legs -3.1/+2.0/-1.2/+2.6/-3.3%) then spikes +11.4% in
  27 bars. The chop legs (27–57 bars, ±2–3%) are as long as the real legs,
  so a momentum signal cannot tell them apart at entry time — it can only
  tell them apart after the move develops. That is why every active-timing
  family tested here (see §7) scores below buy-and-hold on practice.
- The November windows (22–25, 25–28, 28 Nov–1 Dec, Binance.us + Coinbase
  15-min data) are flat/choppy: buy-and-hold ETH scores 0.966–0.979 there,
  buy-and-hold RAY 0.84–1.01. A bot that is always invested bleeds in chop;
  a bot that only trades confirmed slow trends stays near 1.0.

## 3. Decision rules (per candle line, asset A, step s, close c)

Mirror ledger (exact BigInt, same rules as the official engine):
- Track per asset: quantity held, pending buy/sell (amount/qty + fill step).
- A pending order from step k fills at step k+1's open for that asset. On each
  line, settle this asset's pending order if its fill step is the current step
  (fill at this line's open, 0.3% fee); if the fill step has passed with no
  line, the order was rejected (no candle) and is dropped with no balance
  change. Free BTC and total equity E are recomputed from the mirror.

Indicators (float, per asset, on BTC-quoted closes):
- EMA_96 of closes (96 bars = 24 h).
- Momentum M = close / close[24 bars ago] − 1 (24 bars = 6 h).

Entry (buy) — ALL must hold:
1. Warmup: at least max(96, 24) = 96 closes seen for A.
2. Trend up: close > EMA_96 AND M > +1.0%.
3. Not holding A; no pending order for A; A's re-entry cooldown expired
   (16 bars = 4 h after a sell).
4. Fewer than 3 assets held and total alt exposure < 60% of E.
5. Not in a brake cooldown; step s < 284 (no new buys in the last 4 steps —
   a late buy pays two fees for ~zero gain before the forced closing sale).
6. Size: pct = min(30, floor((freeBTC − 10% of E)/E × 100)); if pct < 20,
   hold (engine minimum). So each leg is 30% of E; at most two legs fit
   under the 60% exposure cap.

Exit (sell 100% of the position) — ANY triggers:
1. Trend down: close < EMA_96, or M < −1.0%.
2. Trailing stop: close < entry-peak close × (1 − 2.5%).
3. Equity brake: mirror equity DD > 2.0% → sell every held asset (100%
   each, on its own line) and impose a 24-bar no-buy cooldown.
4. After any sell, A is in cooldown for 16 bars to stop whipsaw re-entry.

Otherwise: hold. Every line is answered exactly once; nothing is written to
stderr; stdin ends → exit.

Chosen parameters (grid-searched, see §7):
EMA_LEN 96, MOM_LOOKBACK 24, MOM_MIN 0.01, BUY_PCT 30, TRAIL_PCT 0.025,
BRAKE_PCT 0.02, COOLDOWN 16, BRAKE_COOLDOWN 24, MAX_POSITIONS 3,
MAX_EXPOSURE 0.60, RESERVE_PCT 10, NO_BUY_AFTER_STEP 284.

## 4. Why this shape (and what it refuses to do)

- A 96-bar EMA + 6-h momentum filter only fires on multi-hour trends, so the
  bot makes few trades (8 on practice) and pays ~0.9% total fees — versus
  44 trades for the same rules with a 48-bar EMA.
- Exposure cap (60%) + equity brake (2%) bound the worst drawdown: the bot's
  practice DD is 1.67%, versus 4.73% for buy-and-hold RAY.
- It refuses: 1-bar momentum (proven −38% on practice), fixed schedules /
  practice-fit DP (collapses on the final window), leverage, martingale
  re-buys into a falling asset, same-step rotations (rejected by the engine),
  and any trade in the last 4 steps.

## 5. Validation (house harness, official replay code)

- Grader: `harness/grade.mjs` imports the kit's own `ledger.ts`/`dataset.ts`
  verbatim and replays the bot lockstep (subprocess) — local score IS the
  official practice score. Baselines verified: hold = 1.000000 BTC, 0 trades;
  momentum = 0.620892 BTC. The final bot was verified lockstep TWICE
  (identical decisions) and its lockstep score equals the in-process score
  exactly (1.038165331673), with 0 rejected orders.
- Robustness windows (Binance.us ETHBTC/SOLBTC/BTCUSDT + Coinbase RAY-USD/
  BTC-USD, 15 m): W1 22–25 Nov, W2 25–28 Nov, W3 28 Nov–1 Dec 2026.
  A parameter set is accepted only if it is good on practice AND on all three
  November windows. No parameter is tuned on the final window — it does not
  exist yet.
- Determinism: the lockstep grader runs the bot twice and diffs every decision.

## 6. Results

| window | score (BTC) | final (BTC) | DD | trades |
|---|---|---|---|---|
| practice 1–4 Dec | **1.0382** | 1.0558 | 1.67% | 8 |
| W1 22–25 Nov | 0.9873 | 1.0070 | 1.96% | 8 |
| W2 25–28 Nov | 0.9880 | 0.9983 | 1.03% | 5 |
| W3 28 Nov–1 Dec | 0.9860 | 0.9975 | 1.16% | 6 |
| **min / mean** | **0.9860 / 0.9999** | — | — | — |

Practice trade log (official replay): RAY buy step 115 → sell 154 (+0.7%);
RAY buy 209 → sell 212 (−1.1%); step 231 buys ETH + SOL + RAY at 30% each
(the late rally — all three trending); RAY sell 255 (+5.4%); ETH + SOL held
to the forced close at step 287 (+7.3% / +7.6% on those legs). Total fees
0.00918 BTC. The bot sat in BTC until step 115 (warmup + confirmation),
then rode the late rally. Equity curve: flat 1.0000 until ~step 120, then a
steady rise to 1.0558.

**Honest assessment (WIN CHECK):** the target was practice ≥ 1.20 (the
practice top-50 cutoff is ~1.1448). This bot scores 1.0382 — it does NOT
reach the target. The gap is structural, not a tuning failure: the practice
window's +43.7% DP-optimal and the 1.14–1.21 adaptive scores are achieved by
timing every small leg, which requires knowing the future (DP) or getting
lucky on this window's specific leg sequence. Eight strategy families were
tested (see §7); none beat 1.04 on practice while staying ≥ 0.98 on all
November windows. Buy-and-hold ETH scores higher on practice (1.0689) but
falls to 0.9661 on the worst November window — this bot trades ~3 points of
practice score for ~2 points of worst-window protection, the best
risk-adjusted profile found (mean 0.9999 across the four windows, min
0.9860). On the unseen final window it is a legitimate, robust entry: it
captures a broad alt rally at low drawdown and sits out chop. It is NOT
expected to win a $50 prize against practice-fitted entries if the final
window repeats the practice regime; its edge is robustness if the final
window is flat or choppy, where most entries bleed.

## 7. What was tested and rejected (all scored with the official replay)

| family | idea | best practice | best Nov min | why rejected |
|---|---|---|---|---|
| v1 slow-trend (THIS) | EMA96 + mom24>1%, 30%, trail 2.5% | **1.0382** | **0.9860** | chosen: best mean 0.9999 |
| v2 momentum rotation | rank by mom24, 40–60% | 1.0294 | 0.9636 | chop rotations lose |
| v3 regime gate | v2 + mean mom48 gate | 1.0398 | 0.9726 | gate did not filter chop |
| v4 Donchian breakout | close > 96-bar high | 1.0151 | 0.9765 | too strict / too few trades |
| v5 single-leader rotation | 100% in momentum leader | 1.0016 | 0.9610 | concentration amplifies whipsaw (DD 5.9%) |
| v6 grind + spike | 96-bar base + 12-bar spike | 0.9620 | 0.9414 | 100% rotations bleed |
| v7 dip-buying | buy 2–3% dips, trail 2% | 0.9969 | 0.9729 | dips keep falling; few signals |
| v8 basket hold | hold equal basket on factor trend | 1.0069 | 0.9709 | factor exit fires too often |

Reference points (official replay): hold = 1.0000; momentum baseline =
0.6209; hold ETH = 1.0689 (Nov min 0.9661); hold RAY = 1.0404; split
33/33/33 = 1.0544 (Nov min 0.9228); best 2-rotation oracle (correct 2-step
gaps) = 1.1147 with DD 4.73%; DP-optimal (practice-fitted) = 1.4295.
Grids: v1 coarse 5,832 combos + fine 1,944 combos; each combo scored on
all four windows. All backtest code and per-version bots are kept in
`backtest/` (main-v1.ts … main-v7.ts are the earlier families; main.ts is v1
final).
