import type { Metadata } from "next";
import Link from "next/link";
import { GiveawayCard, count, dollars, each, token, tokens, win } from "@/components/giveaway-card";
import { SearchBox } from "@/components/header";
import { Smoke } from "@/components/smoke";
import { MintBar } from "@/components/mint-bar";
import { Odds, cents } from "@/components/odds";
import { Crest, Match } from "@/components/team";
import { ResolveClock, Until } from "@/components/time";
import { connection, gateAddress, isPractice, programId } from "@/lib/config";
import { type Listed, openGiveaways } from "@/lib/giveaways";
import { type Live, worldLive } from "@/lib/world-api";

// Browse, laid out as Jupiter Predict: league tabs, the next giveaway as a banner with its prize, then every giveaway:
// a markets table on a computer (what each pays, how much is claimed, World's price, when it closes), cards on a phone.
// Search (in the top bar), the league tabs and the state selector filter through the address, so they work as links.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Open giveaways · Ridge" };


const STATES = [
  ["", "All"],
  ["open", "Open"],
  ["full", "Fully claimed"],
  ["closed", "Closed"],
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string; league?: string; show?: string }> }) {
  const { q = "", league = "", show: asked = "" } = await searchParams;
  const show = STATES.some(([v]) => v === asked) ? asked : "";
  const practice = isPractice();
  const starting = !practice || !!process.env.PRACTICE_SECRET;
  const all = await openGiveaways(connection(), programId(), await gateAddress()).catch(() => []);
  // Only giveaways on a match World lists, when there are any: a test token tied to no game has nothing to show.
  const rows = all.some((r) => r.art) ? all.filter((r) => r.art) : all;
  const leagues = [...new Set(rows.flatMap((r) => (r.art ? [r.art.league] : [])))];
  const needle = q.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (!league || r.art?.league === league) && (!show || r.state === show) && (!needle || `${r.team} ${r.art?.match ?? ""}`.toLowerCase().includes(needle)),
  );
  /** The address of this page with one filter changed and the others kept. */
  const link = (change: { league?: string; show?: string }) => {
    const params = new URLSearchParams();
    const l = change.league ?? league;
    const st = change.show ?? show;
    if (l) params.set("league", l);
    if (st) params.set("show", st);
    if (needle) params.set("q", q);
    return params.size ? `/giveaways?${params}` : "/giveaways";
  };
  // The banner: the giveaway with the most shares left on the next match.
  const left = (r: Listed) => r.maxClaims - r.claimed;
  const open = rows.filter((r) => r.state === "open");
  const top = !needle && !league && !show ? (open.filter((r) => r.art?.match === open[0]?.art?.match).sort((a, b) => left(b) - left(a))[0] ?? null) : null;
  const cards = top ? shown.filter((g) => g.address !== top.address) : shown;
  // World's live market for each giveaway's team: price, both teams, traders.
  const lives = new Map<string, Live | null>(await Promise.all(rows.map(async (r) => [r.address, await worldLive(r.worldMint).catch(() => null)] as const)));
  const topLive = top ? (lives.get(top.address) ?? null) : null;

  return (
    <main className="page">
      <h1 className="sr-only">Giveaways that pay if your team wins</h1>
      {/* On a phone the top bar has no room for search, so it sits here. */}
      <SearchBox className="page-search" />
      <div className="browse-bar">
        <nav className="tabs" aria-label="Leagues">
          <Link href={link({ league: "" })} aria-current={!league && !needle ? "page" : undefined}>
            All
          </Link>
          {leagues.map((l) => (
            <Link key={l} href={link({ league: l })} aria-current={league === l ? "page" : undefined}>
              {l}
            </Link>
          ))}
        </nav>
        <nav className="state-track" aria-label="State">
          {STATES.map(([value, name]) => (
            <Link key={value} href={link({ show: value })} aria-current={show === value ? "page" : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      </div>

      {top && (
        <section className="banner" aria-label="Next giveaway">
          <Smoke />
          <div className="banner-main">
            <span className="chips">
              <span className="chip open">Open</span>
              <span className="chip">
                <span>
                  Closes in <Until at={top.claimEnd} />
                </span>
              </span>
            </span>
            <span className="banner-title">
              <Crest team={top.team} art={top.art} size={56} />
              <span>
                <strong>
                  If {win(top)}, {top.maxClaims} fans get {dollars(each(top))} each
                </strong>
                <span className="soft">
                  <Match art={top.art} />
                </span>
              </span>
            </span>
            {topLive && <Odds live={topLive} />}
          </div>
          <div className="banner-prize">
            <span className="soft">Prize</span>
            <strong className="num">{count(tokens(top))}</strong>
            <span className="prize-token">{token(top)}</span>
            <span className="chips">
              <span className="chip money">{dollars(tokens(top))} if they win</span>
              {topLive?.price != null && <span className="chip">{dollars(tokens(top) * topLive.price)} now</span>}
            </span>
          </div>
          <div className="banner-side">
            <span className="kv">
              <span>Shares left</span>
              <strong className="num">
                {top.maxClaims - top.claimed} of {top.maxClaims}
              </strong>
            </span>
            <span className="kv">
              <span>Each share pays</span>
              <strong className="num">{dollars(each(top))}</strong>
            </span>
            <span className="kv">
              <span>Cost to claim</span>
              <strong>Free</strong>
            </span>
            <span className="banner-actions">
              <Link className="go" href={`/g/${top.address}`}>
                Claim free share
              </Link>
              {starting && (
                <Link className="quiet" href="/start">
                  Start your own
                </Link>
              )}
            </span>
          </div>
        </section>
      )}

      {shown.length > 0 && (
        <table className="markets">
          <thead>
            <tr>
              <th scope="col">Giveaway</th>
              <th scope="col">Each share</th>
              <th scope="col">Claimed</th>
              <th scope="col">World price</th>
              <th scope="col">Claims close</th>
              <th scope="col">Resolves</th>
              <th scope="col">
                <span className="sr-only">State</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((g) => (
              <tr key={g.address}>
                <td>
                  <Link className="markets-main" href={`/g/${g.address}`}>
                    <Crest team={g.team} art={g.art} size={36} />
                    <span>
                      <strong>If {win(g)}</strong>
                      <span className="soft">{g.art?.match ?? "Test token"}</span>
                    </span>
                  </Link>
                </td>
                <td className="num">{dollars(each(g))}</td>
                <td>
                  <MintBar claimed={g.claimed} max={g.maxClaims} />
                </td>
                <td className="num">{cents(lives.get(g.address)?.price ?? null)}</td>
                <td className="num">{g.ended ? "Closed" : <Until at={g.claimEnd} />}</td>
                <td className="resolve-cell">{lives.get(g.address) ? <ResolveClock timing={lives.get(g.address)!.timing} short /> : "–"}</td>
                <td>
                  <span className="claim-chip" data-state={g.state}>
                    {g.state === "full" ? "Fully claimed" : g.state === "closed" ? "Claims closed" : "Claim"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {cards.length ? (
        <ul className="grid browse-cards">
          {cards.map((g) => (
            <GiveawayCard key={g.address} g={g} price={lives.get(g.address)?.price ?? null} timing={lives.get(g.address)?.timing ?? null} />
          ))}
        </ul>
      ) : top ? null : needle || league || show ? (
        <p className="empty">
          No giveaway matches that. <Link href="/giveaways">Show all giveaways</Link>
        </p>
      ) : (
        <p className="empty">
          No giveaway is open right now. {starting && <Link href="/start">Start one</Link>}
        </p>
      )}

    </main>
  );
}
