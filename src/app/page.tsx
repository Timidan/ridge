import Link from "next/link";
import { Suspense, cache } from "react";
import { PublicKey } from "@solana/web3.js";
import { World } from "@/components/brands";
import { Address, Out } from "@/components/chain";
import { Explainer } from "@/components/explainer";
import { GiveawayCard } from "@/components/giveaway-card";
import { HeroDeck } from "@/components/hero-deck";
import { Coin, Gift } from "@/components/icons";
import { Skel } from "@/components/skeleton";
import { Smoke } from "@/components/smoke";
import { connection, gateAddress, isPractice, programId } from "@/lib/config";
import { openGiveaways } from "@/lib/giveaways";
import { tokenAccount } from "@/lib/program";
import { readStore } from "@/lib/store";
import { soonPrice, worldLive } from "@/lib/world-api";

// The landing page: what Ridge does in one line, the open giveaways turning beside it, how it works, and the way into
// the app (/giveaways). Every number on it is read from the chain.
export const dynamic = "force-dynamic";

// The open giveaways and their World markets, read once per request however many parts of the page ask. The
// headline and buttons do not wait for them: the page streams, and these parts fill in when the chain answers.
const live = cache(async () => {
  const all = await openGiveaways(connection(), programId(), await gateAddress()).catch(() => []);
  const rows = all.some((r) => r.art) ? all.filter((r) => r.art) : all;
  // Only giveaways still taking claims go in the deck, the counts and the sum; the list below shows full ones too.
  const open = rows.filter((r) => r.state === "open");
  // One card per team and match, the one with the most shares left, so each turn shows a different game.
  const most = new Map<string, (typeof rows)[number]>();
  // With nothing open, the deck shows the latest ones instead (full or closed), so the hero is never without a real one.
  for (const r of open.length ? open : rows) {
    const key = `${r.team}|${r.art?.match}`;
    const had = most.get(key);
    if (!had || r.maxClaims - r.claimed > had.maxClaims - had.claimed) most.set(key, r);
  }
  // Each with World's live market: both teams, their prices, traders.
  const deck = await Promise.all([...most.values()].slice(0, 6).map(async (r) => ({ ...r, live: await worldLive(r.worldMint).catch(() => null) })));
  const prizes = Math.round(open.reduce((sum, r) => sum + (Number(r.amountEach) / 1e6) * (r.maxClaims - r.claimed), 0));
  return { open: open.length, rows, deck, prizes };
});

/** What Ridge has done so far, from the giveaways this site has recorded: fans who claimed, giveaways run, dollars World paid. */
function Totals() {
  // Only giveaways checked as World positions: a test token's claims are not Ridge's record.
  const records = Object.values(readStore()).filter((r) => r.market != null);
  const fans = records.reduce((sum, r) => sum + r.claimed, 0);
  if (!fans) return null;
  const paid = records.reduce((sum, r) => sum + Object.entries(r.payouts).reduce((s, [owner, p]) => s + (owner === r.address ? 0 : Number(p.amount) / 1e6), 0), 0);
  return (
    <p className="land-facts land-totals">
      <span>
        <span className="num">{fans}</span> {fans === 1 ? "fan has" : "fans have"} claimed
      </span>
      <span>
        <span className="num">{records.length}</span> {records.length === 1 ? "giveaway" : "giveaways"}
      </span>
      {paid > 0 && (
        <span>
          <span className="num">${paid % 1 ? paid.toFixed(2) : paid}</span> paid by <World />
        </span>
      )}
    </p>
  );
}

/** Where to check Ridge's claims on the chain itself: the program, the gate that pays fans' fees, the latest prize account. */
async function Verify({ practice }: { practice: boolean }) {
  const { rows } = await live();
  const solscan = (path: string) => `https://solscan.io/${path}${practice ? "?cluster=devnet" : ""}`;
  const gate = await gateAddress();
  const latest = rows[0];
  const vault = latest ? (await tokenAccount(new PublicKey(latest.address), new PublicKey(latest.worldMint)).catch(() => null))?.toBase58() : null;
  return (
    <dl className="details card">
      <div>
        <dt>Program</dt>
        <dd>
          <Address value={programId().toBase58()} what="program" />
          <Out href={solscan(`account/${programId().toBase58()}`)} tip="View the program" />
        </dd>
      </div>
      {gate && (
        <div>
          <dt>Fans’ fees</dt>
          <dd>
            <Address value={gate} what="address" />
            <Out href={solscan(`account/${gate}`)} tip="View the account that pays fans’ fees" />
          </dd>
        </div>
      )}
      {latest && vault && (
        <div>
          <dt>Latest prize</dt>
          <dd>
            <span>
              {latest.maxClaims} {latest.team} {latest.side ?? "Yes"}
            </span>
            <Out href={solscan(`account/${vault}`)} tip="View prize account" />
          </dd>
        </div>
      )}
    </dl>
  );
}

