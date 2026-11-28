# Context desk

Personal options terminal built around the Option Millionaire method: Bollinger Bands first, moving averages second. One screen for a delayed context chart, a direction read, the tape, sourced headlines, the six-row pre-trade checklist, the Cboe delayed option chain, and the public Federal Reserve calendar.

It is not a broker and not a live quote service. TC2000 stays the chart of record for 15-minute, hour, and day Bollinger Bands, moving averages, trendlines, and candles; the chart here is delayed context drawn from the same kind of bars. Orders stay on the Thinkorswim phone. Nothing in this desk submits an order or marks a checklist row for you.

## Desktop app

[desktop/context-desk-app.html](desktop/context-desk-app.html) is published as a private Claude artifact, "Context Desk Live", built on Claude's Install as app feature. Install it from the Claude desktop app and it opens in its own window with its own icon.

- It reads one compact snapshot from `GET /api/desk?symbol=SPY&chain=1&account=5000` on `127.0.0.1:43123`. The snapshot reuses every loader and rule the desk uses and carries each feed's stamp age.
- If the desk is not running, the app starts `npm run dev` in the folder you give it and stops it when you quit.
- It puts the selected symbol, price, and lean in the macOS menu bar, badges the Dock icon with the lean or CALL/PUT, and sends a notification when your 15-minute entry conditions appear or the event risk turns to "news first". Cmd+1 to Cmd+6 switch symbols.
- It needs full access to run commands, which Claude allows only for artifacts written inside your own account. Earnings dates live in the desk's browser workspace, so the app reads them as Unknown.

## 2.1 — live calls

Everything on the desk now refreshes on its own and shows the measured age of its source's own stamp, never a blanket label.

- **Quote tick.** The selected symbol's last price is polled every 10 s in the regular session (30 s pre/post, off when closed). With `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY` in `.env.local` (free Basic plan), the price comes from Alpaca's licensed real-time IEX feed. Without keys it comes from the unofficial Yahoo chart stamp, which measured seconds old in the session. The provider and the stamp age sit in the mast, and the last candle on the chart carries the quote between bar refreshes. SPX always uses Yahoo.
- **Pulse strip.** SPY, QQQ, TSLA, SPCX, NVDA, META in one row: price, change since the open, today's minute line, the 15-minute lean for the selected name, and each cell's stamp age (fresh under 30 s, lagging under 5 min, stale beyond). Click a cell to select it.
- **Bars** refresh every 30 s in the session. **Wire** headlines refresh every fourth tick. The chain refreshes every third tick once loaded.
- **Candidate.** CALL or PUT with a strike: the side from your 15-minute entry when it is present, else from the combined lean at medium or high confidence; the Academy expiration; the at-the-money strike on the Cboe chain with bid/ask, spread (wide at 10%), premium per contract, the +10% contract target, and how many contracts 10% of the account buys. Account size is kept in this browser only. Interpretation, not a signal, not an order. Strike selection is a desk default, not an Academy rule.
- **Live analysis.** A narrative line per timeframe, rebuilt every refresh, plus a log of what changed between reads: lean, band exits, volatility state, MA stack, stochastic crosses, 2× volume, entry conditions appearing or dropping.
- **Wire.** CNBC (top news, finance), MarketWatch top stories, Nasdaq markets, Federal Reserve press, and SEC press releases, titles and links only, filtered to "names this symbol", "names a watchlist symbol", "macro", or all. Each title gets a keyword tone dot (labeled as a keyword read) and watchlist tags. A "Noticia mata estrategia" box puts FOMC day, earnings within a day, and fresh naming headlines ahead of the chart.
- **Chart.** Volume pane with 2× bars highlighted, a 12/3 stochastic pane, and arrows on every close outside the bands, colored when the bands widen. A lean gauge and per-component bars sit in Direction.

What is still not live, by licence: the Cboe chain is 15-minute delayed by Cboe, and its stamp age is shown. Real-time options quotes need a licensed feed (Schwab Trader API with your Thinkorswim account, or Tradier with a brokerage account). The provider slot in `src/server/quote-client.ts` is where that lands. See [docs/ROADMAP-2.0.md](docs/ROADMAP-2.0.md).

## 2.0 — what is new

