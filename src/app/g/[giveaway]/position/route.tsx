import { positionCard } from "@/lib/og";
import { offer } from "@/lib/offer";
import { worldLive } from "@/lib/world-api";
import { readStore } from "@/lib/store";

// A fan's position as a picture to save or post: what they hold from this giveaway and what it pays. Only for a
// wallet the giveaway's record lists as a claimant, so nobody can mint a card for a share they do not hold.
export async function GET(request: Request, { params }: { params: Promise<{ giveaway: string }> }) {
  const { giveaway } = await params;
  const wallet = new URL(request.url).searchParams.get("wallet") ?? "";
  const r = readStore()[giveaway];
  if (!r || !r.team || !r.claimants.includes(wallet)) return new Response("No such position.", { status: 404 });
  const each = Number(r.amountEach) / 1e6;
  const amount = Number.isInteger(each) ? String(each) : each.toFixed(2);
  // After the result a card is only for a wallet World paid: "I won $1 in CASH". Shares that expired get none.
  let won = null;
  if (r.yesPays != null) {
    const payout = r.payouts[wallet];
    if (!payout || BigInt(payout.amount) === 0n) return new Response("This share expired.", { status: 404 });
    const paid = Number(payout.amount) / 1e6;
    const final = (await worldLive(r.mint).catch(() => null))?.timing.final ?? null;
    won = { amount: `$${Number.isInteger(paid) ? paid : paid.toFixed(2)}`, because: final === "draw" ? "it was a draw" : `${final ?? r.team} won` };
  }
  return positionCard({
    won,
    team: r.team,
    token: `${amount} ${r.team} ${r.side ?? "Yes"}`,
    condition: offer(r).condition,
    each: `$${amount}`,
    wallet,
    crest: r.art?.crest,
    color: r.art?.color,
    match: r.art?.match ?? null,
  });
}
