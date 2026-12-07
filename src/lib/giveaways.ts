import { type AccountInfo, type Connection, PublicKey, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import { decodeGiveaway, tokenAccount, type Giveaway } from "./program.ts";
import { snapshot } from "./results.ts";
import { readStore, updateRecord, type GiveawayRecord } from "./store.ts";
import { tokenMeta } from "./token-meta.ts";
import { worldOutcome } from "./world.ts";
import { type Art, worldArt } from "./world-api.ts";

export type GiveawayPage = Pick<GiveawayRecord, "market" | "yesPays" | "yesPaysIndicative" | "disputeWindow" | "postedAt" | "settledAt" | "payouts" | "closedAt"> & {
  address: PublicKey;
  giveaway: Giveaway;
  /** From World's token name, e.g. "Tottenham Hotspur" and "Yes". Null if the name was never observed. */
  team: string | null;
  side: string | null;
  /** Outcome tokens still in the vault, in base units (six decimals). */
  locked: bigint;
  claimants: PublicKey[];
  /** The chain's own clock, in Unix seconds. The program compares this, not the server's clock, with the deadline. */
  now: number;
  /** True once the prize has been checked as a World outcome token (World's program, authority and CASH). */
  world: boolean;
  /** World's crest, colour and match for the team, once seen. */
  art: Art | null;
};

/** The wallets that have claimed from a giveaway. Each claim leaves a 64-byte receipt: giveaway, then claimant. */
export async function claimsOf(connection: Connection, program: PublicKey, giveaway: PublicKey) {
  const receipts = await connection.getProgramAccounts(program, {
    filters: [{ dataSize: 64 }, { memcmp: { offset: 0, bytes: giveaway.toBase58() } }],
  });
  return receipts.map((r) => new PublicKey(r.account.data.subarray(32, 64)));
}

/** The tick already has the live accounts from its program scan. A page looks up just its own. */
export async function readGiveawayRecord(connection: Connection, program: PublicKey, address: PublicKey, listedAccount?: AccountInfo<Uint8Array>) {
  let account = listedAccount;
  if (!account) {
    const key = address.toBase58();
    const stored = readStore()[key];
    if (stored?.closedAt != null) return stored;
    const live = await connection.getAccountInfo(address);
    if (!live) {
      if (!stored) return null;
      return updateRecord(key, (current = stored) => ({
        ...current,
        closedAt: current.closedAt ?? Math.floor(Date.now() / 1000),
      }));
    }
    account = live;
  }
  const giveaway = account.owner.equals(program) ? decodeGiveaway(account.data) : null;
  if (!giveaway) return null;
  const [mint, vault, claimants] = await Promise.all([
    connection.getAccountInfo(giveaway.mint),
    connection.getAccountInfo(await tokenAccount(address, giveaway.mint)),
    claimsOf(connection, program, address),
  ]);
  const meta = mint ? tokenMeta(mint.data) : null;
  const name = meta?.name ?? null;
  const parts = name?.match(/^(.*) \((Yes|No)\)$/);
  // A token's name is set by whoever made it. Only World's own market can say the prize is a World position,
  // so check it once, the first time the giveaway is read, and keep the market's address.
  const known = readStore()[address.toBase58()]?.market;
  const outcome = !known && mint ? await worldOutcome(connection, giveaway.mint, mint.data) : null;
  if (outcome) {
    snapshot({ address, giveaway, team: parts ? parts[1] : name, side: outcome.side, locked: 0n, claimants });
    updateRecord(address.toBase58(), (current) => ({ ...current!, market: outcome.market.toBase58(), side: outcome.side, disputeWindow: outcome.state.disputeWindow }));
  }
  const record = snapshot({
    address,
    giveaway,
    team: parts ? parts[1] : name,
    side: parts ? parts[2] : null,
    locked: vault ? new DataView(vault.data.buffer, vault.data.byteOffset, vault.data.byteLength).getBigUint64(64, true) : 0n,
    claimants,
  });
  // World's crest, colour and match, kept once found: World stops listing a match soon after it is played. A devnet
  // test token carries the World YES mint it stands in for as its URI; a World token is looked up by its own mint.
  if (!record.art) {
    const key = meta?.uri && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(meta.uri) ? meta.uri : record.mint;
    const art = await worldArt(key).catch(() => null);
    if (art) return updateRecord(record.address, (current) => ({ ...current!, art }));
  }
  return record;
}

/** The chain's own clock in Unix seconds, from the clock sysvar (its unix_timestamp sits at byte 32). */
async function chainNow(connection: Connection) {
  const clock = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY);
  return clock ? Number(new DataView(clock.data.buffer, clock.data.byteOffset, clock.data.byteLength).getBigInt64(32, true)) : null;
}

