import assert from "node:assert/strict";
import { test } from "node:test";
import { CASH_MINT } from "./program.ts";
import { parsePayout, shareValue } from "./results.ts";

test("World's Cincinnati crank paid the holder 0.1 CASH", () => {
  const mint = "9hKtWUGCwHe88sQf8bXmETXhMVACAE2Q9rP5p4FZmvRj";
  const outcome = "5W6j8DMCAyZ6um1uXVhMi2PbqKJaRMUZWTRwTMiRSrvt";
  const cash = "FrnP3VRHHo9876coDPBCLBKecTUNZDrYK6dsEd47XMFK";
  const vault = "5Aro6EtXTyXFnQ97nDWf955qcZMwCuXqLYs3R9VHWQyB";
  const balances = (tokens: string, holderCash: string, worldCash: string) => [
    { accountIndex: 1, owner: "3kaJU6vp…", mint, uiTokenAmount: { amount: tokens } },
    { accountIndex: 2, owner: "3kaJU6vp…", mint: CASH_MINT.toBase58(), uiTokenAmount: { amount: holderCash } },
    { accountIndex: 3, owner: "HKxopF4edJ1r8adGxnDWQbj4j3sKUx2eWMCFwo3xLTaB", mint: CASH_MINT.toBase58(), uiTokenAmount: { amount: worldCash } },
  ];
  // Balance changes from 22 October 2026. Amounts use six decimals.
  const tx = {
    transaction: {
      signatures: ["38FrZ6mCPYvnGZKbkyfPs7DSPAha8hcGDt1cMLEpoKN6p9o2a9U7nbsL41TtEH82VCvMxtbz36tiYQVEdDHLMhPU"],
      message: { header: { numRequiredSignatures: 1 }, accountKeys: ["DDucv2DeUsTsg1rfAcWAnUSUVpqfdHEzxX66ARB2JYVg", outcome, cash, vault] },
    },
    meta: { err: null, preTokenBalances: balances("100000", "415447", "500977323"), postTokenBalances: balances("0", "515447", "500877323") },
  };
  assert.equal(parsePayout(tx, mint, outcome, cash), 100_000n);
  assert.equal(parsePayout(tx, mint, outcome, vault), null);
});

test("a Yes share takes the settled rate and a No share takes its complement", () => {
  assert.equal(shareValue(2_000_000n, "Yes", 0.75), 1_500_000n);
  assert.equal(shareValue(2_000_000n, "No", 0.75), 500_000n);
});