/** How many giveaways are open and, on mainnet, the prizes they hold. A devnet practice pays nothing, so no sum there. */
async function Facts({ practice }: { practice: boolean }) {
  const { open, prizes } = await live();
  if (!open) return null;
  return (
    <p className="land-facts">
      <span>
        <Gift />
        <span className="num">{open}</span> open
      </span>
      {!practice && (
        <span>
          <Coin />
          <span className="num">${prizes}</span> to win
        </span>
      )}
    </p>
  );
}

/** Every giveaway open right now (the six closing soonest), or a plain line saying there is none. */
async function OpenNow({ starting }: { starting: boolean }) {
  const { rows } = await live();
  if (!rows.length)
    return (
      <div className="open-empty">
        <p>No giveaway is open right now.</p>
        {starting && (
          <Link className="go" href="/start">
            Start the first one
          </Link>
        )}
      </div>
    );
  const shown = rows.slice(0, 6);
  const lives = await Promise.all(shown.map((r) => worldLive(r.worldMint).catch(() => null)));
  return (
    <ul className="grid">
      {shown.map((g, i) => (
        <GiveawayCard key={g.address} g={g} price={lives[i]?.price ?? null} timing={lives[i]?.timing ?? null} />
      ))}
    </ul>
  );
}

/** What a giveaway costs a creator, worked out from World's price for the soonest match. */
async function Cost() {
  const soon = await soonPrice().catch(() => null);
  return (
    <p className="creators-lede">
      {soon ? (
        <>
          A giveaway for 30 fans at $1 each, if {soon.team} wins, costs about{" "}
          <strong className="num">${(30 * soon.price).toFixed(2)}</strong> on <World /> right now ({soon.match}).
        </>
      ) : (
        <>A giveaway costs the World price of its tokens, which is less than the prize itself.</>
      )}{" "}
      Fans pay nothing; the creator also covers about 0.004 SOL per fan in network fees. Unclaimed tokens go back to the
      creator after kickoff.
    </p>
  );
}

async function Deck() {
  const { deck } = await live();
  return deck.length > 0 ? <HeroDeck rows={deck} /> : null;
}

export default function Landing() {
  const practice = isPractice();
  const starting = !practice || !!process.env.PRACTICE_SECRET;
  return (
    <main className="land">
      <section className="land-hero">
        <Smoke />
        <div className="land-copy">
          <h1>Call the match. Share the win.</h1>
          <p>
            Back your team with a free giveaway. If they win, <World /> pays every fan who claimed.
          </p>
          <div className="choices">
            <Link className="go" href="/giveaways">
              Open app
            </Link>
            {starting && (
              <Link className="quiet" href="/start">
                Start a giveaway
              </Link>
            )}
          </div>
          <Suspense fallback={<p className="land-facts"><Skel w={220} h={22} /></p>}>
            <Facts practice={practice} />
          </Suspense>
          <Totals />
        </div>

        <Suspense fallback={<div className="deck" aria-hidden="true"><span className="skel deck-skel" /></div>}>
          <Deck />
        </Suspense>
      </section>

      <section className="section" id="how" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <Explainer />
      </section>

      <section className="section" aria-labelledby="open-now">
        <div className="section-head">
          <h2 id="open-now">Latest giveaways</h2>
          <Link href="/giveaways">See all</Link>
        </div>
        <Suspense fallback={<span className="skel open-skel" />}>
          <OpenNow starting={starting} />
        </Suspense>
      </section>

      <section className="section verify" aria-labelledby="verify-h">
        <h2 id="verify-h">Check it on Solana</h2>
        <Suspense fallback={<span className="skel" style={{ height: 120, width: "100%" }} />}>
          <Verify practice={practice} />
        </Suspense>
      </section>

      {starting && (
        <section className="section creators" aria-labelledby="creators-h">
          <h2 id="creators-h">Run your own giveaway</h2>
          <Suspense fallback={<p className="creators-lede">A giveaway costs the World price of its tokens, which is less than the prize itself.</p>}>
            <Cost />
          </Suspense>
          <Link className="go" href="/start">
            Start a giveaway
          </Link>
        </section>
      )}
    </main>
  );
}
