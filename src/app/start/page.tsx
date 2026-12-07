import type { Metadata } from "next";
import { headers } from "next/headers";
import { gateAddress, isLocal, isPractice, programId, publicRpc, testCreator, worldConnection } from "@/lib/config";
import { restricted } from "@/lib/gate";
import { canBuy, upcomingGames } from "@/lib/world-api";
import { Start } from "./start";

// The creator's page: lock a World position as the prize and get a link to share. Nothing here needs a sign-in
// beyond the wallet that holds the prize. With World's API key, the creator can also buy the prize here.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Start a giveaway · Ridge" };

export default async function StartPage() {
  // World trades on mainnet only, and not in its restricted countries (Cloudflare sets the header; ALLOW_ANY_COUNTRY is for local runs).
  // The devnet practice lists World's real games too, and mints practice shares in place of buying them.
  const country = (await headers()).get("cf-ipcountry");
  const practice = isPractice() && !!process.env.PRACTICE_SECRET;
  const buying = canBuy() && !isLocal() && (practice || (!isPractice() && (!!process.env.ALLOW_ANY_COUNTRY || !restricted(country))));
  const games = buying ? await upcomingGames(worldConnection()).catch(() => []) : [];
  return (
    <main>
      <Start program={programId().toBase58()} rpc={publicRpc()} gate={await gateAddress()} local={isLocal()} practice={practice} testCreator={testCreator()} games={games} />
    </main>
  );
}
