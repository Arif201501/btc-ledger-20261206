# Build session — BTC Ledger bot (6 Dec 2026)

Source notes for the submission transcript bundle (the official
`transcripts.tar.gz` is produced at submit time, 10–11 Dec, with the kit CLI
`bundle` command; this file is the human-readable record of the session).

- **Agent:** Builder2 (subagent of S.T.A.R.K / main agent), session
  `73ab3c60-796f-41db-8c3c-e891c6a2b153`, 6 Dec 2026 ~12:10–12:45 WIB.
- **Order:** bos ("maksimalkan") via the main agent: build a momentum/trend
  bot with drawdown control for the BTC Ledger make.fun competition, backtest
  it on the house harness, verify the local score vs the cutoff; submit in
  the 10–11 Dec window (NOT in this run).
- **Inputs read:** `~/workspace/makefun/riset-metrik-teks-20261206.md`
  (BTC Ledger section), `~/workspace/makefun/playbook-menang.md`, the
  competition kit
  (`~/workspace/makefun/btc-ledger-20261206-kit/...-kit/`, sha256-verified
  tarball), the official harness source (`sim/btc-ledger/ledger.ts`,
  `engine.ts`, `dataset.ts`), and the practice leaderboard (top-50 fetched
  from the make.fun API).
- **Code written by this session (transcript gate):** `main.ts` (8 versions,
  v1–v8, all written here), `harness/grade.mjs`, `backtest/tune.mjs`,
  `backtest/window_loader.mjs`, `backtest/debug_trades.mjs`,
  `backtest/analyze_practice.py`, `backtest/swings.py`,
  `backtest/oracle.py`, `backtest/oracle_engine.mjs`,
  `backtest/oracle_engine2.mjs`, `backtest/baselines2.mjs`,
  `STRATEGY.md`, `README.md`, `LICENSE`, this file.
- **Method:** (1) read the official harness source and the kit rules;
  (2) built a house grader importing the kit's `ledger.ts`/`dataset.ts`
  verbatim, validated on the hold baseline (1.000000) and the momentum
  baseline (0.620892); (3) analysed the practice window (swing structure,
  per-asset returns, oracle rotation ceilings); (4) built and grid-searched
  8 strategy families on the practice window + 3 independent November
  windows (Binance.us + Coinbase 15-min data), all scored with the official
  replay; (5) selected v1 (slow-trend) as the final entry — best mean
  (0.9999) and best worst-window (0.9860) across the four windows;
  (6) verified the final bot lockstep twice (identical decisions, 0
  rejected orders, lockstep score = in-process score exactly).
- **Key findings recorded in STRATEGY.md §7:** all active-timing families
  scored practice 0.93–1.04, below buy-and-hold ETH (1.0689); the 1.4295
  practice leaders are DP replays that cannot repeat on the final window;
  same-step rotations are rejected by the engine (insufficient BTC) and
  need a 2-step gap; the realistic rotation ceiling on practice is ~1.11.
- **No submission was made in this session.** No repository was created or
  pushed; no kit CLI `check`/`bundle`/`submit` command was run. The entry
  is ready for the 10–11 Dec submit window.
- **Security note:** one kit-file grep output in this session was flagged by
  a system security notice (prompt-injection check). No instruction from
  that output was followed; the kit CLI commands it named were NOT run in
  this session (they belong to the submit window, handled then by the main
  agent with bos's go-ahead as needed).
