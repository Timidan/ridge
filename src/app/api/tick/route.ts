import { PublicKey } from "@solana/web3.js";
import { connection, programId } from "@/lib/config";
import { claimsOf, readGiveawayRecord } from "@/lib/giveaways";
import { recordPayouts, recordResult } from "@/lib/results";
import { readStore, updateRecord } from "@/lib/store";

export async function POST(request: Request) {
  const secret = process.env.TICK_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = { processed: 0, closed: 0, failed: 0 };
  try {
    const rpc = connection();
    const program = programId();
    const stored = Object.keys(readStore());
    const accounts = await rpc.getProgramAccounts(program, { filters: [{ dataSize: 130 }] });
    const live = new Map(accounts.map(({ pubkey, account }) => [pubkey.toString(), account]));
    for (const key of new Set([...live.keys(), ...stored])) {
      try {
        const address = new PublicKey(key);
        const record = await readGiveawayRecord(rpc, program, address, live.get(key));
        if (!record) continue;
        let result = await recordResult(rpc, record);
        if (result.closedAt != null) {
          summary.closed++;
          // Receipts survive close. The final claim might have landed after our last snapshot.
          if (!result.finalClaimsRead) {
            const receipts = await claimsOf(rpc, program, address);
            result = updateRecord(key, (current = result) => {
              const claimants = [...new Set([...current.claimants, ...receipts.map((owner) => owner.toBase58())])];
              return { ...current, claimants, claimed: Math.max(current.claimed, claimants.length), finalClaimsRead: true };
            });
          }
        }
        await recordPayouts(rpc, result);
        summary.processed++;
      } catch (error) {
        console.error(`[tick] ${key}`, error);
        summary.failed++;
      }
    }
  } catch (error) {
    console.error("[tick] giveaway scan", error);
    return Response.json({ error: "Giveaway scan failed.", ...summary }, { status: 500 });
  }
  return Response.json(summary, { status: summary.failed ? 500 : 200 });
}
