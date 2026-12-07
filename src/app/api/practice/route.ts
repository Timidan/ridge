import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { isPractice, worldConnection } from "@/lib/config";
import { UserError, body, clientOf, limit, route } from "@/lib/http";
import { practiceTokenInstructions } from "@/lib/practice-token";
import { claimCost } from "@/lib/program";
import { upcomingGames } from "@/lib/world-api";

// POST { wallet, team: World's YES mint for the team, shares, each } -> { mint }
// Devnet practice only. Mints practice shares named after the team World lists, to the creator's practice wallet,
// and sends that wallet the SOL its lock needs (the giveaway's accounts and the gate's funding for every claim).
// The practice key pays; it holds devnet SOL only, which has no value.

const MAX_SHARES = 20;
const MAX_EACH = 100;
const GIVEAWAY_BYTES = 130;
const VAULT_BYTES = 170;
const FEES = 20_000n;

export const POST = route(async (request) => {
  if (!isPractice() || !process.env.PRACTICE_SECRET) throw new UserError("Not found.", 404);
  limit(`practice:${clientOf(request)}`, 6, 3600);
  const data = await body(request);
  let wallet: PublicKey;
  try {
    wallet = new PublicKey(String(data.wallet));
  } catch {
    throw new UserError("Send a valid wallet address.");
  }
  const shares = Number(data.shares);
  const each = Number(data.each);
  if (!(Number.isInteger(shares) && shares >= 1 && shares <= MAX_SHARES)) throw new UserError(`A practice giveaway has 1 to ${MAX_SHARES} followers.`);
  if (!(each >= 0.01 && each <= MAX_EACH)) throw new UserError(`Each share is $0.01 to $${MAX_EACH} in a practice.`);

  // The name comes from World's own list, never from the visitor.
  const team = (await upcomingGames(worldConnection())).flatMap((g) => g.teams).find((t) => t.mint === data.team)?.team;
  if (!team) throw new UserError("World no longer lists that game. Pick another.");

  const chain = new Connection(process.env.RPC_URL!, "confirmed");
  const payer = await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.PRACTICE_SECRET) as number[]));
  const mint = await Keypair.generate();
  // The wallet itself must keep the minimum balance of an empty account once the lock has spent the rest.
  const [walletRent, giveawayRent, vaultRent, perClaim] = await Promise.all([
    chain.getMinimumBalanceForRentExemption(0),
    chain.getMinimumBalanceForRentExemption(GIVEAWAY_BYTES),
    chain.getMinimumBalanceForRentExemption(VAULT_BYTES),
    claimCost(chain),
  ]);
  const lamports = BigInt(walletRent + giveawayRent + vaultRent) + perClaim * BigInt(shares) + FEES;
  if (BigInt(await chain.getBalance(payer.publicKey)) < lamports + 10_000_000n) throw new UserError("The practice has run out of test SOL. Try again later.", 503);
  const latest = await chain.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: payer.publicKey, ...latest }).add(
    ...(await practiceTokenInstructions({
      connection: chain,
      payer: payer.publicKey,
      authority: payer.publicKey,
      mint: mint.publicKey,
      owner: wallet,
      name: `${team} (Yes)`,
      uri: String(data.team),
      amount: BigInt(Math.round(each * 100)) * 10_000n * BigInt(shares),
    })),
    SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: wallet, lamports }),
  );
  await tx.sign(payer, mint);
  const signature = await chain.sendRawTransaction(await tx.serialize());
  const result = await chain.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) throw new Error(`practice mint ${signature} failed: ${JSON.stringify(result.value.err)}`);
  return Response.json({ mint: mint.publicKey.toBase58() });
});
