# Kedu | Futures Replay

Practise trading without seeing future candles. Replay a session manually, then compare your decisions with a strategy over the same dates.

**Quick start** · Open Kedu-Replay.html in a recent browser. Select EN for English or 中文 for Chinese. The demo starts before the CSI 300 futures session on 1 March 2021. Press Space to play or pause and → to step one bar. Choose New to import your own CSV or change dates, speed and capital.

**快速开始** · 解压后双击 Kedu-Replay.html。默认从 2021 年 3 月 1 日沪深 300 股指期货开盘前开始。按空格播放或暂停，按 → 推进一根。通过「新训练」选择起止日期、本金和回放速度，或导入本地 CSV。

## A practice exercise

1. Add Donchian 50 25 under Indicators. Blue solid lines show entry levels. Thick yellow dashes show the exit channel. A long breakout exits below the lower exit band. A short breakout exits above the upper band.
2. Place a simulated order. Market orders execute at the next bar open with configured slippage. If both protective levels are touched intrabar, the stop takes priority after opening checks.
3. Review the equity curve and fills. Replay the same dates with Donchian reversal and a 3× ADR stop. Compare drawdown and net results.

## Data and implementation

This offline demo includes CSI 300 index futures from [Freddy-Hexas, China futures 5-minute history](https://github.com/Freddy-Hexas/china-futures-5min-2015-2025), published under CC0. The Python pipeline selects the previous trading day's volume leader and discards zero-volume bars. Identified rolls close open positions at the outgoing contract's last close. Raw price gaps can still affect indicators.

Import five-minute or daily CSV files with Datetime (or Date), Open, High, Low, Close, Volume and optional TradingDay. Timestamps mark bar starts. Set the contract multiplier and tick size before starting. Sessions and imports stay in your browser.

The browser engine uses JavaScript, Canvas, local storage and IndexedDB. The included standalone HTML contains all code and compressed sample data. Open index.html to run the modular source version.

Historical bars may contain gaps. Margin and fees are simulation inputs. The engine does not model order book depth or exchange queues. No live brokerage connection is used.
