// Shared by localtest.ts and devchain.ts: a local validator loaded with the built program and four accounts saved
// from mainnet on 3 Dec 2026 (fixtures/): a World YES mint (Tottenham, since settled and closed by World), the CASH
// mint, one outcome token account and one CASH token account.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Connection, type Keypair, PublicKey, Transaction } from "@solana/web3.js";
import type { sponsoredClaim } from "../../src/lib/gate.ts";
import { tokenAccount } from "../../src/lib/program.ts";

export const here = dirname(fileURLToPath(import.meta.url));
// LOCAL_PORT runs a second validator beside one already on 8899 (the dev chain), with its own ledger and faucet port.
const port = Number(process.env.LOCAL_PORT ?? 8899);
const ports =
  port === 8899
    ? []
    : ["--rpc-port", String(port), "--faucet-port", String(port + 1001), "--gossip-port", String(port + 2), "--dynamic-port-range", `${port + 21}-${port + 101}`];
const ledger = join(here, port === 8899 ? "../../test-ledger" : `../../test-ledger-${port}`);
const fixtures = join(here, "target/fixtures"); // outside the ledger, which --reset wipes
export const LOCAL = `http://127.0.0.1:${port}`;
export const YES_MINT = new PublicKey("BW6igrJTMEM6SeJf8imFqrcQV1HXnXRNbi5pP5Bvf92A");
export const local = new Connection(LOCAL, "confirmed");

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
export const u64 = (n: bigint) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(n);
  return b;
};

/** Copies one saved mainnet account into the local validator at `address`, after `edit` has rewritten its bytes. */
export function fixture(template: string, address: PublicKey, edit?: (data: Buffer) => void) {
  mkdirSync(fixtures, { recursive: true });
  const saved = JSON.parse(readFileSync(join(here, "fixtures", `${template}.json`), "utf8"));
  const data = Buffer.from(saved.account.data[0], "base64");
  edit?.(data);
  const file = join(fixtures, `${address.toBase58()}.json`);
  writeFileSync(file, JSON.stringify({ pubkey: address.toBase58(), account: { ...saved.account, data: [data.toString("base64"), "base64"] } }));
  return ["--account", address.toBase58(), file];
}

/** An outcome token account holding `amount` YES for `owner`, as validator arguments. */
export const yesFor = async (owner: PublicKey, amount: bigint) =>
  fixture("outcome-account", await tokenAccount(owner, YES_MINT), (data) => {
    data.set(owner.toBytes(), 32);
    u64(amount).copy(data, 64);
  });

/** Starts the validator with the program at `program` and waits until it answers. Returns a function that stops it. */
export async function startValidator(program: PublicKey, accounts: string[]) {
  await assert.rejects(local.getVersion(), `something already listens on port ${port}; stop it first or set LOCAL_PORT`);
  rmSync(ledger, { recursive: true, force: true });
  const logFile = join(here, "target/validator.log");
  const log = openSync(logFile, "w");
  const validator = spawn(
    "solana-test-validator",
    ["--reset", "--quiet", "--ledger", ledger, ...ports, "--bpf-program", program.toBase58(), join(here, "target/deploy/giveaway.so"), ...accounts],
    { stdio: ["ignore", log, log] },
  );
  const stop = async () => {
    validator.kill();
    await sleep(500);
    rmSync(ledger, { recursive: true, force: true });
  };
  for (let i = 0; ; i++) {
    if (await local.getVersion().then(() => true, () => false)) return stop;
    if (i >= 120 || validator.exitCode !== null) {
      await stop();
      assert.fail(`the local validator did not start:\n${readFileSync(logFile, "utf8").slice(-1500)}`);
    }
    await sleep(500);
  }
}

/** Signs with a fresh confirmed blockhash, so sending the same instructions twice gives two different transactions. */
export async function send(signers: Keypair[], instructions: Parameters<Transaction["add"]>[0][]) {
  await sleep(600);
  const latest = await local.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: signers[0].publicKey, ...latest }).add(...instructions);
  await tx.sign(...signers);
  const signature = await local.sendRawTransaction(await tx.serialize());
  const result = await local.confirmTransaction({ signature, ...latest }, "confirmed");
  assert.equal(result.value.err, null, `transaction failed: ${JSON.stringify(result.value.err)}`);
}

/** Sends a claim the gate built and signed, with the claimant's signature added. */
export async function sendSponsored(claimant: Keypair, signed: Awaited<ReturnType<typeof sponsoredClaim>>) {
  const claim = Transaction.from(Buffer.from(signed.transaction, "base64"));
  await claim.partialSign(claimant);
  const signature = await local.sendRawTransaction(await claim.serialize());
  assert.equal((await local.confirmTransaction({ signature, ...signed }, "confirmed")).value.err, null);
}

export const balance = async (owner: PublicKey, mint: PublicKey) =>
  BigInt((await local.getTokenAccountBalance(await tokenAccount(owner, mint))).value.amount);
export const chainTime = async () => BigInt((await local.getBlockTime(await local.getSlot())) ?? 0);
export const airdrop = async (wallet: PublicKey, lamports: number) =>
  local.confirmTransaction(await local.requestAirdrop(wallet, lamports), "confirmed");
