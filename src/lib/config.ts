import { Connection, Keypair, PublicKey } from "@solana/web3.js";

// Server-side settings. Each is read when it is needed, so a missing one fails the request that needs it, by name.

const need = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

export const connection = () => new Connection(need("RPC_URL"), "confirmed");
export const programId = () => new PublicKey(need("PROGRAM_ID"));
/** The RPC address the browser sends a signed claim to. */
export const publicRpc = () => process.env.NEXT_PUBLIC_RPC_URL ?? need("RPC_URL");
/** The giveaway shown on the home page. */
export const featured = () => (process.env.FEATURED_GIVEAWAY ? new PublicKey(process.env.FEATURED_GIVEAWAY) : null);
/** True when the chain is a local one, which no public explorer can show. Judged by the server's own RPC: the
 * browser's may be this site's /api/rpc, which says nothing about the chain behind it. */
export const isLocal = () => /\/\/(127\.0\.0\.1|localhost)[:/]/.test(need("RPC_URL"));
/**
 * True on Solana devnet. World has no positions anyone can hold there (checked 4 Dec 2026: none of 400 sampled outcome
 * mints had any supply) and CASH does not exist, so Ridge runs as a practice with its own test token: no World check,
 * no country check, no CASH accounts, and the page says nothing is paid out.
 */
export const isPractice = () => /devnet/.test(need("RPC_URL"));
/** Where World's markets live: mainnet, even for the practice, whose creator page lists World's real games. */
export const worldConnection = () => (isPractice() ? new Connection(process.env.WORLD_RPC_URL ?? "https://api.mainnet-beta.solana.com", "confirmed") : connection());
/** A throwaway wallet for trying a claim on a local chain. Never offered against any other chain. */
export const testWallet = () => (isLocal() ? (process.env.TEST_WALLET ?? null) : null);
/** A throwaway creator wallet holding World tokens on a local chain, for trying the lock page. Local only. */
export const testCreator = () => (isLocal() ? (process.env.TEST_CREATOR ?? null) : null);
/** This site's gate, as an address. A giveaway that names it is claimed here at no cost to the visitor. */
export async function gateAddress() {
  const secret = process.env.GATE_SECRET;
  return secret ? (await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret) as number[]))).publicKey.toBase58() : null;
}