export async function readGiveaway(connection: Connection, program: PublicKey, address: PublicKey): Promise<GiveawayPage | null> {
  const [record, clock] = await Promise.all([readGiveawayRecord(connection, program, address), chainNow(connection).catch(() => null)]);
  if (!record) return null;
  const now = record.closedAt === null ? clock : null;
  return {
    address,
    giveaway: {
      creator: new PublicKey(record.creator),
      mint: new PublicKey(record.mint),
      gate: new PublicKey(record.gate),
      id: BigInt(record.id),
      amountEach: BigInt(record.amountEach),
      maxClaims: record.maxClaims,
      claimed: record.claimed,
      claimEnd: BigInt(record.claimEnd),
    },
    team: record.team,
    side: record.side,
    locked: record.closedAt == null ? BigInt(record.locked) : 0n,
    claimants: record.claimants.map((key) => new PublicKey(key)),
    market: record.market,
    yesPays: record.yesPays,
    yesPaysIndicative: record.yesPaysIndicative,
    disputeWindow: record.disputeWindow,
    postedAt: record.postedAt,
    settledAt: record.settledAt,
    payouts: record.payouts,
    closedAt: record.closedAt,
    now: Number(now ?? Math.floor(Date.now() / 1000)),
    world: record.market != null,
    art: record.art ?? null,
  };
}

/** A giveaway as the home page lists it. */
export type Listed = {
  address: string;
  team: string | null;
  side: string | null;
  amountEach: string;
  maxClaims: number;
  claimed: number;
  claimEnd: number;
  art: Art | null;
  /** World's YES mint for the team: the prize's own mint, or for a devnet test token the World mint it stands in for. */
  worldMint: string;
};
let listed: { at: number; rows: Listed[] } | null = null;
let listing: Promise<Listed[]> | null = null;

/** One program scan and one read of the giveaways' mints, with World's art for each, soonest to close first. */
async function loadListed(connection: Connection, program: PublicKey, gate: string | null): Promise<Listed[]> {
  const accounts = await connection.getProgramAccounts(program, { filters: [{ dataSize: 130 }] });
  const live = accounts.flatMap(({ pubkey, account }) => {
    const g = decodeGiveaway(account.data);
    return g && (!gate || g.gate.toBase58() === gate) ? [{ address: pubkey.toBase58(), g }] : [];
  });
  const mints = [...new Set(live.map(({ g }) => g.mint.toBase58()))];
  const meta = new Map<string, ReturnType<typeof tokenMeta>>();
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100);
    (await connection.getMultipleAccountsInfo(batch.map((m) => new PublicKey(m)))).forEach((info, j) => meta.set(batch[j], info ? tokenMeta(info.data) : null));
  }
  const store = readStore();
  const rows = await Promise.all(
    live.map(async ({ address, g }): Promise<Listed> => {
      const m = meta.get(g.mint.toBase58());
      const parts = m?.name.match(/^(.*) \((Yes|No)\)$/);
      const key = m?.uri && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m.uri) ? m.uri : g.mint.toBase58();
      const art = store[address]?.art ?? (await worldArt(key).catch(() => null));
      // The name saved when the giveaway was first read comes first: once World settles a market its token's own
      // name can no longer be read, and the list would say "the team".
      const team = store[address]?.team ?? (parts ? parts[1] : (m?.name ?? null));
      const side = store[address]?.side ?? (parts ? parts[2] : null);
      return { address, team, side, amountEach: String(g.amountEach), maxClaims: g.maxClaims, claimed: g.claimed, claimEnd: Number(g.claimEnd), art, worldMint: key };
    }),
  );
  return rows.sort((a, b) => a.claimEnd - b.claimEnd);
}

/** Where a listed giveaway stands: still taking claims, every share claimed, or past its claim deadline. */
export type ListState = "open" | "full" | "closed";

/**
 * Giveaways this site's gate serves that take claims, are fully claimed, or closed within the last day (the match and
 * World's payout are still to come), each with its state: open ones first, soonest to close first. Kept for 20 seconds; past
 * that the kept list is still served while one shared scan fetches the next, so a visitor never waits on the RPC
 * once the first list has arrived. The home page costs the RPC the same however many giveaways there are.
 */
export async function openGiveaways(connection: Connection, program: PublicKey, gate: string | null): Promise<(Listed & { state: ListState; ended: boolean })[]> {
  const now = Date.now() / 1000;
  const refresh = () =>
    (listing ??= loadListed(connection, program, gate)
      .then((rows) => ((listed = { at: Date.now(), rows }), rows))
      .finally(() => (listing = null)));
  if (!listed) await refresh();
  else if (Date.now() - listed.at > 20_000) refresh().catch(() => {});
  if (!listed) return [];
  // A sold-out giveaway says so even after its deadline: that is the news, and `ended` still tells the time.
  const state = (r: Listed): ListState => (r.claimed >= r.maxClaims ? "full" : r.claimEnd <= now ? "closed" : "open");
  const rank = { open: 0, full: 1, closed: 2 };
  return listed.rows
    .filter((r) => r.claimEnd > now - 86_400)
    .map((r) => ({ ...r, state: state(r), ended: r.claimEnd <= now }))
    .sort((a, b) => rank[a.state] - rank[b.state] || a.claimEnd - b.claimEnd);
}
