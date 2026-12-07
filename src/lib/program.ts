import { type Connection, PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

// Client side of programs/giveaway. Byte layouts here must match src/lib.rs there.

export const TOKEN_2022 = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
export const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
export const CASH_MINT = new PublicKey("CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH");
export const NO_GATE = new PublicKey(new Uint8Array(32));

export type Giveaway = {
  creator: PublicKey;
  mint: PublicKey;
  /** All zeros means anyone may claim. */
  gate: PublicKey;
  id: bigint;
  amountEach: bigint;
  maxClaims: number;
  claimed: number;
  /** Unix seconds. Claims stop after this; the creator can close after it. */
  claimEnd: bigint;
};

const text = (s: string) => new TextEncoder().encode(s);
const u64 = (n: bigint) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, n, true);
  return b;
};
const meta = (pubkey: PublicKey, isWritable: boolean, isSigner = false) => ({ pubkey, isWritable, isSigner });
const first = async (seeds: Uint8Array[], program: PublicKey) => (await PublicKey.findProgramAddress(seeds, program))[0];

export const giveawayAddress = (program: PublicKey, creator: PublicKey, id: bigint) =>
  first([text("giveaway"), creator.toBytes(), u64(id)], program);

export const receiptAddress = (program: PublicKey, giveaway: PublicKey, claimant: PublicKey) =>
  first([text("claim"), giveaway.toBytes(), claimant.toBytes()], program);

/** The Token-2022 associated account of `owner` for `mint`. Outcome tokens and CASH are both Token-2022. */
export const tokenAccount = (owner: PublicKey, mint: PublicKey) =>
  first([owner.toBytes(), TOKEN_2022.toBytes(), mint.toBytes()], ATA_PROGRAM);

/** Creates `owner`'s token account for `mint` if it does not exist yet. `payer` pays the rent. */
async function ensureTokenAccount(payer: PublicKey, owner: PublicKey, mint: PublicKey) {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      meta(payer, true, true),
      meta(await tokenAccount(owner, mint), true),
      meta(owner, false),
      meta(mint, false),
      meta(SystemProgram.programId, false),
      meta(TOKEN_2022, false),
    ],
    data: Buffer.from([1]), // CreateIdempotent
  });
}

/**
 * What the gate spends on one claim it sponsors: rent for the claim's receipt (64 bytes), the follower's outcome token
 * account (170) and CASH account (175), plus two signature fees. Read from the chain, since rent differs between
 * clusters (mainnet: 4,038,440 lamports on 4 Dec 2026; the local validator: 5,539,280).
 */
export async function claimCost(connection: Connection) {
  const rent = await Promise.all([64, 170, 175].map((bytes) => connection.getMinimumBalanceForRentExemption(bytes)));
  return rent.reduce((sum, lamports) => sum + BigInt(lamports), 10_000n);
}

/**
 * Lock `amountEach * maxClaims` outcome tokens from the creator's wallet. With a gate and `gateFunding` (see
 * `claimCost`), the creator also sends the gate that much SOL per share, so followers claim for free and the site
 * pays nothing.
 */
export async function createInstructions(a: {
  program: PublicKey;
  creator: PublicKey;
  id: bigint;
  mint: PublicKey;
  amountEach: bigint;
  maxClaims: number;
  claimEnd: bigint;
  gate?: PublicKey;
  /** Lamports per share to send the gate. */
  gateFunding?: bigint;
  /** False on devnet, where CASH does not exist; see `isPractice`. */
  cash?: boolean;
}) {
  const giveaway = await giveawayAddress(a.program, a.creator, a.id);
  const fund =
    a.gate && !a.gate.equals(NO_GATE) && a.gateFunding
      ? [SystemProgram.transfer({ fromPubkey: a.creator, toPubkey: a.gate, lamports: a.gateFunding * BigInt(a.maxClaims) })]
      : [];
  const data = new Uint8Array(61);
  const view = new DataView(data.buffer);
  data[0] = 0;
  view.setBigUint64(1, a.id, true);
  view.setBigUint64(9, a.amountEach, true);
  view.setUint32(17, a.maxClaims, true);
  view.setBigInt64(21, a.claimEnd, true);
  data.set((a.gate ?? NO_GATE).toBytes(), 29);
  return {
    giveaway,
    instructions: [
      ...fund,
      await ensureTokenAccount(a.creator, giveaway, a.mint),
      // If the market settles while tokens are still locked, World pays their CASH here and `close` returns it.
      ...(a.cash === false ? [] : [await ensureTokenAccount(a.creator, giveaway, CASH_MINT)]),
      new TransactionInstruction({
        programId: a.program,
        keys: [
          meta(a.creator, true, true),
          meta(giveaway, true),
          meta(a.mint, false),
          meta(await tokenAccount(a.creator, a.mint), true),
          meta(await tokenAccount(giveaway, a.mint), true),
          meta(TOKEN_2022, false),
          meta(SystemProgram.programId, false),
        ],
        data: Buffer.from(data),
      }),
    ],
  };
}

