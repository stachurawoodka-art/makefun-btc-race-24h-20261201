// Dip-scalper for cbBTC on agent-fun/bars-replay/v1.
//
// Idea: cbBTC 1-minute bars mean-revert around short dips. Buy one fixed
// lot when the close has fallen DROP_BPS or more over the last 5 bars, then
// exit on a take-profit, a stop-loss, a trailing give-back once the trade is
// ARM_BPS in profit, or a TIMEOUT_BARS holding cap. Long only, one position
// at a time, no entries in the last NO_ENTRY_BARS bars of the window.
//
// Everything is integer math on the protocol's bigint scales, no clock, no
// randomness, no network, no files: two runs on the same bars answer the
// same orders bar for bar.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const BPS = 10_000n;

// ---- tuned on the kit's frozen 24 h dev window (see the plateau note below) ----
const DROP_BPS = 30n; // buy when close is >= 30 bps below the close 5 bars ago
const LOOKBACK = 5; // bars for the dip measurement
const LOT_QUOTE_UNITS = 500_000_000n; // $500 per buy (quote scale 6)
const TP_BPS = 120n; // take profit, measured from the buy fill price
const SL_BPS = 100n; // stop loss, measured from the buy fill price
const ARM_BPS = 30n; // trailing arms once the trade is this far in profit
const TRAIL_BPS = 20n; // exit once the close gives back this much from the peak
const TIMEOUT_BARS = 120; // exit at the latest this many bars after the fill
const COOLDOWN_BARS = 5; // bars to wait after an exit before a new entry
const NO_ENTRY_BARS = 120; // no new entries in the last bars of the window
const WINDOW_BARS = 1440; // bars in a 24 h window of 1-minute bars
const MAX_SLIPPAGE_BPS = 300; // generous cap vs the latest close; 1-min moves are ~5 bps

// Plateau (local sim on the dev window, net PnL in USDC, 768 combos swept):
// drop 30 / tp 100-120 / sl 100-150 / trail 15-20 / timeout 120-180 / lot 500
// all land between +$11.5 and +$13.5 with 7-8 trades; 762 of 768 combos
// profitable. The chosen point is the top of that plateau, not a spike.

// --- per-run state (rebuilt fresh on every execution; nothing persists) ---
let closes: bigint[] = [];
let barCount = 0; // CBBTC bars seen so far (1-based after the current bar)
let inPosition = false;
let entryPrice = 0n; // fill price of the open buy, price-scale units
let entryBar = 0; // barCount of the bar the buy filled on
let peakClose = 0n; // highest close since the buy filled
let lastExitBar = -1_000_000; // barCount of the bar the last sell filled on

function bpsChange(now: bigint, then: bigint): bigint {
  return ((now - then) * BPS) / then;
}

await runBars({
  onBatch(state: BarsState, batch: Batch) {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    if (state.warmingUp) return [];

    const close = BigInt(bar.c);
    closes.push(close);
    barCount++;

    // --- fold in this batch's fills first: they are priced at this bar's open.
    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        entryPrice = BigInt(fill.price);
        entryBar = barCount;
        peakClose = entryPrice;
        inPosition = true;
      } else if (fill.side === 'sell') {
        inPosition = false;
        entryPrice = 0n;
        lastExitBar = barCount;
      }
    }

    // Ground truth from the account: a rejected buy never opens a position,
    // and a sell fill always closes it.
    const held = state.positions.get(SYMBOL);
    if (held === undefined || held.qty === 0n) {
      inPosition = false;
      entryPrice = 0n;
    } else if (!inPosition) {
      // Position exists but we missed its fill (should not happen): fall back
      // to the cost basis as the entry reference.
      inPosition = true;
      entryPrice = held.cost / held.qty;
      entryBar = barCount;
      peakClose = entryPrice;
    }

    if (inPosition) {
      if (close > peakClose) peakClose = close;
      const ret = bpsChange(close, entryPrice);
      const peakRet = bpsChange(peakClose, entryPrice);
      const trailHit =
        peakRet >= ARM_BPS && bpsChange(close, peakClose) <= -TRAIL_BPS;
      const timedOut = barCount - entryBar >= TIMEOUT_BARS;
      if (ret >= TP_BPS || ret <= -SL_BPS || trailHit || timedOut) {
        const qty = state.positions.get(SYMBOL)?.qty ?? 0n;
        if (qty > 0n) {
          return [
            {
              side: 'sell',
              symbol: SYMBOL,
              qty,
              max_slippage_bps: MAX_SLIPPAGE_BPS,
            },
          ];
        }
      }
      return [];
    }

    // --- flat: look for a dip to buy.
    if (closes.length <= LOOKBACK) return [];
    if (barCount > WINDOW_BARS - NO_ENTRY_BARS) return [];
    if (barCount - lastExitBar < COOLDOWN_BARS) return [];
    if (state.cash < 1_000_000n) return [];

    const drop = bpsChange(close, closes[closes.length - 1 - LOOKBACK]);
    if (drop > -DROP_BPS) return [];

    const notional =
      LOT_QUOTE_UNITS < state.cash ? LOT_QUOTE_UNITS : state.cash;
    if (notional < 1_000_000n) return [];
    return [
      {
        side: 'buy',
        symbol: SYMBOL,
        notional_quote_units: notional,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      },
    ];
  },
});
