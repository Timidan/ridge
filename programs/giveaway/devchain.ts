// A local chain for working on the web app: the built program, a creator holding 100 YES, and four giveaways,
// one for each thing a visitor can meet.
//   open:     $2 each to five wallets, two claimed. The home page shows this one.
//   full:     $3 each to two wallets, both claimed.
//   closed:   $1 each to three wallets, one claimed, claims closed.
//   untaken:  $5 each to twelve wallets, none claimed.
//   node programs/giveaway/devchain.ts     (leave it running; Ctrl+C stops the validator)
// The creator funds the gate for every share, as the lock page does.
// It writes .env.local so `pnpm dev` reads this chain, and target/dev-giveaways.json with the four addresses.
// Every key in it is made up for this run and holds nothing real.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { sponsoredClaim } from "../../src/lib/gate.ts";
import { CASH_MINT, claimCost, createInstructions } from "../../src/lib/program.ts";
import { LOCAL, YES_MINT, airdrop, chainTime, fixture, here, local, send, sendSponsored, sleep, startValidator, yesFor } from "./local.ts";

const [program, creator, gate, testWallet] = await Promise.all([1, 2, 3, 4].map(() => Keypair.generate()));
const stop = await startValidator(program.publicKey, [
  ...fixture("yes-mint", YES_MINT),
  ...fixture("cash-mint", CASH_MINT),
  // The World market behind the YES mint, saved before the game, so the lock page can check the token is World's.
  ...fixture("market", new PublicKey("6hSJHaXqTYBYxU7WrLduwgMes8Nz5rGKPn479edVfdhZ")),
  ...(await yesFor(creator.publicKey, 100_000_000n)),
]);
process.on("SIGINT", () => void stop().then(() => process.exit(0)));
process.on("SIGTERM", () => void stop().then(() => process.exit(0)));

await airdrop(creator.publicKey, LAMPORTS_PER_SOL);
await airdrop(gate.publicKey, LAMPORTS_PER_SOL);
const now = await chainTime();

/** Locks a giveaway and has `claims` fresh wallets claim from it through the gate. */
async function make(id: bigint, dollarsEach: bigint, maxClaims: number, claimEnd: bigint, claims: number): Promise<PublicKey> {
  const made = await createInstructions({ program: program.publicKey, creator: creator.publicKey, id, mint: YES_MINT, amountEach: dollarsEach * 1_000_000n, maxClaims, claimEnd, gate: gate.publicKey, gateFunding: await claimCost(local) });
  await send([creator], made.instructions);
  for (let i = 0; i < claims; i++) {
    const claimant = await Keypair.generate();
    await sendSponsored(claimant, await sponsoredClaim({ connection: local, gate, program: program.publicKey, giveaway: made.giveaway, claimant: claimant.publicKey }));
  }
  return made.giveaway;
}

const inTwoDays = now + 232_000n;
const closesAt = (await chainTime()) + 45n;
const closed = await make(3n, 1n, 3, closesAt, 1);
const open = await make(1n, 2n, 5, inTwoDays, 2);
const full = await make(2n, 3n, 2, inTwoDays, 2);
const untaken = await make(4n, 5n, 12, inTwoDays, 0);
while ((await chainTime()) <= closesAt) await sleep(1000);

const addresses = { open: open.toBase58(), full: full.toBase58(), closed: closed.toBase58(), untaken: untaken.toBase58() };
writeFileSync(join(here, "target/dev-giveaways.json"), JSON.stringify(addresses, null, 1));
writeFileSync(
  join(here, "../../.env.local"),
  [
    "# Written by programs/giveaway/devchain.ts. A local chain with throwaway keys.",
    `RPC_URL=${LOCAL}`,
    `NEXT_PUBLIC_RPC_URL=${LOCAL}`,
    `PROGRAM_ID=${program.publicKey.toBase58()}`,
    `GATE_SECRET=${JSON.stringify([...gate.secretKey])}`,
    "ALLOW_ANY_COUNTRY=1",
    // A wallet with no SOL, offered on the page as "Test wallet" so a claim can be tried without a browser wallet.
    `TEST_WALLET=${JSON.stringify([...testWallet.secretKey])}`,
    // The creator above, holding the YES tokens left over, for trying the lock page at /start.
    `TEST_CREATOR=${JSON.stringify([...creator.secretKey])}`,
    `FEATURED_GIVEAWAY=${addresses.open}`,
    "",
  ].join("\n"),
);
console.log(`ready on ${LOCAL}: ${JSON.stringify(addresses)}`);
await new Promise(() => {});
