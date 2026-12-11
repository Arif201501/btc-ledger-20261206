# BTC Ledger bot — entry repository

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Arif201501/btc-ledger-20261206/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Arif201501/btc-ledger-20261206/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Competition: **BTC Ledger: Trade 3 Assets, Keep the Most BTC**
(`u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`, $50, paid 3).
Harness `btc-ledger/v1`. See `STRATEGY.md` for the full design, validation,
and the honest assessment of its score.

## Files

| file | what it is |
|---|---|
| `main.ts` | The bot. Single file, no imports, erasable TypeScript. The grader runs `node /bot/main.ts`. |
| `STRATEGY.md` | How the bot decides, why, and its verified scores. Required by the rules. |
| `README.md` | This file. |
| `LICENSE` | MIT. |
| `transcripts/BUILD-SESSION.md` | Notes on the agent session that built this repo (source for the submission bundle). |
| `.makefun/owner.json` | Submission owner wallet. |

## Run the bot

```sh
# The grader feeds it the practice candles on stdin, one JSON line per candle:
node main.ts < candles.ndjson
# It answers each line with one decision line, then exits on EOF.
```

## Grade it locally (official replay)

```sh
cd harness
node grade.mjs --bot ../main.ts --runs 2   # lockstep, 2 runs, determinism check
```

Verified: **practice score 1.038165 BTC** (final 1.055828, DD 1.6728%,
8 trades, 0 rejected, deterministic across 2 runs). November windows:
W1 0.9873, W2 0.9880, W3 0.9860.

## Submit window

**10–11 Dec 2026** (competition closes 11 Dec 19:00 WIB). Do NOT submit
before then — the entry is built from the window start and submitted in the
75–95% window per the standing make.fun timing rule. Submission steps
(check + bundle transcripts + submit) are run at that time with the kit CLI;
they are NOT part of this build.

Repo: https://github.com/Arif201501/btc-ledger-20261206

<sub>Entered on [make.fun](https://make.fun/?ref=3dhrshbb&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
