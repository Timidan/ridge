import { type Connection, PublicKey } from "@solana/web3.js";
import type { GiveawayPage } from "./giveaways.ts";
import { CASH_MINT, tokenAccount } from "./program.ts";
import { type GiveawayRecord, updateRecord } from "./store.ts";
import { WORLD_AUTHORITY, worldOutcome } from "./world.ts";
import { worldLive } from "./world-api.ts";

export function snapshot(page: Pick<GiveawayPage, "address" | "giveaway" | "team" | "side" | "locked" | "claimants">) {
  const g = page.giveaway;
  const address = page.address.toBase58();
  return updateRecord(address, (current) => {
    const claimants = [...new Set([...(current?.claimants ?? []), ...page.claimants.map((c) => c.toBase58())])];
    return {
      market: null,
      yesPays: null,
      yesPaysIndicative: null,
      disputeWindow: null,
      postedAt: null,
      settledAt: null,
      closedAt: null,
      payouts: {},
      ...current,
      address,
      creator: g.creator.toBase58(),
      mint: g.mint.toBase58(),
      gate: g.gate.toBase58(),
      id: String(g.id),
      amountEach: String(g.amountEach),
      maxClaims: g.maxClaims,
      claimEnd: String(g.claimEnd),
      claimed: Math.max(current?.claimed ?? 0, g.claimed, claimants.length),
      claimants,
      locked: current && (current.closedAt !== null || current.claimed > g.claimed) ? current.locked : String(page.locked),
      team: page.team ?? current?.team ?? null,
      side: current?.market ? current.side : page.side ?? current?.side ?? null,
    };
  });
}

export async function recordResult(connection: Connection, record: GiveawayRecord) {
  if (record.yesPays !== null) return record;
  const outcome = await worldOutcome(connection, new PublicKey(record.mint));
  if (!outcome) {
    // World closes its market account once it has settled and paid. A giveaway already checked as a World market
    // then takes the result from World's own record of it, or it would never show as settled.
    if (!record.market) return record;
    const live = await worldLive(record.mint).catch(() => null);
    if (live?.timing.status !== "finalized" || !live.result) return record;
    const seen = Math.floor(Date.now() / 1000);
    // ponytail: Ridge only buys YES tokens, so the market found by its YES mint is this giveaway's; a NO-side prize
    // would need World's NO mint in the lookup.
    const yesPays = live.result === "yes" ? 1 : 0;
    return updateRecord(record.address, (current = record) =>
      current.yesPays !== null ? current : { ...current, yesPays, postedAt: current.postedAt ?? seen, settledAt: current.settledAt ?? seen },
    );
  }
  const { market, side, state } = outcome;
  const seen = Math.floor(Date.now() / 1000);
  return updateRecord(record.address, (current = record) => {
    if (current.yesPays !== null) return current;
    return {
      ...current,
      market: market.toBase58(),
      side,
      disputeWindow: state.disputeWindow,
      yesPaysIndicative: state.yesPaysIndicative ?? current.yesPaysIndicative,
      postedAt: current.postedAt ?? (state.yesPaysIndicative === null ? null : seen),
      yesPays: state.yesPays,
      settledAt: current.settledAt ?? (state.yesPays === null ? null : seen),
    };
  });
}

/** World reports the YES rate in basis points. Keep the share itself in integer base units. */
export function shareValue(amountEach: bigint, side: string, yesPays: number): bigint {
  const yesBps = BigInt(Math.round(yesPays * 10_000));
  return amountEach * (side === "No" ? 10_000n - yesBps : yesBps) / 10_000n;
}

type Balance = { accountIndex: number; mint: string; uiTokenAmount: { amount: string } };
type Keys = readonly (string | PublicKey)[];
type CrankTransaction = {
  transaction: { message: { header: { numRequiredSignatures: number }; accountKeys?: Keys; staticAccountKeys?: Keys } };
  meta: {
    err: unknown;
    preTokenBalances?: readonly Balance[] | null;
    postTokenBalances?: readonly Balance[] | null;
    loadedAddresses?: { writable: Keys; readonly: Keys };
  } | null;
};

/** The CASH credited by a successful World crank to this holder's account, in base units. */
export function parsePayout(tx: CrankTransaction, mint: string, outcomeAccount: string, cashAccount: string): bigint | null {
  const { meta, transaction: { message } } = tx;
  if (meta?.err !== null || !meta.preTokenBalances || !meta.postTokenBalances) return null;
  const keys = (message.staticAccountKeys ?? message.accountKeys ?? []).map(String);
  if (!keys.slice(0, message.header.numRequiredSignatures).includes(WORLD_AUTHORITY.toBase58())) return null;
  if (meta.loadedAddresses) keys.push(...meta.loadedAddresses.writable.map(String), ...meta.loadedAddresses.readonly.map(String));

  const pre = meta.preTokenBalances;
  const post = meta.postTokenBalances;
  const balance = (rows: readonly Balance[], mint: string, index: number) =>
    BigInt(rows.find((row) => row.accountIndex === index && row.mint === mint)?.uiTokenAmount.amount ?? "0");
  const outcomeIndex = keys.indexOf(outcomeAccount);
  const burned = balance(pre, mint, outcomeIndex);
  if (burned === 0n || balance(post, mint, outcomeIndex) !== 0n) return null;
  // A transfer to another token account can empty a holder's account without burning the tokens.
  const total = (rows: readonly Balance[]) => rows.reduce(
    (sum, row) => row.mint === mint ? sum + BigInt(row.uiTokenAmount.amount) : sum, 0n,
  );
  if (total(pre) - total(post) < burned) return null;
  const cashIndex = keys.indexOf(cashAccount);
  const cash = CASH_MINT.toBase58();
  const paid = balance(post, cash, cashIndex) - balance(pre, cash, cashIndex);
  return paid > 0n ? paid : null;
}

async function findPayout(connection: Connection, owner: PublicKey, mint: PublicKey) {
  const [outcome, cash] = await Promise.all([tokenAccount(owner, mint), tokenAccount(owner, CASH_MINT)]);
  let before: string | undefined;
  const limit = 100;
  for (;;) {
    const signatures = await connection.getSignaturesForAddress(outcome, { before, limit });
    for (const { signature, err } of signatures) {
      if (err) continue;
      const tx = await connection.getTransaction(signature, { maxSupportedTransactionVersion: 0 });
      if (!tx) continue;
      const amount = parsePayout(tx, mint.toBase58(), outcome.toBase58(), cash.toBase58());
      if (amount !== null) return { signature, amount: String(amount) };
    }
    if (signatures.length < limit) return null;
    before = signatures[signatures.length - 1].signature;
  }
}

export async function recordPayouts(connection: Connection, record: GiveawayRecord) {
  if (record.yesPays === null || !record.side || record.yesPays === (record.side === "No" ? 1 : 0)) return record;
  const mint = new PublicKey(record.mint);
  const errors: unknown[] = [];
  for (const owner of [...record.claimants, record.address]) {
    if (record.payouts[owner]) continue;
    let payout;
    try {
      payout = await findPayout(connection, new PublicKey(owner), mint);
    } catch (error) {
      errors.push(error);
      continue;
    }
    if (payout) {
      record = updateRecord(record.address, (current = record) =>
        current.payouts[owner] ? current : { ...current, payouts: { ...current.payouts, [owner]: payout } },
      );
    }
  }
  if (errors.length) throw new AggregateError(errors, "Could not read every holder's payout history.");
  return record;
}
