import type { GiveawayRecord } from "@/lib/store";

/**
 * What a share pays on, as a fan reads it: "Arsenal wins", "Arsenal doesn’t win", or for World's draw market "it’s a
 * draw" and "it isn’t a draw". Every page and card words a giveaway through this, so a draw reads right everywhere.
 */
export function conditionOf(team: string | null, side: string | null) {
  if (team === "Draw") return side === "No" ? "it isn’t a draw" : "it’s a draw";
  return `${team ?? "the team"} ${side === "No" ? "doesn’t win" : "wins"}`;
}

/** What happened when a share expired: "Arsenal didn’t win", "It wasn’t a draw". */
export function missedOf(team: string | null, side: string | null) {
  if (team === "Draw") return side === "No" ? "It was a draw" : "It wasn’t a draw";
  return side === "No" ? `${team ?? "The team"} won` : `${team ?? "The team"} didn’t win`;
}

/** "If Chelsea wins, 7 fans get $1 each": the offer, from a giveaway's saved record. */
export function offer(r: Pick<GiveawayRecord, "team" | "side" | "amountEach" | "maxClaims">) {
  const each = Number(r.amountEach) / 1e6;
  const condition = conditionOf(r.team, r.side);
  const fans = r.maxClaims === 1 ? "1 fan gets" : `${r.maxClaims} fans get`;
  return { condition, title: `If ${condition}, ${fans} $${Number.isInteger(each) ? each : each.toFixed(2)}${r.maxClaims === 1 ? "" : " each"}` };
}
