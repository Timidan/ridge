import { type Connection, PublicKey } from "@solana/web3.js";
import { receiptAddress } from "@/lib/program";
import { readStore, updateRecord } from "@/lib/store";

// Each claim's transaction and time, and the lock's: what the giveaway page links to as receipts. Read from the chain
// once (a claim's receipt account has one transaction, the claim; the giveaway's oldest is the lock) and kept in the
// giveaway's record, since none of it ever changes.

export type ClaimReceipt = { wallet: string; signature: string | null; time: number | null };

// ponytail: at most 12 claims are looked up per page view, so a busy giveaway's feed fills in over a few views.
const PER_VIEW = 12;

export async function receipts(connection: Connection, program: PublicKey, address: PublicKey): Promise<{ lock: string | null; claims: ClaimReceipt[] }> {
  const key = address.toBase58();
  const record = readStore()[key];
  if (!record) return { lock: null, claims: [] };
  const known = record.claimTx ?? {};
  const found = await Promise.all(
    record.claimants
      .filter((wallet) => !known[wallet])
      .slice(0, PER_VIEW)
      .map(async (wallet) => {
        try {
          const [first] = await connection.getSignaturesForAddress(await receiptAddress(program, address, new PublicKey(wallet)), { limit: 1 });
          return first ? ([wallet, { signature: first.signature, time: first.blockTime == null ? null : Number(first.blockTime) }] as const) : null;
        } catch {
          return null;
        }
      }),
  );
  let lock = record.lockTx ?? null;
  if (!lock) {
    // Newest first, so the lock is the last one; a giveaway never gathers anything near a thousand transactions.
    lock = (await connection.getSignaturesForAddress(address, { limit: 1000 }).catch(() => [])).at(-1)?.signature ?? null;
  }
  const fresh = Object.fromEntries(found.filter((f) => f !== null));
  if (Object.keys(fresh).length || (lock && lock !== record.lockTx)) {
    updateRecord(key, (current) => ({ ...current!, claimTx: { ...current!.claimTx, ...fresh }, lockTx: lock ?? current!.lockTx }));
  }
  const all = { ...known, ...fresh };
  const claims = record.claimants.map((wallet) => ({ wallet, signature: all[wallet]?.signature ?? null, time: all[wallet]?.time ?? null }));
  // Newest first; a claim not looked up yet goes last.
  return { lock, claims: claims.sort((a, b) => (b.time ?? 0) - (a.time ?? 0)) };
}
