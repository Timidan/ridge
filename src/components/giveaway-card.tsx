import Link from "next/link";
import { World } from "@/components/brands";
import { cents } from "@/components/odds";
import { Crest } from "@/components/team";
import { ResolveClock, Until } from "@/components/time";
import type { ListState, Listed } from "@/lib/giveaways";
import { conditionOf } from "@/lib/offer";
import type { Timing } from "@/lib/world-api";

// One open giveaway as a card, on the home page and the browse page: the offer, the prize as locked tokens, World's
// price, the shares left and when claims close.

export const dollars = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
export const each = (g: Listed) => Number(g.amountEach) / 1e6;
export const win = (g: Listed) => conditionOf(g.team, g.side);
/** The prize as what is locked: World tokens, each paying $1 if the team wins. */
export const tokens = (g: Listed) => each(g) * g.maxClaims;
export const token = (g: Listed) => `${g.team ?? "Team"} ${g.side ?? "Yes"}`;
export const count = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function GiveawayCard({ g, price, timing = null }: { g: Listed & { state?: ListState; ended?: boolean }; price: number | null; timing?: Timing | null }) {
  return (
    <li>
      <Link className="mcard" href={`/g/${g.address}`}>
        <span className="mcard-head">
          <Crest team={g.team} art={g.art} size={40} />
          <strong>
            If {win(g)}, {dollars(each(g))} each
          </strong>
        </span>
        <span className="mrow">
          <span className="soft">Prize</span>
          <span>
            <span className="num">{count(tokens(g))}</span> {token(g)}
          </span>
        </span>
        <span className="mrow">
          <span className="soft">
            On <World />
          </span>
          <span className="num">{cents(price)}</span>
        </span>
        <span className="mrow">
          <span className="soft">Left</span>
          <span className="num">
            {g.maxClaims - g.claimed} of {g.maxClaims}
          </span>
          <span className="claim-chip" data-state={g.state ?? "open"}>
            {g.state === "full" ? "Fully claimed" : g.state === "closed" ? "Claims closed" : "Claim"}
          </span>
        </span>
        <span className="mfoot">
          <span>{g.art ? g.art.match : "Test token"}</span>
          <span>
            {g.ended ? (
              timing ? <ResolveClock timing={timing} short /> : "Claims closed"
            ) : (
              <>
                Closes in <Until at={g.claimEnd} />
              </>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}
