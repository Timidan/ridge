import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { isPractice } from "@/lib/config";
import { restricted, sponsoredClaim } from "@/lib/gate";
import { UserError, body, clientOf, limit, route } from "@/lib/http";

// POST { giveaway, claimant } -> { transaction, blockhash, lastValidBlockHeight }
// The transaction is the claim, paid for and signed by the gate. The claimant's wallet signs it and sends it.

const key = (value: unknown, name: string) => {
  try {
    return new PublicKey(String(value));
  } catch {
    throw new UserError(`Send a valid ${name} address.`);
  }
};
const setting = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

export const POST = route(async (request) => {
  // Cloudflare sets this header. ALLOW_ANY_COUNTRY is for local development only, where nothing sets it. The devnet
  // practice offers no World position, so World's country list does not apply to it.
  const practice = isPractice();
  if (!practice && !process.env.ALLOW_ANY_COUNTRY && restricted(request.headers.get("cf-ipcountry"))) {
    throw new UserError("Claims are not available in your country.", 451);
  }
  limit(`claim:${clientOf(request)}`, 5, 60);
  const data = await body(request);
  const signed = await sponsoredClaim({
    connection: new Connection(setting("RPC_URL"), "confirmed"),
    gate: await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(setting("GATE_SECRET")) as number[])),
    program: key(setting("PROGRAM_ID"), "program"),
    giveaway: key(data.giveaway, "giveaway"),
    claimant: key(data.claimant, "wallet"),
    cash: !practice,
  });
  // The block height is a bigint, which JSON cannot carry.
  return Response.json({ ...signed, lastValidBlockHeight: Number(signed.lastValidBlockHeight) });
});
