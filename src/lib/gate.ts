import { type Connection, type Keypair, type PublicKey, Transaction } from "@solana/web3.js";
import { UserError } from "./http.ts";
import { claimInstructions, decodeGiveaway, receiptAddress } from "./program.ts";

// The gate is this site's own key. A giveaway that names it can only be claimed with its signature, and it pays
// the claim's fee and account rent, so a follower with an empty wallet can claim. It never holds the prize.

// World's builder terms make the interface block these countries (docs.world.xyz/countries, read 3 Dec 2026).
// ponytail: country level only. Sanctioned regions inside a country (Crimea, Donetsk, Luhansk) need a region lookup.
const RESTRICTED = new Set(
  "AU BY BE BI CF CU CD ET FR DE IR IQ IT JP LB LY MM NL NI KP PL RU SG SO SS SD SY TW TH GB US UM VE YE ZW".split(" "),
);

/** True when a claim must be refused. A missing or unknown country is refused too. */
export function restricted(country: string | null | undefined) {
  const code = country?.toUpperCase();
  return !code || !/^[A-Z]{2}$/.test(code) || code === "XX" || RESTRICTED.has(code);
}

/**
 * Builds a claim that the gate pays for and has already signed. The claimant adds their signature and sends it.
 * The gate signs only this exact transaction, so its key cannot be made to move anything else.
 */
export async function sponsoredClaim(a: { connection: Connection; gate: Keypair; program: PublicKey; giveaway: PublicKey; claimant: PublicKey; cash?: boolean }) {
  const account = await a.connection.getAccountInfo(a.giveaway);
  const g = account?.owner.equals(a.program) ? decodeGiveaway(account.data) : null;
  if (!g) throw new UserError("That giveaway does not exist.", 404);
  if (!g.gate.equals(a.gate.publicKey)) throw new UserError("That giveaway is not claimed through this site.");
  // The program enforces the next three as well. Checking here saves the gate the fee of a claim that would fail.
  // ponytail: a claim signed here can still fail on chain in a race, and the gate pays that fee. The route's rate
  // limit bounds it; give each giveaway a fee budget if that is ever abused.
  if (g.claimed >= g.maxClaims) throw new UserError("Every share has been claimed.", 409);
  if (BigInt(Math.floor(Date.now() / 1000)) > g.claimEnd) throw new UserError("Claims have closed.", 409);
  if (await a.connection.getAccountInfo(await receiptAddress(a.program, a.giveaway, a.claimant))) {
    throw new UserError("This wallet has already claimed.", 409);
  }

  const latest = await a.connection.getLatestBlockhash("confirmed");
  const instructions = await claimInstructions({
    program: a.program,
    claimant: a.claimant,
    giveaway: a.giveaway,
    mint: g.mint,
    gate: a.gate.publicKey,
    payer: a.gate.publicKey,
    cash: a.cash,
  });
  const tx = new Transaction({ feePayer: a.gate.publicKey, ...latest }).add(...instructions);
  await tx.partialSign(a.gate);
  return { transaction: Buffer.from(await tx.serialize({ requireAllSignatures: false })).toString("base64"), ...latest };
}
