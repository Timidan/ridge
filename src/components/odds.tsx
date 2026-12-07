import { World } from "@/components/brands";
import { Fans } from "@/components/icons";
import { Crest } from "@/components/team";
import type { Live } from "@/lib/world-api";

// World's live market for a match, as World shows it: each team's image and price, and how many people trade it.
// Once World posts the result, the giveaway's team shows "Won" or "Lost" in place of its price.

export const cents = (price: number | null) => (price == null ? "–" : `${Math.max(1, Math.round(price * 100))}¢`);

export function Odds({ live }: { live: Live }) {
  return (
    <span className="odds">
      {live.teams.map((t) => (
        <span key={t.team} className={t.mine ? "odds-team mine" : "odds-team"}>
          <Crest team={t.team} art={{ team: t.team, crest: t.crest, color: t.color, match: "", kickoff: 0, league: "" }} size={22} />
          <span>{t.team}</span>
          <strong className="num">{live.timing.final ? (live.timing.final === "draw" ? "Drew" : live.timing.final === t.team ? "Won" : "Lost") : cents(t.price)}</strong>
        </span>
      ))}
      <span className="odds-traders">
        <Fans />
        <span className="num">{live.traders}</span>
        <span>
          on <World />
        </span>
      </span>
    </span>
  );
}

/**
 * The same market as one bar, as prediction markets draw it: each team's share of a dollar, what is left over as the
 * draw, and the giveaway's team in white. Falls back to the chips when World has posted a result or lists no prices.
 */
export function OddsBar({ live }: { live: Live }) {
  const priced = live.teams.length === 2 && live.teams.every((t) => t.price != null) && !live.result;
  if (!priced) return <Odds live={live} />;
  const [a, b] = live.teams;
  // World's own price for the draw when it has one; otherwise what is left of a dollar.
  const draw = live.draw ?? Math.max(0, 1 - (a.price ?? 0) - (b.price ?? 0));
  const parts = [
    { name: a.team, price: a.price ?? 0, mine: a.mine, team: a },
    { name: "Draw", price: draw, mine: live.mineDraw, team: null },
    { name: b.team, price: b.price ?? 0, mine: b.mine, team: b },
  ];
  return (
    <div className="obar">
      <div className="obar-names">
        {parts.map((p) => (
          <span key={p.name} data-mine={p.mine || undefined} data-draw={p.team ? undefined : ""}>
            {p.team && <Crest team={p.team.team} art={{ team: p.team.team, crest: p.team.crest, color: p.team.color, match: "", kickoff: 0, league: "" }} size={20} />}
            <span className="obar-name">{p.name}</span>
            <strong className="num">{cents(p.price)}</strong>
          </span>
        ))}
      </div>
      <div className="obar-track" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.name} data-mine={p.mine || undefined} data-draw={p.team ? undefined : ""} style={{ flexGrow: Math.max(p.price, 0.03) }} />
        ))}
      </div>
      <span className="obar-foot">
        <Fans />
        <span className="num">{live.traders}</span> trading on <World />
      </span>
    </div>
  );
}
