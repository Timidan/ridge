import { PublicKey } from "@solana/web3.js";
import QRCode from "qrcode";
import { Suspense, cache } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { Solana, World } from "@/components/brands";
import { Address, CopyLink, Out } from "@/components/chain";
import { Identicon } from "@/components/mint-bar";
import { OddsBar } from "@/components/odds";
import { Pledge, type PledgeProps } from "@/components/pledge";
import { Smoke } from "@/components/smoke";
import { Crest } from "@/components/team";
import { ResolveClock, ShortTime } from "@/components/time";
import { connection, gateAddress, isLocal, isPractice, programId, publicRpc } from "@/lib/config";
import { restricted } from "@/lib/gate";
import { readGiveaway } from "@/lib/giveaways";
import { conditionOf, missedOf } from "@/lib/offer";
import { receipts } from "@/lib/receipts";
import { tokenAccount } from "@/lib/program";
import { shareValue } from "@/lib/results";
import { tokenMeta } from "@/lib/token-meta";
import { worldLive } from "@/lib/world-api";

// One giveaway, as a follower sees it. Everything shown is read from the chain; nothing here is typed in by hand.

/** Base units (six decimals) as a plain number: 2000000 -> "2", 2500000 -> "2.50". */
function amount(units: bigint, precision = 2) {
  const whole = units / 1_000_000n;
  const fraction = String(units % 1_000_000n)
    .padStart(6, "0")
    .slice(0, precision)
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction.padEnd(2, "0")}` : String(whole);
}

/** One read of a giveaway per request, however many parts of the page (its title, the page) ask. */
export const giveawayAt = cache(async (address: string) => readGiveaway(connection(), programId(), new PublicKey(address)));

/** A giveaway's receipts (each claim's transaction and time, the lock's), read once per request for the parts that show them. */
const receiptsOf = cache(async (address: string) => receipts(connection(), programId(), new PublicKey(address)).catch(() => ({ lock: null, claims: [] })));

const ago = (seconds: number) =>
  seconds < 90 ? "just now" : seconds < 3600 ? `${Math.round(seconds / 60)}m ago` : seconds < 86_400 ? `${Math.round(seconds / 3600)}h ago` : `${Math.round(seconds / 86_400)}d ago`;

/** The arrow to the lock's transaction, once it is known. */
async function LockLink({ address, solscan }: { address: string; solscan: (path: string) => string }) {
  const { lock } = await receiptsOf(address);
  return lock ? <Out href={solscan(`tx/${lock}`)} tip="View lock transaction" /> : null;
}

/** Who claimed, newest first, as a mint page lists its mints: the wallet, when, the claim's transaction, and the payout once World has paid. */
async function Claims({ address, now, payouts, solscan, local }: { address: string; now: number; payouts: PledgeProps["payouts"]; solscan: (path: string) => string; local: boolean }) {
  const { claims } = await receiptsOf(address);
  if (!claims.length) return <p className="feed-empty">No claims yet. The first one shows here.</p>;
  return (
    <ol className="feed">
      {claims.slice(0, 12).map((c) => (
        <li key={c.wallet}>
          <Identicon address={c.wallet} />
          <Address value={c.wallet} what="wallet" />
          {payouts[c.wallet] && <span className="feed-paid num">{payouts[c.wallet].cash} paid</span>}
          <span className="feed-when">{c.time ? ago(now - c.time) : ""}</span>
          {!local &&
            (payouts[c.wallet] ? (
              <Out href={solscan(`tx/${payouts[c.wallet].signature}`)} tip="View payout" />
            ) : (
              <Out href={solscan(c.signature ? `tx/${c.signature}` : `account/${c.wallet}`)} tip={c.signature ? "View claim" : "View wallet"} />
            ))}
        </li>
      ))}
      {claims.length > 12 && <li className="feed-more">and {claims.length - 12} more</li>}
    </ol>
  );
}

/** The page for the giveaway at `address`, or null when there is none. */
export async function giveawayView(address: PublicKey) {
  const page = await giveawayAt(address.toBase58());
  if (!page) return null;
  const g = page.giveaway;
  const team = page.team ?? "the team";
  const condition = conditionOf(page.team, page.side);
  const token = `${team}${page.side ? ` ${page.side}` : ""}`;
  let postedResult = null;
  if (page.yesPays === null && page.yesPaysIndicative !== null) {
    const seconds = page.disputeWindow ?? 0;
    const minutes = Math.ceil(seconds / 60);
    const confirming = seconds > 0 && page.postedAt !== null && Date.now() < (page.postedAt + seconds) * 1000;
    // The posted result is not final yet, so the page states the condition rather than who is paid.
    postedResult = confirming
      ? `World posted the result and is confirming it. If ${condition}, payment follows within about ${minutes} ${minutes === 1 ? "minute" : "minutes"} of posting.`
      : `World posted a result. If ${condition}, payment follows once the result is final.`;
  }
  let settlement = null;
  if (page.yesPays !== null && page.side !== null) {
    const headlineTeam = page.team ?? "The team";
    const headline = page.yesPays === 1 ? `${headlineTeam} won.` : page.yesPays === 0 ? `${headlineTeam} didn’t win.` : "World settled the market.";
    const expires = page.yesPays === (page.side === "Yes" ? 0 : 1);
    const paid = shareValue(g.amountEach, page.side, page.yesPays);
    settlement = {
      headline,
      detail: expires ? "The shares expired and nobody is owed anything." : `Each share paid $${amount(paid, 6)}.`,
    };
  }
  const payouts: PledgeProps["payouts"] = {};
  for (const [owner, payout] of Object.entries(page.payouts)) {
    const paid = BigInt(payout.amount);
    if (paid > 0n)
      payouts[owner] = {
        cash: `$${amount(paid, 6)}`,
        signature: payout.signature,
      };
  }
  const gate = g.gate.toBase58() === "11111111111111111111111111111111" ? null : g.gate.toBase58();
  // Cloudflare names the visitor's country. ALLOW_ANY_COUNTRY is for local development, where nothing sets it.
  const country = (await headers()).get("cf-ipcountry");
  const practice = isPractice();
  const blocked = practice
    ? "no"
    : !page.world
      ? "unverified"
      : process.env.ALLOW_ANY_COUNTRY
        ? "no"
        : !country || /^(XX|T1)$/i.test(country)
          ? "unknown"
          : restricted(country)
            ? "country"
            : "no";

  const vault = (await tokenAccount(address, g.mint)).toBase58();
  const local = isLocal();
  const solscan = (path: string) => `https://solscan.io/${path}${practice ? "?cluster=devnet" : ""}`;
  const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
  const end = Number(g.claimEnd);
  const left = g.maxClaims - g.claimed;
  const closed = page.now > end || left === 0;
  const status = settlement
    ? "Settled"
    : postedResult
      ? "Result posted"
      : page.closedAt !== null
        ? "Closed"
        : page.now > end
          ? "Claims closed"
          : left === 0
            ? "Full"
            : "Open";
  const claimants = page.claimants.map((c) => c.toBase58());
  // World's live market for the team: a devnet test token carries the World YES mint it stands in for as its URI.
  const mintAccount = practice ? await connection().getAccountInfo(g.mint).catch(() => null) : null;
  const uri = mintAccount ? tokenMeta(mintAccount.data)?.uri : null;
  const live = await worldLive(uri && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(uri) ? uri : g.mint.toBase58()).catch(() => null);
  // The prize as what is locked: World tokens, each paying $1 if the team wins.
  const prizeTokens = g.amountEach * BigInt(g.maxClaims);
  const prizeDollars = Number(prizeTokens) / 1e6;
  const won = live?.result ?? null;
  // How the match ended, as World settled it: "draw" or the winner. It names the result in the panel and timeline.
  const final = live?.timing.final ?? null;
  if (settlement && final) settlement.headline = final === "draw" ? "It was a draw." : `${final} won.`;
  if (settlement && settlement.detail.startsWith("The shares expired")) settlement.detail = `${missedOf(page.team, page.side)}, so the shares expired and nobody is owed anything.`;
  // This page's own address, for sharing; the QR code (white on clear, to sit on the card) lets a phone open it.
  const host = (await headers()).get("x-forwarded-host") ?? (await headers()).get("host") ?? "ridge.timidan.xyz";
  const url = `${/^(localhost|127\.)/.test(host) ? "http" : "https"}://${host}/g/${address.toBase58()}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, color: { dark: "#ffffffff", light: "#00000000" } }).catch(() => null);

  return (
    <main className="page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/giveaways">Giveaways</Link>
        <span aria-hidden="true">›</span>
        <span>{page.art?.match ?? page.team ?? "Giveaway"}</span>
      </nav>

      {/* Laid out as Jupiter's campaign page: what it is and how it runs on the left, the one thing to do on the right. */}
      <div className="campaign" style={{ "--team": page.art?.color ?? "#262626" } as React.CSSProperties}>
        <div className="campaign-main">
          <div className="campaign-head">
            <Smoke />
            {/* The team's image from World as a big tile, as on the card a shared link unfolds into. */}
            <span className="head-tile" aria-hidden="true">
              <Crest team={page.team} art={page.art} size={132} />
            </span>
            <p className="title-row">
              <Crest team={page.team} art={page.art} size={32} />
              <span>{page.team === "Draw" ? `${page.art?.match ?? "Match"} draw` : (page.team ?? "Unknown team")} giveaway</span>
              <span className={`chip${status === "Open" ? " open" : ""}`}>{status}</span>
            </p>
            <p className="big num">
              {amount(prizeTokens)} <span>{token}</span>
            </p>
            <p className="chips">
              <span className="chip money">${amount(prizeTokens)} if {condition}</span>
              {live?.price != null && !won && <span className="chip">
                  ${(prizeDollars * live.price).toFixed(2)} on <World /> now
                </span>}
              {live && !settlement && (
                <span className="chip resolve-chip">
                  <ResolveClock timing={live.timing} short />
                </span>
              )}
            </p>
            {live && <OddsBar live={live} />}
          </div>

          <section className="section sec-timeline">
            <h2>Timeline</h2>
            <ol className="timeline">
              <li data-done="">
                <strong>Prize locked</strong>
                <span>
                  On <Solana />
                  {!local && (
                    <Suspense fallback={null}>
                      <LockLink address={address.toBase58()} solscan={solscan} />
                    </Suspense>
                  )}
                </span>
              </li>
              <li data-done={closed ? "" : undefined}>
                <strong>Claims close</strong>
                <span>
                  <ShortTime at={end} />
                </span>
              </li>
              <li data-done={settlement || won ? "" : undefined}>
                <strong>{final ? (final === "draw" ? "Full time: a draw" : `${final} won`) : won ? missedOf(page.team, page.side === "No" ? "Yes" : "No") : "World resolves"}</strong>
                <span>
                  {won === "yes"
                    ? practice
                      ? "Result from World; devnet pays nothing"
                      : `Each share pays $${amount(g.amountEach)} in CASH`
                    : won === "no"
                      ? `${missedOf(page.team, page.side)}, so the shares expired`
                      : settlement
                        ? "Settled"
                        : live
                          ? <ResolveClock timing={live.timing} />
                          : "After full time"}
                </span>
              </li>
            </ol>
          </section>

          <section className="section sec-details">
            <h2>Giveaway details</h2>
            <dl className="details card">
              <div>
                <dt>Prize</dt>
                <dd>
                  <span>
                    {g.maxClaims} {g.maxClaims === 1 ? "share" : "shares"} of {amount(g.amountEach)} {token}
                  </span>
                  {!local && <Out href={solscan(`account/${vault}`)} tip="View prize account" />}
                </dd>
              </div>
              <div>
                <dt>Claimed</dt>
                <dd>
                  {g.claimed} of {g.maxClaims}
                </dd>
              </div>
              {settlement &&
                claimants.map((wallet) => {
                  const payout = payouts[wallet];
                  return (
                    payout && (
                      <div key={wallet}>
                        <dt>Paid</dt>
                        <dd>
                          <Address value={wallet} what="wallet" /> <span className="num">{payout.cash}</span>
                          {!local && <Out href={solscan(`tx/${payout.signature}`)} tip={`View payout to ${short(wallet)}`} />}
                        </dd>
                      </div>
                    )
                  );
                })}
              {page.closedAt !== null && (
                <div>
                  <dt>Closed</dt>
                  <dd>
                    {payouts[address.toBase58()]
                      ? `The creator collected the prize account’s ${payouts[address.toBase58()].cash} payout.`
                      : "The creator collected what was left."}
                  </dd>
                </div>
              )}
              <div>
                <dt>Creator</dt>
                <dd>
                  <Address value={g.creator.toBase58()} what="creator" />
                  {!local && <Out href={solscan(`account/${g.creator.toBase58()}`)} tip="View creator" />}
                </dd>
              </div>
              <div>
                <dt>Giveaway</dt>
                <dd>
                  <Address value={address.toBase58()} what="giveaway" />
                  {!local && <Out href={solscan(`account/${address.toBase58()}`)} tip="View giveaway account" />}
                </dd>
              </div>
            </dl>
          </section>

          <section className="section sec-faq">
            <h2>Questions</h2>
            <div className="faq">
              <details>
                <summary>What is World?</summary>
                <p>
                  World is the prediction market inside the Phantom wallet. Each share here is a World position on {team} winning, and World pays it out after
                  the match.
                </p>
              </details>
              <details>
                <summary>Do I pay anything?</summary>
                <p>No. The creator paid the network fee for every claim when they locked the prize, so a wallet with nothing in it can claim.</p>
              </details>
              <details>
                <summary>When do I get paid?</summary>
                <p>
                  World settles the market after full time. If {condition}, it pays every share {`$${amount(g.amountEach)}`} in CASH, a dollar token, to the
                  wallet that holds it. Nothing more to do.
                </p>
              </details>
              {!practice && (
                <details>
                  <summary>Where can I claim?</summary>
                  <p>
                    World isn’t available in the US, the UK and{" "}
                    <a href="https://docs.world.xyz/countries" rel="noopener">
                      33 other countries
                    </a>
                    , so Ridge doesn’t offer claims there.
                  </p>
                </details>
              )}
            </div>
          </section>
        </div>

        <div className="campaign-side">
        <Pledge
          giveaway={address.toBase58()}
          program={programId().toBase58()}
          mint={g.mint.toBase58()}
          gate={gate}
          sponsored={gate !== null && gate === (await gateAddress())}
          rpc={publicRpc()}
          local={local}
          practice={practice}
          path={`/g/${address.toBase58()}`}
          condition={condition}
          each={`$${amount(g.amountEach)}`}
          shareTokens={`${amount(g.amountEach)} ${token}`}
          maxClaims={g.maxClaims}
          claimed={g.claimed}
          claimants={claimants}
          postedResult={postedResult}
          settlement={settlement}
          payouts={payouts}
          closedAt={page.closedAt}
          end={end}
          now={page.now}
          blocked={blocked}
          icon={<Crest team={page.team} art={page.art} size={56} />}
          worth={live?.price != null && !won ? `${Math.max(1, Math.round((Number(g.amountEach) / 1e6) * live.price * 100))}¢` : null}
        />

          {/* Pass it on: the link, a post, and on a computer a code a phone can scan to claim there. */}
          <section className="share" aria-label="Share this giveaway">
            <div className="share-main">
              <h2>Share</h2>
              <div className="share-actions">
                <CopyLink url={url} />
                <a
                  className="quiet"
                  href={`https://x.com/intent/post?text=${encodeURIComponent(`If ${condition}, ${g.maxClaims === 1 ? `the first to claim gets $${amount(g.amountEach)}` : `the first ${g.maxClaims} to claim get $${amount(g.amountEach)} each`}. The prize is locked on Solana and paid by World.`)}&url=${encodeURIComponent(url)}`}
                  target="_blank"
                  rel="noopener"
                >
                  Post on X
                </a>
              </div>
            </div>
            {qr && <span className="share-qr" role="img" aria-label="QR code for this page" dangerouslySetInnerHTML={{ __html: qr }} />}
          </section>

          <section className="claims" aria-labelledby="claims-h">
            <h2 id="claims-h">
              Claims <span className="num">{g.claimed}/{g.maxClaims}</span>
            </h2>
            <Suspense fallback={<span className="skel" style={{ height: 96, width: "100%" }} />}>
              <Claims address={address.toBase58()} now={page.now} payouts={payouts} solscan={solscan} local={local} />
            </Suspense>
          </section>
        </div>
      </div>

    </main>
  );
}
