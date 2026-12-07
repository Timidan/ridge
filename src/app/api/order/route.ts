import { PublicKey } from "@solana/web3.js";
import { connection } from "@/lib/config";
import { restricted } from "@/lib/gate";
import { UserError, clientOf, limit, route } from "@/lib/http";
import { canBuy, order } from "@/lib/world-api";
import { worldOutcome } from "@/lib/world";

// GET ?mint=<outcome token>&lamports=<SOL in>[&wallet=<address>] -> World's order: the price, and with a wallet the
// transaction for it to sign. Only SOL in and only World outcome tokens on games still to be played, so this key is
// not a general swap API.

const MIN = 1_000_000n; // 0.001 SOL
const MAX = 10_000_000_000n; // 10 SOL

export const GET = route(async (request) => {
  // Cloudflare sets this header; ALLOW_ANY_COUNTRY is for local runs, where nothing sets it.
  if (!process.env.ALLOW_ANY_COUNTRY && restricted(request.headers.get("cf-ipcountry"))) {
    throw new UserError("World is not available in your country.", 451);
  }
  if (!canBuy()) throw new UserError("Buying on World is not set up on this site.", 404);
  limit(`order:${clientOf(request)}`, 20, 60);
  const q = new URL(request.url).searchParams;
  let mint: PublicKey;
  let wallet: string | undefined;
  try {
    mint = new PublicKey(q.get("mint") ?? "");
    wallet = q.get("wallet") ? new PublicKey(q.get("wallet")!).toBase58() : undefined;
  } catch {
    throw new UserError("Send a valid token and wallet address.");
  }
  const lamports = /^\d{1,12}$/.test(q.get("lamports") ?? "") ? BigInt(q.get("lamports")!) : 0n;
  if (lamports < MIN || lamports > MAX) throw new UserError("Spend between 0.001 and 10 SOL.");
  const outcome = await worldOutcome(connection(), mint);
  if (!outcome || outcome.state.yesPays != null || outcome.state.yesPaysIndicative != null) {
    throw new UserError("That is not a World position on a game still to be played.");
  }
  const { ok, data } = await order(mint.toBase58(), lamports, wallet);
  if (!ok || !data?.minOutAmount) {
    // World's own wording is for developers; the server log keeps it, the creator gets a plain line.
    console.error("World order refused:", data?.msg ?? data?.error ?? data);
    throw new UserError("World didn’t give a price. Try again.", 502);
  }
  const { inAmount, outAmount, minOutAmount, transaction, lastValidBlockHeight } = data;
  return Response.json({ inAmount, outAmount, minOutAmount, transaction, lastValidBlockHeight });
});