- **Delayed chart.** Candles with Bollinger 20,2 and the 20/40/100/200 simple averages on 15-minute, hour, and day, drawn with [lightweight-charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0). Times are Eastern. No drawing tools; trendlines stay a TC2000 look.
- **Direction read.** Each timeframe is scored with the notes' weights (Bollinger 50, moving averages 25, candle 15, stochastic 5, volume 5) into a lean from −100 to +100, then combined Day 45 · Hour 35 · 15-minute 20. Confidence is low unless all three agree. The panel shows %B, bandwidth percentile (squeeze / normal / expanding / high), the MA stack, and the latest candle per frame.
- **Your entry check.** The provisional rule on file, a 15-minute close outside the bands as they widen plus an agreeing candle, with hour and day not against it and price not extended past the band. Met and missing conditions are listed; nothing is rounded up.
- **Strategy candidates.** The twelve Option Millionaire setups matched on what bars can show. Trendlines and the Worden trigger are listed as "verify in TC2000", never assumed.
- **Base rates.** On the symbol's own loaded 15-minute bars: after a widening band exit, how often price continued over the next four bars, with sample counts. History, not a forecast.
- **Tape from bars.** One button loads 30 sessions of delayed 15-minute bars for SPY, QQQ, NVDA, and the selected symbol, so relative volume baselines and the block fill themselves. Typed bars still work and are replaced only in the same window.
- **Cboe delayed chain.** In Contract: the Academy expiration pick (nearest, or next after 10:30 ET), near-the-money calls and puts with bid/ask, spread percent marked wide at 10%, delta, IV, and open interest. Clicking a quote copies root, right, strike, expiry, bid, ask, source, and delay into the capture. Debit, multiplier, contracts, and stop stay yours.
- **NVDA** is now a watchlist chip as well as a block member.

Data sources added in 2.0 and their labels:

| Source | Mode | Label in the UI |
| --- | --- | --- |
| Yahoo Finance chart endpoint (`query1.finance.yahoo.com/v8/finance/chart`) | Public read, unofficial | "Delayed context, not TC2000". Not a live feed, not a quote. Same guards as the RSS reader: allowlisted host, no redirects, 8 s timeout, 4 MB cap, 60 s cache. Intraday rows outside 09:30–16:00 ET are dropped. |
| Cboe delayed quotes (`cdn-api.cboe.com/api/global/delayed_quotes/options`) | Public read, labeled 15-minute delayed by Cboe | "Not live. Not a quote for an order." Loaded on request because a chain is 1.5–13 MB. SPX, SPXW, and SPXO roots stay separate. Cboe's terms for automated reads were not reviewed. |

The direction read, entry check, strategy candidates, and base rates are estimates from delayed bars. They are not signals and do not change any review mark or observation.

This is a local unpublished draft. It does not claim market readiness or profitability.

## Run

```bash
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43123](http://127.0.0.1:43123).

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

Data is stored in this browser under `context-desk.workspace.v1`. No account or API key is required; copy `.env.example` to `.env.local` and add Alpaca keys for the licensed real-time stock quote. The Federal Reserve reader, the Yahoo Finance symbol RSS reader, and the SEC submissions reader run server-side when you open the desk.

This dev server’s loopback address is reachable on the machine that runs it. It is not a hosted preview. Opening it here does not publish the draft.

## Local only, no deploy

The desk is meant to run only on the machine that runs TC2000, at `http://127.0.0.1:43123`. There is no hosting config in this repo on purpose (the old `netlify.toml` was removed). Every `/api/*` route is unauthenticated by design: the dev server binds to loopback, so only this computer can reach them. Deployed anywhere public, those routes would be an open proxy to Yahoo, Cboe, SEC, the Fed, and (with keys set) Alpaca. Do not deploy it.

## Plan 10% numbers and where they come from

`src/domain/plan-rules.ts` holds the Plan 10% numbers, each with the note it comes from in the Option Millionaire vault:

