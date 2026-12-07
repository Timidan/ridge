import { PublicKey } from "@solana/web3.js";
import { connection, isPractice, programId } from "@/lib/config";
import { tokenName } from "@/lib/token-meta";
import { UserError, clientOf, limit, route } from "@/lib/http";
import { decodeGiveaway, TOKEN_2022 } from "@/lib/program";
import { worldOutcome } from "@/lib/world";

// GET ?wallet=<address> -> what a creator can lock (their World positions on games not yet decided) and the
// giveaways they have made. Amounts are strings of base units (six decimals), since JSON has no bigint.

const MINT_END = 32;
const AMOUNT_AT = 64;

export const GET = route(async (request) => {
  limit(`creator:${clientOf(request)}`, 30, 60);
  let owner: PublicKey;
  try {
    owner = new PublicKey(new URL(request.url).searchParams.get("wallet") ?? "");
  } catch {
    throw new UserError("Send a valid wallet address.");
  }
  const chain = connection();
  const [held, made] = await Promise.all([
    chain.getTokenAccountsByOwner(owner, { programId: TOKEN_2022 }),
    chain.getProgramAccounts(programId(), { filters: [{ dataSize: 130 }, { memcmp: { offset: 2, bytes: owner.toBase58() } }] }),
  ]);

  // Token-2022 accounts: mint 0..32, owner 32..64, amount 64..72.
  const balances = new Map<string, bigint>();
  for (const { account } of held.value) {
    const data = account.data;
    const amount = new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(AMOUNT_AT, true);
    if (amount > 0n) {
      const mint = new PublicKey(data.slice(0, MINT_END)).toBase58();
      balances.set(mint, (balances.get(mint) ?? 0n) + amount);
    }
  }
  const giveaways = made.flatMap(({ pubkey, account }) => {
    const g = decodeGiveaway(account.data);
    return g ? [{ address: pubkey, g }] : [];
  });

  const mints = [...new Set([...balances.keys(), ...giveaways.map(({ g }) => g.mint.toBase58())])].map((m) => new PublicKey(m));
  const mintData = new Map<string, Uint8Array>();
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100);
    (await chain.getMultipleAccountsInfo(batch)).forEach((info, j) => info && mintData.set(batch[j].toBase58(), info.data));
  }
  const names = (mint: string) => {
    const name = mintData.has(mint) ? tokenName(mintData.get(mint)!) : null;
    const parts = name?.match(/^(.*) \((Yes|No)\)$/);
    return { team: parts ? parts[1] : name, side: parts ? parts[2] : null };
  };

  // Only World outcome tokens on games not yet decided can be locked: once World has posted a result, a prize is no longer a bet.
  // The devnet practice has no World positions; its wallets hold only the practice shares its own route minted.
  const positions = [];
  for (const [mint, amount] of balances) {
    const data = mintData.get(mint);
    if (!data) continue;
    const outcome = isPractice() ? null : await worldOutcome(chain, new PublicKey(mint), data);
    if (!isPractice() && (!outcome || outcome.state.yesPays != null || outcome.state.yesPaysIndicative != null)) continue;
    positions.push({ mint, amount: amount.toString(), ...names(mint) });
  }

  return Response.json({
    positions,
    giveaways: giveaways.map(({ address, g }) => ({
      address: address.toBase58(),
      mint: g.mint.toBase58(),
      ...names(g.mint.toBase58()),
      amountEach: g.amountEach.toString(),
      maxClaims: g.maxClaims,
      claimed: g.claimed,
      claimEnd: Number(g.claimEnd),
    })),
  });
});
