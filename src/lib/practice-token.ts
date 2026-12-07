import { createHash } from "node:crypto";
import { type Connection, type PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { ATA_PROGRAM, TOKEN_2022, tokenAccount } from "./program.ts";

// A practice token laid out as World's outcome tokens are: Token-2022, six decimals, its name in the metadata
// extension as "Team (Yes)". Used by the practice seed script and by the practice creator page's route.

const ix = (data: number[] | Buffer, keys: [PublicKey, boolean, boolean][], programId = TOKEN_2022) =>
  new TransactionInstruction({ programId, data: Buffer.from(data), keys: keys.map(([pubkey, isWritable, isSigner]) => ({ pubkey, isWritable, isSigner })) });
const str = (s: string) => {
  const b = Buffer.from(s);
  return Buffer.concat([Buffer.from(new Uint32Array([b.length]).buffer), b]);
};
const INIT_METADATA = createHash("sha256").update("spl_token_metadata_interface:initialize_account").digest().subarray(0, 8);
const BASE = 234; // mint 82, padding to 165, account type 1, metadata pointer 2 + 2 + 64

/** Create mint `mint` named `name` (with `uri`, World's YES mint for the team it stands in for), with `authority` as mint and metadata authority, and mint `amount` base units to `owner`. `payer` and `mint` sign. */
export async function practiceTokenInstructions(a: { connection: Connection; payer: PublicKey; authority: PublicKey; mint: PublicKey; owner: PublicKey; name: string; uri?: string; amount: bigint }) {
  const metadata = Buffer.concat([a.authority.toBytes(), a.mint.toBytes(), str(a.name), str("TEST"), str(a.uri ?? ""), Buffer.alloc(4)]);
  const lamports = await a.connection.getMinimumBalanceForRentExemption(BASE + 4 + metadata.length);
  const owned = await tokenAccount(a.owner, a.mint);
  const amount = Buffer.alloc(8);
  amount.writeBigUInt64LE(a.amount);
  return [
    SystemProgram.createAccount({ fromPubkey: a.payer, newAccountPubkey: a.mint, lamports, space: BASE, programId: TOKEN_2022 }),
    ix([39, 0, ...a.authority.toBytes(), ...a.mint.toBytes()], [[a.mint, true, false]]), // metadata pointer: the mint itself
    ix([20, 6, ...a.authority.toBytes(), 0], [[a.mint, true, false]]), // InitializeMint2, no freeze authority
    ix(Buffer.concat([INIT_METADATA, str(a.name), str("TEST"), str(a.uri ?? "")]), [
      [a.mint, true, false],
      [a.authority, false, false],
      [a.mint, false, false],
      [a.authority, false, true],
    ]),
    ix([1], [[a.payer, true, true], [owned, true, false], [a.owner, false, false], [a.mint, false, false], [SystemProgram.programId, false, false], [TOKEN_2022, false, false]], ATA_PROGRAM),
    ix([14, ...amount, 6], [[a.mint, true, false], [owned, true, false], [a.authority, false, true]]), // MintToChecked
  ];
}
