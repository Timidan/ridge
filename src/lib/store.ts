import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Art } from "./world-api.ts";

// Addresses and base-unit amounts are strings so the archive survives a JSON round trip.
export type GiveawayRecord = {
  address: string;
  creator: string;
  mint: string;
  gate: string;
  id: string;
  amountEach: string;
  maxClaims: number;
  claimed: number;
  claimEnd: string;
  locked: string;
  claimants: string[];
  team: string | null;
  side: string | null;
  market: string | null;
  yesPays: number | null;
  yesPaysIndicative: number | null;
  disputeWindow: number | null;
  /** Unix seconds when Ridge first observed the posted and settled results. */
  postedAt: number | null;
  settledAt: number | null;
  payouts: Record<string, { signature: string; amount: string }>;
  closedAt: number | null;
  finalClaimsRead?: boolean;
  art?: Art;
  /** Each claim's transaction and block time, and the lock's transaction, once looked up (lib/receipts.ts). */
  claimTx?: Record<string, { signature: string; time: number | null }>;
  lockTx?: string;
};

const storePath = () => join(process.env.DATA_DIR ?? "data", "giveaways.json");

export function readStore(): Record<string, GiveawayRecord> {
  try {
    return JSON.parse(readFileSync(storePath(), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

// A synchronous read-modify-rename keeps page reads and ticks from overwriting each other in this server process.
export function updateRecord(address: string, update: (current: GiveawayRecord | undefined) => GiveawayRecord): GiveawayRecord {
  const records = readStore();
  const next = update(records[address]);
  if (next === records[address]) return next;
  records[address] = next;
  const file = storePath();
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(records), "utf8");
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    throw error;
  }
  return next;
}
