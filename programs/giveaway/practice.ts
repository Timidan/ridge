// Locks a practice giveaway: a test token named after a team stands in for a World position, because World has no
// positions anyone can hold on devnet (checked 4 Dec 2026). Writes target/practice.env, the settings for a practice
// copy of the site, which shows the token as a test token and says nothing is paid out.
//   node programs/giveaway/practice.ts
// Settings, all optional: RPC_URL (default devnet), PROGRAM_ID (default target/deploy's key), CREATOR (a keypair
// file, default the Solana CLI's), TEAM (Chelsea), WORLD_MINT (World's YES mint for that team, for its crest and match), SHARES (200: a cleared browser makes a new practice wallet), EACH (2), CLOSES (2026-12-31T12:00:00Z).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Connection, Keypair, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { claimCost, createInstructions } from "../../src/lib/program.ts";
import { practiceTokenInstructions } from "../../src/lib/practice-token.ts";
import { here } from "./local.ts";

const env = process.env;
const rpc = env.RPC_URL ?? "https://api.devnet.solana.com";
const connection = new Connection(rpc, "confirmed");
const keyFile = async (path: string) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]));
const program = env.PROGRAM_ID ? new PublicKey(env.PROGRAM_ID) : (await keyFile(join(here, "target/deploy/giveaway-keypair.json"))).publicKey;
const creator = await keyFile(env.CREATOR ?? join(homedir(), ".config/solana/id.json"));
const team = env.TEAM ?? "Chelsea";
const shares = Number(env.SHARES ?? 200);
const each = BigInt(env.EACH ?? 2) * 1_000_000n;
const closes = BigInt(Math.floor(Date.parse(env.CLOSES ?? "2026-12-31T12:00:00Z") / 1000));

// The practice site's gate. Kept so a second run reuses it and the site's GATE_SECRET stays the same.
const gateFile = join(here, "target/practice-gate.json");
if (!existsSync(gateFile)) writeFileSync(gateFile, JSON.stringify([...(await Keypair.generate()).secretKey]));
const gate = await keyFile(gateFile);
const payerFile = join(here, "target/practice-payer.json");

async function send(signers: Keypair[], instructions: TransactionInstruction[]) {
  const latest = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: signers[0].publicKey, ...latest }).add(...instructions);
  await tx.sign(...signers);
  const signature = await connection.sendRawTransaction(await tx.serialize());
  const result = await connection.confirmTransaction({ signature, ...latest }, "confirmed");
  if (result.value.err) throw new Error(`transaction ${signature} failed: ${JSON.stringify(result.value.err)}`);
  return signature;
}

const mint = await Keypair.generate();
await send(
  [creator, mint],
  await practiceTokenInstructions({ connection, payer: creator.publicKey, authority: creator.publicKey, mint: mint.publicKey, owner: creator.publicKey, name: `${team} (Yes)`, uri: env.WORLD_MINT, amount: each * BigInt(shares) }),
);

const made = await createInstructions({
  program,
  creator: creator.publicKey,
  id: BigInt(Date.now()),
  mint: mint.publicKey,
  amountEach: each,
  maxClaims: shares,
  claimEnd: closes,
  gate: gate.publicKey,
  gateFunding: await claimCost(connection),
  cash: false,
});
const signature = await send([creator], made.instructions);

writeFileSync(
  join(here, "target/practice.env"),
  [
    `RPC_URL=${rpc}`,
    `NEXT_PUBLIC_RPC_URL=${rpc}`,
    `PROGRAM_ID=${program.toBase58()}`,
    `GATE_SECRET=${JSON.stringify([...gate.secretKey])}`,
    `FEATURED_GIVEAWAY=${made.giveaway.toBase58()}`,
    "DATA_DIR=data/practice",
    // The key that pays for practice shares on the creator page (target/practice-payer.json, devnet SOL only).
    ...(existsSync(payerFile) ? [`PRACTICE_SECRET=${readFileSync(payerFile, "utf8").trim()}`] : []),
    "",
  ].join("\n"),
);
console.log(`practice giveaway ${made.giveaway.toBase58()}: ${shares} shares of ${team} (Yes) (${mint.publicKey.toBase58()}), locked in ${signature}`);
