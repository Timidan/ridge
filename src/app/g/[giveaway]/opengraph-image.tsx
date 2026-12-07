import { PublicKey } from "@solana/web3.js";
import { connection, programId } from "@/lib/config";
import { readGiveaway } from "@/lib/giveaways";
import { card, claimCard, crestReady, resultCard } from "@/lib/og";
import { missedOf, offer } from "@/lib/offer";
import { worldLive } from "@/lib/world-api";
import { readStore } from "@/lib/store";

// The card a shared giveaway link unfolds into: a question to the fan ("Fans here trust Arsenal. Do you?") beside the
// claim as the site shows it. It is drawn from the giveaway's saved record (no chain read); one never seen before is
// read once, which saves it.
export const alt = "A free Ridge giveaway";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

// Drawing a card takes seconds (World's crest, then the render), and X's crawler gives up on a slow image and keeps the
// failure. So each giveaway's last card is kept and served at once until a claim changes the shares left.
// ponytail: one card per giveaway in memory, lost on restart; the first request after a deploy draws it again.
const drawn = new Map<string, { key: string; png: ArrayBuffer }>();
const png = (body: ArrayBuffer) =>
  new Response(body, { headers: { "content-type": "image/png", "cache-control": "public, max-age=300, s-maxage=300, stale-while-revalidate=86400" } });

export default async function Image({ params }: { params: Promise<{ giveaway: string }> }) {
  const { giveaway } = await params;
  let r = readStore()[giveaway];
  if (!r) {
    await readGiveaway(connection(), programId(), new PublicKey(giveaway)).catch(() => null);
    r = readStore()[giveaway];
  }
  if (!r || !r.team) return card({ headline: "Call the match.\nShare the win.", facts: ["Free to claim", "Paid by World"] });
  const key = `${r.claimed}/${r.maxClaims}/${r.yesPays ?? "-"}`;
  const kept = drawn.get(giveaway);
  if (kept?.key === key) return png(kept.png);
  const each = Number(r.amountEach) / 1e6;
  const dollar = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
  // World's crest can be slow on a cold start; a card drawn without it is served once but not kept, so the next
  // request (X retries) draws it again.
  const keep = await crestReady(r.art?.crest);
  // Settled: the card says how it ended and what the fans got, not the offer any more.
  if (r.yesPays != null) {
    const final = (await worldLive(r.mint).catch(() => null))?.timing.final ?? null;
    const paid = r.yesPays === (r.side === "No" ? 0 : 1);
    const image = await resultCard({
      team: r.team,
      final: final === "draw" ? "It was a draw." : final ? `${final} won.` : null,
      outcome: paid ? `${r.claimed} ${r.claimed === 1 ? "fan was" : "fans were"} paid ${dollar(each)} each.` : `${missedOf(r.team, r.side)}, so the shares expired.`,
      paid,
      each: dollar(each),
      claimed: r.claimed,
      max: r.maxClaims,
      total: dollar(each * r.claimed),
      match: r.art?.match ?? null,
      crest: r.art?.crest,
      color: r.art?.color,
    });
    const body = await image.arrayBuffer();
    if (keep) drawn.set(giveaway, { key, png: body });
    return png(body);
  }
  const kickoff = r.art
    ? new Date(r.art.kickoff * 1000).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })
    : null;
  const image = await claimCard({
    team: r.team,
    backs: r.side !== "No",
    condition: offer(r).condition,
    each: `$${Number.isInteger(each) ? each : each.toFixed(2)}`,
    left: r.maxClaims - r.claimed,
    max: r.maxClaims,
    match: r.art?.match ?? null,
    when: kickoff ? `${kickoff} UTC` : null,
    crest: r.art?.crest,
    color: r.art?.color,
  });
  const body = await image.arrayBuffer();
  if (keep) drawn.set(giveaway, { key, png: body });
  return png(body);
}
