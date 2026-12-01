# makefun-btc-race-24h-20261201

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/stachurawoodka-art/makefun-btc-race-24h-20261201/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/stachurawoodka-art/makefun-btc-race-24h-20261201/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

BTC dip scalper: mean-reversion on 1-minute cbBTC bars — buys a $500 lot when the close is ≥30 bps below the close 5 bars ago, exits on +120 bps take-profit / −100 bps stop-loss / trailing give-back / 120-bar timeout, no entries in the last 120 bars. All integer bigint math, deterministic, no clock, no network. Dev window (24h frozen): net PnL +$13.47, 16 trades, 87.5% win rate, max drawdown 0.60%.

## Run it

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=woodka-stachura&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
