<div align="center">

<img src="src/app/icon.svg" width="72" alt="Ridge" />

# Ridge

**Call the match. Share the win.**

A football giveaway that pays only if your team wins. The prize is locked on Solana before kickoff, and [World](https://world.xyz) pays the winners.

[![Solana mainnet](https://img.shields.io/badge/Solana-mainnet-9945FF?logo=solana&logoColor=white)](https://solscan.io/account/HwXK8WbULwUjnPQwnUnR5ByzdmGZsLqmX5KkMKBDT1Xj)
[![Program](https://img.shields.io/badge/program-native%20Rust%2C%2039.5%20KB-000?logo=rust)](programs/giveaway/src/lib.rs)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)](src/app)
[![Checks](https://img.shields.io/badge/checks-9%20program%20%2B%206%20unit-2ea44f)](#run-it-yourself)
[![License: MIT](https://img.shields.io/badge/license-MIT-000)](LICENSE)

**[Live site](https://ridge.timidan.xyz)** · **[Watch the film](https://youtu.be/tr9cpmEE8gg)** · **[Claim a share now](https://ridge.timidan.xyz/g/W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A)** · **[A settled giveaway](https://ridge.timidan.xyz/g/Hut5Y4JhJjRPArKFSfoBj8teLoj9AyzqxxTfpjDGesSU)**

**Program ID:** `HwXK8WbULwUjnPQwnUnR5ByzdmGZsLqmX5KkMKBDT1Xj` ([Solscan](https://solscan.io/account/HwXK8WbULwUjnPQwnUnR5ByzdmGZsLqmX5KkMKBDT1Xj))

<a href="https://youtu.be/tr9cpmEE8gg"><img src="docs/film.jpg" alt="Watch the Ridge film (53 seconds)" width="880" /></a>

<sub>The film, 53 seconds. The win it shows is an example in Ridge's real screens.</sub>

</div>

---

## At a glance

Every number below is read from Solana mainnet or from this repository. The transactions are linked in [Proof on mainnet](#proof-on-mainnet).

| | |
|---|---|
| Program | Live on mainnet since 5 Dec 2026. 39,456 bytes, 3 instructions, 377 lines of Rust |
| Giveaways run on mainnet | 2. Arsenal (Tottenham Hotspur vs Arsenal, 6 Dec), settled. [Bayern Munich](https://ridge.timidan.xyz/g/W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A) (vs Slavia Prague, 8 Dec), open to claim |
| Shares locked and claimed | Arsenal: 5 of 5, by 5 different wallets. Bayern Munich: 3 locked, open until kickoff |
| Arsenal's first claim | 42 minutes after the lock |
| Arsenal fully claimed | 1 hour 41 minutes after the lock |
| What fans paid | 0 SOL. The gate paid 0.00403844 SOL for each claim |
| What the creator paid | Arsenal, 5 shares: 0.0729 SOL (0.0483 to buy on World, 0.0246 to lock). Bayern Munich, 3 shares: 0.0627 SOL (0.0461 to buy, 0.0166 to lock) |
| Buy to lock | 9 and 8 seconds apart, two wallet approvals each |
| Compute | The lock transaction used 63,344 units; each claim 60,454 to 63,454 |
| Settlement | World settled all five shares 2 hours 20 minutes after kickoff |
| Checks | 9 program checks on a local validator, 6 unit tests |

> **No winning giveaway has settled through Ridge yet.** The first real one ended in a draw, so World expired the shares and nobody was paid. Ridge's page shows exactly that. The second, [Bayern Munich vs Slavia Prague](https://ridge.timidan.xyz/g/W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A), kicks off Tue 8 Dec at 20:00 UTC. World has Bayern at 86¢; if they win, World pays each claimed share $1 about two hours after full time, and the page will show each payout.

## The problem

Football creators already post "if my team wins on Sunday, five of you get $10". Then they wait for the result, pick winners and send money by hand. Followers have to trust them, and the creator pays the full prize.

## What Ridge does

- **The creator** picks a team in one of World's live matches, sets how many fans and how much each, and presses **Buy and lock**. Ridge buys the prize as a World position at World's price, which is less than the prize itself, and locks it in a Solana program.
- **Fans** open the link and claim one share each. It is free: Ridge's gate pays the fee and opens their accounts, so a wallet with no SOL can claim.
- **World** settles the match. World's own program pays $1 in CASH for every winning token, straight to each fan's wallet. Nobody has to trust the creator, and the creator has nothing to do after kickoff.

## Product

<div align="center"><img src="docs/home.png" alt="Ridge's home page" width="880" /></div>

### Start a giveaway

World's live matches and prices, a team or a draw, the fans, the amount each and the deadline. The page shows the total in SOL before the wallet is asked.

<div align="center"><img src="docs/start.png" alt="Pick the prize: World's live matches" width="880" /></div>

### The giveaway page

What a creator shares. The live odds, when World resolves, the claim, every claim's wallet and transaction, and after full time the result.

<div align="center"><img src="docs/giveaway.png" alt="The settled Arsenal giveaway" width="880" /></div>

### Share cards

Every link unfolds into a card: the offer while it is open, the result once World settles, and a fan's own "I'm holding" or "I won" card.

<div align="center"><img src="docs/card-result.png" alt="The result card of the real giveaway" width="600" /></div>

## How it works

```mermaid
sequenceDiagram
    participant C as Creator
    participant W as World
    participant R as Ridge program
    participant F as Fan
    C->>W: Buy outcome tokens (World's order API)
    C->>R: create: lock tokens, shares, deadline, SOL for claim fees
    F->>R: claim: one share to the fan's wallet (gate co-signs and pays)
    W-->>F: After full time: $1 in CASH per winning token
    C->>R: close: take back anything unclaimed
```

1. **Lock.** The creator's World outcome tokens (Token-2022) move into a vault owned by the giveaway's address, with the number of shares, the amount each and the claim deadline. The same transaction opens the vault and sends the gate enough SOL to pay for every claim.
2. **Claim.** Each wallet can claim once, before the deadline. The program checks the deadline, the count and a one-per-wallet receipt, then moves one share from the vault to the fan. The claim also opens the fan's CASH account, which World's payout needs.
3. **World pays.** After the match World settles its market. Its program burns the tokens and pays CASH to each winning holder, wherever the token is held. Ridge does nothing here. It reads the result and each payout and shows them.
4. **Close.** After the deadline the creator takes back unclaimed tokens and any CASH World paid into the vault.

## The program

Native Rust, no framework: [`programs/giveaway/src/lib.rs`](programs/giveaway/src/lib.rs).

| Instruction | What it does | What it checks |
|---|---|---|
| `create` | Creates the giveaway account and moves `amount_each * max_claims` tokens into its vault | The creator signed; the amounts are not zero; the deadline is in the future; the giveaway address is unused; the vault belongs to the giveaway and holds this mint |
| `claim` | Moves `amount_each` from the vault to the claimant and writes a receipt | The claimant signed; the gate signed, when one is set; before `claim_end`; shares remain; no receipt for this wallet yet |
| `close` | Returns unclaimed tokens and any CASH in the vault to the creator, closes both accounts | After `claim_end`, or once every share is claimed; signed by the creator |

| Account | Seeds | Size | Holds |
|---|---|---|---|
| Giveaway | `"giveaway"`, creator, id | 130 bytes | creator, mint, gate, id, `amount_each`, `max_claims`, `claimed`, `claim_end` |
| Receipt | `"claim"`, giveaway, claimant | 64 bytes | the giveaway and the claimant: one per wallet |
| Vault | the giveaway's Token-2022 account for the mint | | the locked tokens |

Seven errors, each a fixed code: `BadAccount`, `BadAmount`, `ClaimsClosed`, `AllClaimed`, `AlreadyClaimed`, `GateMustSign`, `TooEarlyToClose`.

The program takes any Token-2022 mint. That is how a creator can back a draw as well as a team, with no change on chain. The site decides what it offers: before a claim is shown, the prize is checked against World's own market account (World's program, World's authority, settled in CASH, naming this token as its YES or NO side). A token that only calls itself a World position is refused.

## Proof on mainnet

### The first giveaway, transaction by transaction

| When (UTC) | What happened | Transaction |
|---|---|---|
| 5 Dec 07:23:09 | Program deployed | [`4WgdM1eq…`](https://solscan.io/tx/4WgdM1eqjNo9S8RuTXr4P29VGUjbp8pKkeB6Eq2BVqbdkVBvu86exDQUHRnWfXDSXVSM4E5EW4SkifJf834JDLq) |
| 5 Dec 21:58:03 | The creator buys 5.275598 Arsenal Yes on World for 0.0483 SOL | [`3HVxScyK…`](https://solscan.io/tx/3HVxScyKTYk4hEoUwuy3cag2caLojACionkJTC3YLr9zeiEpo8J454d67VcTmwKKBWg2wKJ7ipD79o2rfZH3M9p1) |
| 5 Dec 21:58:12 | The lock: `create` puts 5 shares of 1 token in the vault, and 0.0202 SOL goes to the gate for the fans' fees | [`4FopeEbj…`](https://solscan.io/tx/4FopeEbjm9aYDPkqYo6YGa8K4rBHsmHHRWZHBXfmBy933BzyBaMBchGc4pmSLXvUo2PHRjnbYkUB1i6yknRSArwq) |
| 5 Dec 22:40:39 to 23:39:23 | Five fans claim (table below) | |
| 6 Dec 16:30 | Kickoff: Tottenham Hotspur vs Arsenal | |
| 6 Dec 18:50:37 to 18:50:39 | The match is a draw. World settles and expires all five shares, and the creator's spare 0.275598 tokens | [`33RS4hsL…`](https://solscan.io/tx/33RS4hsLu2NPcicmKcCZSCtAkBLUTCgEyEptNDaGz7AQVkN8j3CLHnzCyd3oNnj4ATC762zJFwmB99Z9zTAf9qJh) |
| 6 Dec 19:15 | Ridge records World's result. The page reads "Full time: a draw" | [the page](https://ridge.timidan.xyz/g/Hut5Y4JhJjRPArKFSfoBj8teLoj9AyzqxxTfpjDGesSU) |

### The second giveaway: open now

| When (UTC) | What happened | Transaction |
|---|---|---|
| 7 Dec 03:43:21 | The creator buys 3.16713 Bayern Munich Yes on World for 0.0461 SOL | [`277GyWG2…`](https://solscan.io/tx/277GyWG2FCK1faud9sMo3i8bnggVpAnnWmiaJsaSKdSDw7r1fFeCD6hyxmz2JkZeDVkHEdDCd5HgQi4Fo95pJGps) |
| 7 Dec 03:43:29 | The lock: 3 shares of 1 token, and 0.0121 SOL to the gate for three fans' fees | [`46a8PczY…`](https://solscan.io/tx/46a8PczYJpj3AuS4J2ZGnG54eroRgphtAmRfRGsmjCV8mGaAuirsCfiPQh4w12YC7DLNXbg3K1FcBSSst5bGVxht) |
| 8 Dec 20:00 | Kickoff, and claims close | |

Giveaway account: [`W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A`](https://solscan.io/account/W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A). The lock used 68,912 compute units.

### Every claim of the first giveaway

The gate paid each claim's fee and opened each fan's accounts. No fan spent any SOL.

| # | Fan | Claimed (UTC) | `claim` | Compute units | Settled by World |
|---|---|---|---|---|---|
| 1 | [`APc7…DP8D`](https://solscan.io/account/APc7e44PmJEjttPpYetr4y1NR4cq7vb9thRghvSoDP8D) | 5 Dec 22:40:39 | [`2ahs86x8…`](https://solscan.io/tx/2ahs86x8QAnvNZ3Qpmk7VPDL3mw1rZH9TKtbgSLbWZyUQ95swhPPy3cif4gM2b2uYxtTEKh61mWph2Ha5PxSAtP3) | 61,954 | [`2JYSWKx5…`](https://solscan.io/tx/2JYSWKx5rne6JKkeZpp3RhFim8oHkMpqZ5G2P5Gj7UGzfNdmogqSyvYQ4611fTR3EsR118v6BMsHk3R8wjF8NkTc) |
| 2 | [`pfpv…2sES`](https://solscan.io/account/pfpvTET1aHN1PmUwuecYDCAYYVfsAVLCVsp1VfH2sES) | 5 Dec 23:30:54 | [`46SrMSiS…`](https://solscan.io/tx/46SrMSiSSEDCiTg6Qx7jnFKxckVnZeWmEahbpZUUHAS8BUHjU1jktjSQQhcHdqfqYRX2KBPiFwFsKKL5tmYqm3TY) | 60,454 | [`bNCrKXi3…`](https://solscan.io/tx/bNCrKXi3dveUJqEUKuMs4z467Y9F97UfeDpYtSLaBEyT73wTAwgJoVPfyPBjvmXgVr2buwCQt1qmoyqwiZcSkCh) |
| 3 | [`5p89…k8WA`](https://solscan.io/account/5p89FXapM3w4v89dGYNbd8fp6CwXNU1Q7wEfodPQk8WA) | 5 Dec 23:33:04 | [`3Rh7gwnM…`](https://solscan.io/tx/3Rh7gwnMX7BAacHgnAhNdMqQwTZsojfse9pPcWpM8FJvbcSohpi6amETKb7obj6ipCwBzmsZT8bqmxRjGRK1Hbm3) | 61,954 | [`ebN1LLRS…`](https://solscan.io/tx/ebN1LLRSA11RC2QfyzWs6nGdsZJgnY41VpX1pw7TFCL4LXcmUYRuaNygDzU62WTcdQysm7dQUxf8kQdVuUPX7Aq) |
| 4 | [`2CS5…Z5d3`](https://solscan.io/account/2CS574k4DJzvWd9ZpugtYzzn28RFZUiPQ1KT4f24Z5d3) | 5 Dec 23:33:18 | [`2eg8XTwL…`](https://solscan.io/tx/2eg8XTwLFuRi8m8H8JSzXeZRtAJfY7LTi3b5L4ZfT3DheXk7UYCQNPWvXty4KsKdUoGE635MbnFHuNK4nrBXDXPL) | 60,454 | [`36vt49NA…`](https://solscan.io/tx/36vt49NA5ez3XNrnDASY9VjLuQ2P7LSjgJqgKQvq7BwfpM93CofsxwQpmi41VF9dSiuP4vo9D9LZWAcRURYkb4k2) |
| 5 | [`4KC7…n7CU`](https://solscan.io/account/4KC73BpzS1bnonab9gufEaVWhUf23DmAEg3JAaXRn7CU) | 5 Dec 23:39:23 | [`3FQePV7S…`](https://solscan.io/tx/3FQePV7Sn2WuqZBTRu8m7VqmUB6mFQDfcMud7qaz2TnXUXjLznpufAHYo87g6bRVo5h15Jo2KDcPQ64XW7tEzYPJ) | 63,454 | [`4YWYDwXD…`](https://solscan.io/tx/4YWYDwXDtDKCZ6uGzny1QijGnuq9QZ6LdcyXJa5uTGwPCbk9vTdTMCJQntBkxQX8YD9wMimXSzCxhDT2FXtkybBm) |

### Accounts

| Account | Address |
|---|---|
| Program | [`HwXK8WbULwUjnPQwnUnR5ByzdmGZsLqmX5KkMKBDT1Xj`](https://solscan.io/account/HwXK8WbULwUjnPQwnUnR5ByzdmGZsLqmX5KkMKBDT1Xj) |
| Upgrade authority (deploy wallet) | [`JATD8gpuhNc3tbNsVH27WHXsycJ2StEEkA4C29T9fkxi`](https://solscan.io/account/JATD8gpuhNc3tbNsVH27WHXsycJ2StEEkA4C29T9fkxi) |
| Gate: co-signs claims and pays their fees | [`AqYWUfZwTyF27Qc5g2CVE3UGUtoH3wGTUSEZ2Bi7RzeV`](https://solscan.io/account/AqYWUfZwTyF27Qc5g2CVE3UGUtoH3wGTUSEZ2Bi7RzeV) |
| Giveaway | [`Hut5Y4JhJjRPArKFSfoBj8teLoj9AyzqxxTfpjDGesSU`](https://solscan.io/account/Hut5Y4JhJjRPArKFSfoBj8teLoj9AyzqxxTfpjDGesSU) |
| Vault | [`5SUpC5AFCD7ZtuoXwbAUYs7VJf7AtwkPzUKiwwpedfFy`](https://solscan.io/account/5SUpC5AFCD7ZtuoXwbAUYs7VJf7AtwkPzUKiwwpedfFy) |
| Vault's CASH account | [`DQ5biSEzBVDT1J2tJY6qvM5SDphHf9t7ARvJYbvnFnYP`](https://solscan.io/account/DQ5biSEzBVDT1J2tJY6qvM5SDphHf9t7ARvJYbvnFnYP) |
| Prize token (Arsenal Yes; World closed the mint after settlement) | [`7KgJmJfMtK4NGGBMoAVA8Bn6Crh8GwzHB4kSZ4XBQAV9`](https://solscan.io/account/7KgJmJfMtK4NGGBMoAVA8Bn6Crh8GwzHB4kSZ4XBQAV9) |
| World's market for the match | [`6XiYEYGbuiDSvVYpcPWV9ZjKXHN3PYAbaraAZRbePc2L`](https://solscan.io/account/6XiYEYGbuiDSvVYpcPWV9ZjKXHN3PYAbaraAZRbePc2L) |
| World's program | [`prediCtPZCttYMvm2W3PtxmMxLmT1dtN7riU6Cxh6tM`](https://solscan.io/account/prediCtPZCttYMvm2W3PtxmMxLmT1dtN7riU6Cxh6tM) |
| Creator | [`24u4NtEhDXhnD9jpDJXXndQAuR6ZFt5K4xWLz4fyumgY`](https://solscan.io/account/24u4NtEhDXhnD9jpDJXXndQAuR6ZFt5K4xWLz4fyumgY) |

### What it cost, to the lamport

| The creator's lock: 0.02463592 SOL | SOL |
|---|---|
| To the gate, for five claims | 0.02019220 |
| Vault token account (rent, returned on `close`) | 0.00151384 |
| Vault's CASH account (rent, returned on `close`) | 0.00153924 |
| Giveaway account (rent) | 0.00131064 |
| Network fee | 0.00008000 |

| One claim, paid by the gate: 0.00403844 SOL | SOL |
|---|---|
| The fan's share account (rent) | 0.00151384 |
| The fan's CASH account (rent) | 0.00153924 |
| Receipt (rent) | 0.00097536 |
| Network fee | 0.00001000 |

### That World pays a held position

Ridge has not yet carried a winning share to full time. That World pays a position wherever it is held is shown by someone else's transfer: a position [sent to another wallet](https://solscan.io/tx/3PpuD5E16MigS9pZvsTNhXKV4JtJhaJxSYyy8fjfvqnrJWnb9EBXFVfHNuvA6bTAk4hBis6KgDpjJWRZgEXHysWk) was [paid in CASH by World](https://solscan.io/tx/38FrZ6mCPYvnGZKbkyfPs7DSPAha8hcGDt1cMLEpoKN6p9o2a9U7nbsL41TtEH82VCvMxtbz36tiYQVEdDHLMhPU) when its market settled.

## Why Solana

- **The promise is enforced, not stated.** The vault, the fixed share size, one claim per wallet and the deadline are all checked on chain, and anyone can open the accounts.
- **World's tokens are ordinary Token-2022 tokens.** A share can sit in any wallet, and World's payout reaches it there with no action from the fan.
- **A claim costs the gate about 0.004 SOL**, most of it rent for accounts the fan keeps. That is what makes a free claim affordable for the creator.

## Trust and safety

- **The gate** can only co-sign a claim the program would allow anyway. It cannot move the vault's tokens or change a giveaway. If the gate is offline, claims wait; nothing is lost.
- **The creator** cannot take the prize back before the deadline. `close` fails with `TooEarlyToClose` while shares remain and claims are open.
- **World decides the result** and when it pays. Ridge shows what World did and links to it.
- **Countries.** World's markets are not available in the US, the UK and 33 other countries ([World's list](https://docs.world.xyz/countries)). The site checks the visitor's country and does not offer the claim there.
- **Not audited.** The program's upgrade authority is the deploy wallet.

## Try it

- **Claim:** open [the Bayern Munich giveaway](https://ridge.timidan.xyz/g/W1usju8dh7u34o6yrxsFVUGQx7fu5QtbcVvJQU7MP5A) before Tue 8 Dec 20:00 UTC, connect a wallet and press **Claim free share**. You pay nothing. Not offered in the countries where World is unavailable.
- **Look:** open [the settled Arsenal giveaway](https://ridge.timidan.xyz/g/Hut5Y4JhJjRPArKFSfoBj8teLoj9AyzqxxTfpjDGesSU). No wallet is needed to read the result, the claims and the transactions behind them.
- **Start one:** open [Start a giveaway](https://ridge.timidan.xyz/start), pick a team, set the fans and the amount, connect Phantom or Solflare and press **Buy and lock**. This spends real SOL, and the page shows the total before you sign.

## Built with

Solana · native Rust program · Token-2022 · World's order API · Wallet Standard (Phantom, Solflare, Trust Wallet) · Solana Mobile Wallet Adapter (Android) · Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Docker

## What is in this repo

| Path | What it is |
|---|---|
| `programs/giveaway/src/lib.rs` | The program: `create`, `claim`, `close` |
| `programs/giveaway/localtest.ts` | Nine program checks on a local validator, against saved copies of a real World mint, market and CASH |
| `programs/giveaway/devchain.ts` | A local chain with four giveaways and throwaway wallets, for working on the site |
| `programs/giveaway/practice.ts`, `/api/practice` | The devnet practice mode used before the mainnet deploy |
| `src/lib/` | The program's client, World's market reader and order API, the claim gate, giveaway records, result and payout detection, share cards |
| `src/app/` | Five pages (`/`, `/giveaways`, `/g/<address>`, `/start`, `/terms`) and seven routes under `/api` |

About 6,000 lines of TypeScript and 377 lines of Rust.

## Run it yourself

```bash
pnpm install
cd programs/giveaway && cargo build-sbf --arch v3 && cd ../..
node programs/giveaway/localtest.ts        # the nine program checks
node programs/giveaway/devchain.ts         # leave running: a local chain and .env.local
pnpm dev                                   # then open http://localhost:3000 and /start
pnpm test                                  # six unit tests
```

The program builds as SBPF v3 with Agave 4.4.2 (platform tools v1.57, `solana-program` 2.3).

## Limits

- No giveaway has paid out yet. The payout is World's own, and Ridge has so far shown only an expired one; the Bayern Munich giveaway settles after this hackathon's deadline.
- Winners are the first wallets to claim, one share each. A creator cannot pick or draw winners yet.
- Buying inside the page takes two wallet approvals, the purchase and then the lock: World's order transaction has no room for the lock. It pays in SOL only, and World has no exact-amount order, so the creator may keep a few spare tokens (0.275598 in the first giveaway).
- Claim receipts stay on chain after a giveaway closes (about 0.001 SOL each).

## Next

1. A winning giveaway on record: the Bayern Munich one settles on 8 Dec, after the deadline.
2. Winners picked or drawn by the creator, not only first come.
3. One approval for buy and lock, if World's order leaves room.

## Hackathon

Built from 3 December 2026 for the Solana Foundation's Perps and Prediction Markets hackathon. Everything in this repository was written during the event.

## License

[MIT](LICENSE). Open-source components: Next.js, React, @solana/web3.js and Wallet Standard, each under its own license.
