import type { Metadata } from "next";
import Link from "next/link";

// What Ridge is, what it does with money and with data, in plain words. Kept short: Ridge holds no accounts and no
// funds, so most of the weight sits with the Solana program, World and the visitor's own wallet.
export const metadata: Metadata = { title: "Terms and privacy · Ridge" };

export default function Terms() {
  return (
    <main className="page prose">
      <h1>Terms and privacy</h1>
      <p className="soft">Last updated 5 December 2026.</p>

      <h2>What Ridge is</h2>
      <p>
        Ridge lets anyone run a free football giveaway that pays out if a team wins. A creator buys World tokens for a team
        and locks them in a program on Solana before kickoff. Fans claim one share each for free. After full time, World
        pays each winning share in CASH, World&rsquo;s dollar stablecoin; if the team does not win, the shares expire.
        Ridge is an entry to the Solana Foundation&rsquo;s Perps and Prediction Markets hackathon.
      </p>

      <h2>Money</h2>
      <ul>
        <li>
          Ridge never holds anyone&rsquo;s funds. A prize sits in an account owned by the giveaway&rsquo;s program on
          Solana, which can only send one share to each fan who claims, or return what is left to the creator after claims
          close. Anyone can check the account.
        </li>
        <li>
          World, not Ridge, decides each match&rsquo;s result and when it pays. Ridge shows what World did and links to it.
        </li>
        <li>Fans pay nothing to claim; the creator covers the network fees.</li>
        <li>
          Creators pay World&rsquo;s price for the tokens and the fees, and can lose that money if the team does not win.
          Prices change, and a purchase may get a few more tokens than asked for.
        </li>
        <li>Nothing on Ridge is financial advice.</li>
        <li>
          World is not available in some countries (<a href="https://docs.world.xyz/countries">World&rsquo;s list</a>);
          Ridge does not offer buying or claiming there.
        </li>
      </ul>

      <h2>Privacy</h2>
      <ul>
        <li>Ridge has no accounts and sets no cookies. Your wallet signs; Ridge never sees your keys.</li>
        <li>
          Wallet addresses, giveaways and claims are public on Solana by design. Ridge keeps a copy of each
          giveaway&rsquo;s public record (its addresses, its claims and World&rsquo;s result) so its page loads quickly
          and still shows after World stops listing the match.
        </li>
        <li>
          Cloudflare carries Ridge&rsquo;s traffic and tells it your country, which Ridge uses only to apply World&rsquo;s
          country rules and does not store. Your network address is held in memory for about a minute to limit how often
          one visitor can call Ridge&rsquo;s server, then dropped.
        </li>
        <li>Ridge runs no analytics or ads. Cloudflare counts visits in total, not per person.</li>
      </ul>

      <p>
        <Link href="/giveaways">See open giveaways</Link>
      </p>
    </main>
  );
}