| Rule | Value | Note |
| --- | --- | --- |
| Contract target | +10% | `05 - Gestion y Planes/Planes de Inversion.md` (PLAN 10%) |
| Commission added to the target | $2 per order | same note, worked example; `07 - Herramientas/Pre-Trade Checklist.html` “Comisión buffer” |
| Max premium | 10% of Net Liq | `Reglas que Respeto y Sigo.md`; `Planes de Inversion.md` (Gestión de riesgo) |
| Max bid/ask spread | under 10% | `What are options?/Options.md`; `Pre-Trade Checklist.html` |
| Entry window | first 15 minutes (09:30–09:45 ET) | `Planes de Inversion.md` |
| Trades per day | 1 | `Planes de Inversion.md` |

LIMIT sell price = (debit × 100 × contracts × 1.10 + $2) ÷ (100 × contracts), rounded up to the cent. The course example: $0.50 → $50 × 1.10 = $55 + $2 = $57 → LIMIT $0.57.

Cut levels (−10% / −15%) are **not** in the notes; the notes only say to take the loss on a wrong entry and never let a contract go to zero. They are kept as editable settings (`PLAN10_SETTINGS`), labeled as yours.

## Trade journal (`/journal`)

Log each trade after the fill: planned vs actual entry (price and ET time), contracts, Net Liq typed by hand, bid/ask at entry, news-day and “I chased” marks, exit price/time/reason, and notes. Entries are saved to `data/journal.json` in this project folder (gitignored) through `/api/journal`, validated with zod on the server. Writes are accepted only from the desk page on loopback (Host and Origin must be loopback, JSON content type, same-origin fetch), so another site open in the browser cannot post into it.

Flags (each cites its note in `src/domain/journal.ts`): held past the deepest planned cut; chased (your mark, or fill more than your chase tolerance above the planned entry — tolerance is your setting); entry after 09:45 ET; second trade the same day; news day; spread 10%+ of the midpoint; premium over 10% of Net Liq. Stats are counts and realized P/L after the recorded commission. History only, no forecasts.

## Open-trade ticket and in-trade banner