/**
 * Take one share. Also creates the claimant's CASH account: World pays winners into it at settlement and does not
 * create it for a position that arrived by transfer. `payer` covers the account rent, so a claimant with an empty
 * wallet can still claim; it defaults to the claimant.
 */
export async function claimInstructions(a: {
  program: PublicKey;
  claimant: PublicKey;
  giveaway: PublicKey;
  mint: PublicKey;
  gate?: PublicKey;
  payer?: PublicKey;
  cash?: boolean;
}) {
  const payer = a.payer ?? a.claimant;
  const keys = [
    meta(a.claimant, false, true),
    meta(payer, true, true),
    meta(a.giveaway, true),
    meta(await receiptAddress(a.program, a.giveaway, a.claimant), true),
    meta(a.mint, false),
    meta(await tokenAccount(a.giveaway, a.mint), true),
    meta(await tokenAccount(a.claimant, a.mint), true),
    meta(TOKEN_2022, false),
    meta(SystemProgram.programId, false),
  ];
  if (a.gate && !a.gate.equals(NO_GATE)) keys.push(meta(a.gate, false, true));
  return [
    await ensureTokenAccount(payer, a.claimant, a.mint),
    ...(a.cash === false ? [] : [await ensureTokenAccount(payer, a.claimant, CASH_MINT)]),
    new TransactionInstruction({ programId: a.program, keys, data: Buffer.from([1]) }),
  ];
}

/** After the deadline (or once every share is taken): unclaimed tokens, and any CASH World paid the vault, go back. */
export async function closeInstructions(a: { program: PublicKey; creator: PublicKey; giveaway: PublicKey; mint: PublicKey; cash?: boolean }) {
  // The program checks CASH's address even where CASH does not exist, and skips the vault's CASH account when empty.
  return [
    await ensureTokenAccount(a.creator, a.creator, a.mint),
    ...(a.cash === false ? [] : [await ensureTokenAccount(a.creator, a.creator, CASH_MINT)]),
    new TransactionInstruction({
      programId: a.program,
      keys: [
        meta(a.creator, true, true),
        meta(a.giveaway, true),
        meta(a.mint, false),
        meta(await tokenAccount(a.giveaway, a.mint), true),
        meta(await tokenAccount(a.creator, a.mint), true),
        meta(TOKEN_2022, false),
        meta(CASH_MINT, false),
        meta(await tokenAccount(a.giveaway, CASH_MINT), true),
        meta(await tokenAccount(a.creator, CASH_MINT), true),
      ],
      data: Buffer.from([2]),
    }),
  ];
}

/** Read a giveaway account. Returns null if the bytes are not one. */
export function decodeGiveaway(data: Uint8Array): Giveaway | null {
  if (data.length !== 130 || data[0] !== 1) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const key = (at: number) => new PublicKey(data.slice(at, at + 32));
  return {
    creator: key(2),
    mint: key(34),
    gate: key(66),
    id: view.getBigUint64(98, true),
    amountEach: view.getBigUint64(106, true),
    maxClaims: view.getUint32(114, true),
    claimed: view.getUint32(118, true),
    claimEnd: view.getBigInt64(122, true),
  };
}
