// Runs the built program on a local validator against saved copies of a real World outcome mint and CASH.
//   cargo build-sbf   (in this folder)
//   node programs/giveaway/localtest.ts
// It needs no network, unless TOKEN_FROM_MAINNET=1 asks the validator to fetch mainnet's token program.
import assert from "node:assert/strict";
import { Keypair, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { sponsoredClaim } from "../../src/lib/gate.ts";
import { readGiveaway } from "../../src/lib/giveaways.ts";
import { CASH_MINT, TOKEN_2022, claimInstructions, closeInstructions, createInstructions, giveawayAddress, tokenAccount } from "../../src/lib/program.ts";
import { YES_MINT, airdrop, balance, chainTime, fixture, local, send, sendSponsored, sleep, startValidator, u64, yesFor } from "./local.ts";

async function fails(code: number, what: string, run: () => Promise<unknown>) {
  const error = await run().then(
    () => null,
    (e: Error & { logs?: string[] }) => `${e.message} ${(e.logs ?? []).join(" ")}`,
  );
  assert.ok(error, `${what}: went through, expected error ${code}`);
  assert.ok(error.includes(`custom program error: 0x${code.toString(16)}`), `${what}: wrong error: ${error.slice(0, 300)}`);
  console.log(`ok   ${what} is refused`);
}

const [program, creator, alice, bob, late, gate] = await Promise.all([1, 2, 3, 4, 5, 6].map(() => Keypair.generate()));
const id = program.publicKey;
const settled = await giveawayAddress(id, creator.publicKey, 3n);
const stop = await startValidator(id, [
  ...fixture("yes-mint", YES_MINT),
  ...fixture("cash-mint", CASH_MINT),
  ...(await yesFor(creator.publicKey, 10_000_000n)),
  // Giveaway C's vault already holds 1.5 CASH, as if World had settled the market and paid the vault.
  ...fixture("cash-account", await tokenAccount(settled, CASH_MINT), (data) => {
    data.set(settled.toBytes(), 32);
    u64(1_500_000n).copy(data, 64);
  }),
  // TOKEN_FROM_MAINNET=1 runs against mainnet's current Token-2022 program instead of the validator's built-in copy.
  ...(process.env.TOKEN_FROM_MAINNET ? ["--url", "mainnet-beta", "--clone-upgradeable-program", TOKEN_2022.toBase58()] : []),
]);
try {
  for (const wallet of [creator, alice, late, gate]) await airdrop(wallet.publicKey, LAMPORTS_PER_SOL);

  // A: open to anyone, 2 YES each for 2 wallets, claims close in 30 seconds.
  const claimEnd = (await chainTime()) + 30n;
  const a = await createInstructions({ program: id, creator: creator.publicKey, id: 1n, mint: YES_MINT, amountEach: 2_000_000n, maxClaims: 2, claimEnd });
  await send([creator], a.instructions);
  assert.equal(await balance(a.giveaway, YES_MINT), 4_000_000n);
  console.log("ok   creator locks 4 YES");

  const aliceClaim = () => claimInstructions({ program: id, claimant: alice.publicKey, giveaway: a.giveaway, mint: YES_MINT }).then((ix) => send([alice], ix));
  await aliceClaim();
  assert.equal(await balance(alice.publicKey, YES_MINT), 2_000_000n);
  assert.equal(await balance(alice.publicKey, CASH_MINT), 0n); // the CASH account exists, ready for World's payout
  console.log("ok   a wallet claims 2 YES and gets a CASH account");
  await fails(5, "a second claim by the same wallet", aliceClaim);

  // What the giveaway page reads: World's own name for the token, what is still locked, and who has claimed.
  const page = await readGiveaway(local, id, a.giveaway);
  assert.deepEqual([page?.team, page?.side, page?.locked, page?.giveaway.claimed], ["Tottenham Hotspur", "Yes", 2_000_000n, 1]);
  assert.deepEqual(page?.claimants.map(String), [alice.publicKey.toBase58()]);
  console.log("ok   the page reads the team, the locked amount and the claimant from the chain");

  // B: gated, 1 YES each for 3 wallets. The gate pays, so a wallet with no SOL can claim.
  const b = await createInstructions({ program: id, creator: creator.publicKey, id: 2n, mint: YES_MINT, amountEach: 1_000_000n, maxClaims: 3, claimEnd, gate: gate.publicKey });
  await send([creator], b.instructions);
  // The same function the site's /api/claim route calls: the gate builds and signs, the claimant signs and sends.
  const sponsored = { connection: local, gate, program: id, giveaway: b.giveaway, claimant: bob.publicKey };
  await sendSponsored(bob, await sponsoredClaim(sponsored));
  await assert.rejects(sponsoredClaim(sponsored), /already claimed/);
  assert.equal(await balance(bob.publicKey, YES_MINT), 1_000_000n);
  assert.equal(BigInt(await local.getBalance(bob.publicKey)), 0n);
  console.log("ok   a wallet with no SOL claims through the gate");
  await fails(6, "a gated claim the gate did not sign", async () =>
    send([alice], await claimInstructions({ program: id, giveaway: b.giveaway, mint: YES_MINT, claimant: alice.publicKey, gate: alice.publicKey })),
  );

  // C: 1 YES for 1 wallet, nobody claims.
  const c = await createInstructions({ program: id, creator: creator.publicKey, id: 3n, mint: YES_MINT, amountEach: 1_000_000n, maxClaims: 1, claimEnd });
  await send([creator], c.instructions);
  assert.equal(c.giveaway.toBase58(), settled.toBase58());

  while ((await chainTime()) <= claimEnd) await sleep(1000);
  await fails(3, "a claim after the deadline", async () =>
    send([late], await claimInstructions({ program: id, claimant: late.publicKey, giveaway: a.giveaway, mint: YES_MINT })),
  );

  // Close A: the unclaimed 2 YES come back, and the giveaway and both vault accounts are gone.
  await send([creator], await closeInstructions({ program: id, creator: creator.publicKey, giveaway: a.giveaway, mint: YES_MINT }));
  assert.equal(await balance(creator.publicKey, YES_MINT), 10_000_000n - 4_000_000n - 3_000_000n - 1_000_000n + 2_000_000n);
  for (const gone of [a.giveaway, await tokenAccount(a.giveaway, YES_MINT), await tokenAccount(a.giveaway, CASH_MINT)]) {
    assert.equal(await local.getAccountInfo(gone), null);
  }
  console.log("ok   creator closes and gets the unclaimed 2 YES back");

  // Close C: the 1 YES and the 1.5 CASH in the vault both come back.
  await send([creator], await closeInstructions({ program: id, creator: creator.publicKey, giveaway: c.giveaway, mint: YES_MINT }));
  assert.equal(await balance(creator.publicKey, YES_MINT), 5_000_000n);
  assert.equal(await balance(creator.publicKey, CASH_MINT), 1_500_000n);
  assert.equal(await local.getAccountInfo(await tokenAccount(c.giveaway, CASH_MINT)), null);
  console.log("ok   closing also returns CASH that World paid into the vault");
} finally {
  await stop();
}
