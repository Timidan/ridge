import { card } from "@/lib/og";

// The card a link to the site itself unfolds into.
export const alt = "Ridge: call the match, share the win";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Never changes between deploys, so it is drawn once at build time and served as a file.
export const dynamic = "force-static";

export default function Image() {
  return card({ headline: "Call the match.\nShare the win.", facts: ["Free to claim", "Paid by World", "Locked on Solana"] });
}