The ticket on `/journal` takes Net Liq (typed by you; the same value as the desk's account size), the option premium, bid/ask, and an optional contract count. It shows the max premium (10% of Net Liq), max contracts, the LIMIT sell (+10% + $2, with the arithmetic), the cut prices at your cut levels, the spread check, and a countdown to the 09:30–09:45 ET window that skips NYSE holidays and weekends. “Open trade (log to journal)” writes an open journal entry. While any entry has no exit, an amber “In a trade” banner stays at the top of the desk and the journal with the LIMIT and cut prices; closing it there fills the exit on that entry. Nothing is sent to a broker, and the prices are what you typed, not a live quote.

## Market calendar

`src/domain/market-data/nyse-calendar-2026-2027.json` lists NYSE full-day closures and 1:00 p.m. ET early closes for 2026–2027 from <https://www.nyse.com/markets/hours-calendars> (retrieved 2026-11-28). The session clock uses it: holidays are closed, early-close days end the regular session at 13:00 ET. A year outside the file is shown as “Holiday calendar not loaded”; update the file each year.

## What the screen does

- Watchlist: TSLA, SPCX (SpaceX), META, AAPL, SPY, QQQ, IWM, DIA, and occasional SPX. SPX is the index, not the SPY ETF. SPCX is Space Exploration Technologies Corp. Class A common stock, verified from SEC CIK 0001181412 on 2026-11-09, and it is not TSLA. Filters narrow the chips without dropping the selected symbol.
- Participation is manual. Time-of-day relative volume is this 15-minute regular-session bar divided by the mean of earlier regular-session bars in the same Eastern clock window. The current session is excluded. SPX volume is not applicable. SPY and QQQ alignment is with, against, mixed, unchanged, or incomplete only after you set call/up or put/down. No live intraday feed is connected.
- Block is a requested comparison, not an Academy rule. SPY, QQQ, and NVDA are shown beside the selected symbol on the same completed 15-minute window and from the 09:30 open, as percents. Same, opposite, and mixed are signs. NVDA can be typed or imported as a comparison bar and is not a watchlist chip. No leader, correlation, breadth, or index-weight math.
- The first look is the selected symbol’s headlines and the tape. The six checklist rows stay underneath. The exact contract is in Contract and is not required before that look. Arrow keys move the visible watchlist. Keys 1–9 jump the full list.
- Checklist and option capture are keyed by symbol plus the Eastern calendar date. Reset clears that pair, including the optional TC2000 setup note. The news library, fundamentals, and earnings notes stay. A new date does not inherit technical marks.
- Each of the six rows has a review mark and a separate observation. Reviewed means the look is finished. Observed means the condition was seen. Finishing an earnings review does not mark a trade safe, and the counts are not a score. The Spanish name and the English name are both on the row. Gap can be not applicable. An optional setup note (lateral or squeeze, widening, band exit, candle, nearby line or average, extension, TC2000 time, setup version) sits under the six rows and starts blank on every session.
- Bollinger, moving averages, and trendline evidence can only be “you, in TC2000.” A headline cannot check them.
- Fed meetings and earnings can take a sourced fact or your note. Attaching one does not change the status.
- The option panel keeps bid/ask spread, premium debit, full premium exposure, estimated stop risk, and the contract-return plan separate. Blank is unknown, not zero. Fees and tick size stay unknown unless you type a fee you saw. The +10% field is a plan for the contract, not an account return and not a quote. Multiplier stays blank until you enter it or confirm 100.
- SPX and SPXW are called out as different roots. ETF share-delivery rules are not applied. Settlement and expiration time are not loaded.
- News items keep the original headline and quote apart from any interpretation. Interpretations are labeled and are not buy or sell signals. Duplicates and corrections are explicit. Demo fixtures stay hidden until DEMO is on, and they use invented `example.com` text.
- Analyst targets are stock targets you type, with firm, date, and horizon only if you enter them. They are not scalp exits. Stock recommendations are not used for ETFs, the index, or options.

## Design

Wireframe: a short ink mast, a symbol strip, then tape | headlines, with the six checklist rows underneath. Contract is a drawer.

Critique that the build follows:

- Equal columns would starve headlines, so the feed is the flexible center.
- Status is a labeled radio. Unknown uses an amber wash and the word Unknown, so a missing value is not a calm zero and not a green check.
- There is no price chart and no profit card. Those would impersonate TC2000 and a broker.
- Dark mode is the only theme. Six named colors: ink `#f4efe6`, paper `#141210`, rule `#3d3832`, signal `#9fd0da`, amber `#e6c27a`, clay `#e7b2ab`. Washes are darker tints of those, not extra hues. Native inputs, selects, and date fields use `color-scheme: dark`.
- Type: Newsreader for the symbol and titles, Source Sans 3 for the interface, IBM Plex Mono for figures and timestamps. The woff2 files are in `src/app/fonts`, loaded with `next/font/local`. The build does not download them from Google.
- DEMO is a full-width clay banner, not a toast.
- Narrow widths stack symbol, tape, headlines, then the checklist. Calendar and fundamentals stay in Sources. The contract stays in its drawer.
- Focus rings stay visible. Motion is not used. `prefers-reduced-motion` disables animation if any is introduced later.

## Data contracts

Session date is the `America/New_York` calendar date. A daylight-saving gap or overlap in a typed clock time is rejected instead of guessed. Displayed instants include EST or EDT.

The first laptop view is the symbol, a short coverage line, Yahoo headlines that name the symbol, and the tape: relative volume, setup alignment, the block comparison, and the four volume rows. The six checklist rows sit under that. Yahoo items that do not name the symbol, older headlines, SEC filings, the X sweeper, macro titles, and saved notes start collapsed. The contract calculator is in Contract. Source launchers, the full calendar, and company fields are in Sources. Longer explanations, including why block is not an Academy confirmation, are in Help.

Yahoo and SEC requests are allowlisted, refuse redirects, time out at 8 seconds, and cap the body at 2 MB. A successful process caches a symbol for 90 seconds (20 seconds if a source errored). Publication age and retrieval time stay separate. Yahoo may itself cache the RSS for about five minutes; that is the origin’s header, not a freshness claim.

X parent snapshot schema is `context-desk.x-snapshot.v1`. Required: `live: false`, `polling: false`, `retrievalMethod: "hosted-public-x-read"`, `retrievedAt`, identities with `verified: true` plus a numeric `id` and username, and posts whose `https://x.com/{username}/status/{id}` URL matches that identity. The server never re-checks X. An invalid file yields no posts.

Checklist item ids: `fed_earnings`, `bollinger`, `moving_averages`, `trendline`, `gap`, `option_contract`. Review is `unreviewed` or `reviewed`. Observation is `unknown`, `observed`, `not_observed`, or `not_applicable`. Evidence does not change either mark. Older saves that used a single status are migrated on load: Fed “confirmed” becomes reviewed with observation still unknown; the other five “confirmed” values become observed.

Evidence kinds: `tc2000_user`, `sourced_fact`, `manual_note`. Technical items accept only `tc2000_user`. The option item accepts only `manual_note`. Fed and earnings accept `sourced_fact` or `manual_note`.

Option capture stores the strings you typed. Empty string means unknown. Spread percent formulas are explicit:

- `(ask − bid) / midpoint` (default display)
- `(ask − bid) / ask`
- `(ask − bid) / bid`

Full premium exposure is `debit × multiplier × contracts` and only when all three are present. It ignores fees. It is not a stop.

News items require a headline. Links must be `http` or `https` with no userinfo. `javascript:`, `data:`, and `file:` are rejected. Tracking parameters (`utm_*`, `fbclid`, `gclid`, and a few others) are stripped before duplicate detection. A correction points at the earlier item; the earlier item is marked corrected and hidden until you show corrected originals. Inferred relevance requires a note. An interpretation requires a note and is not copied into checklist evidence. Rumor or uncertain attribution is attached as your note, not as a clean sourced fact.

Workspace JSON is version `1`. Unreadable JSON or another version is left untouched until you choose to replace it.

## Capability matrix

| Source | Mode | What this draft does |
| --- | --- | --- |
| Federal Reserve calendar and monetary-policy RSS | Public read | Server fetch of two allowlisted `www.federalreserve.gov` URLs, 8s timeout, no redirects, 2 MB cap. Meeting rows and feed titles, links, and `pubDate`s. A successful fetch is not a freshness mark. Titles are macro context, not a ticker stream. Article bodies are not stored. |
| SEC EDGAR submissions | Public read | `data.sec.gov/submissions/CIK##########.json` for AAPL, TSLA, META, SPY, and DIA after the ticker field matched on 2026-11-09. QQQ is a name match only (empty tickers array, legal name contains QQQ). IWM is Unknown. SPX is not an issuer. Up to six recent filings, acceptance time, and the filing index link. Acceptance time is not the business-event clock. No article body. |
| Yahoo Finance symbol RSS | Public read, aggregator | `feeds.finance.yahoo.com/rss/2.0/headline` for the symbol, or `^GSPC` when the symbol is SPX. Titles, links, and `pubDate`s. A feed item is “names symbol” only when the title or Yahoo’s summary names it. Other items stay under feed association. Not publisher coverage and not a quote. Full text is not retrieved. The quote page stays a launcher. |
| Finviz | Manual | Quote launcher for stocks and ETFs. No API call. |
| MarketWatch | Manual | Quote launcher and RSS-directory link. No ingest. |
| OptionSlam | Manual | Stock earnings launcher. No API. Before open / after close are not clock times. |
| Bloomberg, WSJ | Manual | Launchers only. |
| CNBC | Manual | Quote launcher. A public Investing franchise RSS exists and is not a per-symbol feed, so it is not ingested as ticker news. |
| Manual capture and pasted X text | Manual | You type what you read. A typed handle is not identity verification. |
| X catalyst sweeper | Disconnected | Hosted public user lookup returned `client-not-enrolled` / Client Forbidden. No handle, numeric id, or post is verified, and none is shown. The server does not call `api.x.com` and does not accept a token. Optional parent file `data/x-snapshot.json` must match `context-desk.x-snapshot.v1` with `live: false`. Until it validates, the sweeper is not live. |
| Demo fixtures | Demo, off by default | Invented examples. Not market data. |
| TC2000 | Manual, outside this app | Not embedded, scraped, or replaced. |
| Thinkorswim / Schwab | Not connected | No order API. Phone execution only. |
| Intraday 15-minute bars | Typed, imported, or loaded (delayed) | The Load button reads the unofficial Yahoo chart endpoint for 30 sessions of 15-minute bars and converts them to tape rows. Delayed and unofficial, not a live quote. Time and sales, bid/ask side, and book depth are unavailable. An up bar is not a buy. |
| Block comparison | Typed or loaded | SPY, QQQ, NVDA, plus the selected symbol when it is not already one of those three. Completed 15-minute percent and session-open percent. Same, opposite, mixed, unchanged, or incomplete. Not a leader and not Academy confirmation. |
| SpaceX / SPCX | Listed stock, public reads where the other adapters already apply | SEC submissions CIK 0001181412 returned ticker SPCX on Nasdaq on 2026-11-09. Form 10-Q filed 2026-10-22 (`0001628280-26-066880`) registers Class A common stock, symbol SPCX, on Nasdaq and Nasdaq Texas. Yahoo symbol RSS answered for SPCX as an aggregator. Nasdaq Trader News DTN2026-8 says this listing was set for June 12, 2026 and that SPCX previously named a different security. Not TSLA. No synthetic price, option, or RVOL. |

Launchers that this environment actually received HTTP 200 for: Federal Reserve calendar, monetary-policy feed, and feed directory; Finviz AAPL (redirected to `/stock`); Yahoo AAPL and `^GSPC`; CNBC AAPL and `.SPX`; OptionSlam AAPL. MarketWatch, Bloomberg, and WSJ refused the automated request (401 or 403). Those links are still offered and marked unverified. Other symbols use the same path pattern and were not each checked.

## Unresolved before any further feed

- Finviz has announced an API. Fields, freshness, storage rights, and subscription were not verified. Reference: [Finviz API note](https://finviz.com/blog/our-upgraded-api-higher-limits-clearer-data-and-more-ways-to-connect/).
- MarketWatch has an RSS directory. Full-text processing rights are unresolved, so the directory is a launcher only.
- Yahoo’s symbol RSS is a public aggregator feed that returned HTTP 200 here. It is not a licensed full-text feed, and Yahoo’s current developer page for that exact URL was not re-certified.
- OptionSlam has no verified supported API. BO/AC is not a clock time.
- A publisher RSS feed is not permission to store or process the article. CNBC’s Investing franchise RSS is general, so it stays a launcher.
- Schwab’s developer catalog was not verified for an endpoint or an entitlement. This desk does not use it.
- X: the hosted public lookup in this session returned `client-not-enrolled` / Client Forbidden. Handles for Elon Musk and Donald Trump were not verified. Do not send a bearer token. A parent snapshot is the only ingest, and it is not a live poller.

The Federal Reserve pages used are public: [feeds](https://www.federalreserve.gov/feeds/feeds.htm) and the [FOMC calendar](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm). A meeting date does not establish the statement release time. The calendar text says dates are tentative until confirmed at the prior meeting. The parsed 2026 rows are not monthly.

## Tests

Unit tests cover Eastern dates across the March 2026 spring-forward and November 2026 fall-back, checklist isolation and reset, evidence kind rules, option spread versus debit versus exposure versus stop versus plan, missing multiplier not becoming zero, SPX versus SPXW wording, URL rejection, dedupe and corrections, freshness without inventing it from ingest time, demo hiding, the Fed HTML and RSS parsers, redirect / foreign-host / oversize / timeout handling, corrupt local storage left untouched, Yahoo mention versus feed association, SEC ticker-field withholding, headline and filing attach without changing review or observation, X snapshot rejection when a payload claims to be live or uses a non-X URL, same-clock relative volume, partial and mismatched bars, SPX volume refusal, and the SPY/QQQ/NVDA block signs. NVDA is accepted as a comparison bar and rejected as a watchlist symbol. Live Yahoo and SEC responses are not required for the unit tests. A separate manual probe in this environment called those hosts.

`npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` are the checks. Browser smoke is desktop and a narrow width against the dev server.

## Next

- Keep TC2000 and the phone as they are.
- Earnings stay manual until a permitted source is chosen.
- X stays disconnected until a parent supplies a validated `context-desk.x-snapshot.v1` file from a hosted public read. This app will not take a token.
- Do not deploy this draft publicly from here. A user-accessible copy is this repo run locally with `npm install` and `npm run dev`. Loopback inside a cloud VM is not that preview.

## Not in this desk

No broker order ticket (the open-trade ticket only does math and logs to the journal), no account login, no key collection, no live quote, no automatic green check, no made-up quote, target, fee, or market condition, and no claim that one unchecked item forbids a trade. The chart and the direction read are delayed context and estimates, never signals.
