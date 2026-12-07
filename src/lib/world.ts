import { type Connection, PublicKey } from "@solana/web3.js";

// Reads World's accounts. World publishes no interface file; these offsets are from its Onchain Reference
// (docs.world.xyz/concepts/onchain-reference, read 4 Dec 2026), and world.test.ts checks them against a live account.

export const WORLD_PROGRAM = new PublicKey("prediCtPZCttYMvm2W3PtxmMxLmT1dtN7riU6Cxh6tM");
/** World's docs: only trust markets whose authority is this. */
export const WORLD_AUTHORITY = new PublicKey("DDucv2DeUsTsg1rfAcWAnUSUVpqfdHEzxX66ARB2JYVg");
const CASH = new PublicKey("CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH");

const MARKET_LEN = 320;
const MARKET_TAG = [219, 190, 213, 55, 0, 227, 198, 154];
const NOT_POSTED = 65535;

export type Market = {
  authority: PublicKey;
  settlementMint: PublicKey;
  yesMint: PublicKey;
  noMint: PublicKey;
  /** Null until World settles the market. After that, the CASH one YES token pays, from 0 to 1. */
  yesPays: number | null;
  /** The result World posted at full time, before its dispute window ends. Null when none is posted. */
  yesPaysIndicative: number | null;
  /** Seconds World waits after posting a result before it settles. */
  disputeWindow: number;
};

/** Read a market account. Returns null if the bytes are not one. */
export function decodeMarket(data: Uint8Array): Market | null {
  if (data.length !== MARKET_LEN || MARKET_TAG.some((byte, i) => data[i] !== byte)) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const key = (at: number) => new PublicKey(data.slice(at, at + 32));
  const settled = view.getBigUint64(176, true) !== 0n;
  const indicative = view.getUint16(186, true);
  return {
    authority: key(8),
    settlementMint: key(40),
    yesMint: key(72),
    noMint: key(104),
    yesPays: settled ? view.getUint16(184, true) / 10_000 : null,
    yesPaysIndicative: indicative === NOT_POSTED ? null : indicative / 10_000,
    disputeWindow: view.getUint32(200, true),
  };
}

/** The permanent delegate named on a Token-2022 mint, or null. On a World outcome mint it is the market. */
export function permanentDelegate(mint: Uint8Array): PublicKey | null {
  const view = new DataView(mint.buffer, mint.byteOffset, mint.byteLength);
  // Extensions follow the 165-byte base and one account-type byte, each as: type u16, length u16, body.
  for (let at = 166; at + 4 <= mint.length; ) {
    const type = view.getUint16(at, true);
    const length = view.getUint16(at + 2, true);
    if (type === 0) break;
    if (type === 12) return at + 36 <= mint.length ? new PublicKey(mint.slice(at + 4, at + 36)) : null;
    at += 4 + length;
  }
  return null;
}

export type WorldOutcome = { market: PublicKey; state: Market; side: "Yes" | "No" };

/**
 * The World market behind an outcome mint, checked the way World's docs ask: owned by World's program, World's
 * authority, settled in CASH, and naming this mint as its YES or NO side. Null for any other token, or once World
 * has closed the market after paying everyone.
 */
export async function worldOutcome(connection: Connection, mint: PublicKey, mintData?: Uint8Array): Promise<WorldOutcome | null> {
  const data = mintData ?? (await connection.getAccountInfo(mint))?.data;
  const delegate = data && permanentDelegate(data);
  if (!delegate) return null;
  const account = await connection.getAccountInfo(delegate);
  if (!account?.owner.equals(WORLD_PROGRAM)) return null;
  const state = decodeMarket(account.data);
  if (!state || !state.authority.equals(WORLD_AUTHORITY) || !state.settlementMint.equals(CASH)) return null;
  const side = state.yesMint.equals(mint) ? "Yes" : state.noMint.equals(mint) ? "No" : null;
  return side ? { market: delegate, state, side } : null;
}
