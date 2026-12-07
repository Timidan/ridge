import { PublicKey } from "@solana/web3.js";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { giveawayAt, giveawayView } from "@/components/giveaway";
import { missedOf, offer } from "@/lib/offer";
import { readStore } from "@/lib/store";

// The page a creator shares: /g/<giveaway address>. Anyone can open it; nothing needs a wallet until the claim.
export const dynamic = "force-dynamic";

/** The shared link's title and text: the offer itself, so the post reads without opening it. */
export async function generateMetadata({ params }: { params: Promise<{ giveaway: string }> }): Promise<Metadata> {
  const address = (await params).giveaway;
  const r = readStore()[address] ?? (await recordOf(address));
  if (!r) return { title: "Giveaway · Ridge" };
  const { condition, title: open } = offer(r);
  const settled = "yesPays" in r && r.yesPays != null;
  const paid = settled && r.yesPays === (r.side === "No" ? 0 : 1);
  const title = settled ? `${open}: ${paid ? "paid out" : "settled, shares expired"}` : open;
  const description = settled
    ? paid
      ? `World paid ${r.claimed} fans in CASH.`
      : `${missedOf(r.team, r.side)}, so the ${r.claimed} shares expired.`
    : `Free to claim, ${r.maxClaims - r.claimed} of ${r.maxClaims} left. The prize is locked on Solana and World pays if ${condition}.`;
  return { title: `${title} · Ridge`, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}

/** A giveaway not yet saved, read once through the page's shared read (which saves it). */
async function recordOf(address: string) {
  const page = await giveawayAt(address).catch(() => null);
  if (!page) return null;
  const g = page.giveaway;
  return { team: page.team, side: page.side, amountEach: String(g.amountEach), maxClaims: g.maxClaims, claimed: g.claimed };
}

export default async function Giveaway({ params }: { params: Promise<{ giveaway: string }> }) {
  let address: PublicKey;
  try {
    address = new PublicKey((await params).giveaway);
  } catch {
    notFound();
  }
  return (await giveawayView(address)) ?? notFound();
}
