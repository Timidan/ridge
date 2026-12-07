import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { readFileSync } from "node:fs";
import { decodeMarket, permanentDelegate, WORLD_AUTHORITY, WORLD_PROGRAM } from "./world.ts";

// Market 6hSJHaXq... ("Tottenham Hotspur"), read from mainnet on 3 Dec 2026, before the game.
const MARKET = new PublicKey("6hSJHaXqTYBYxU7WrLduwgMes8Nz5rGKPn479edVfdhZ");
const BYTES =
  "277VNwDjxpq1mrWlZrAzUh9KfsVVbZVY8REqEwaCWNRiN6CfNgSbU6XbYarxVp2nEjTMABwSMBLpgxFnhO+e2VjrUl8Z+oiWnAktzlOTRIujUCXmHm0qEkjiZNXIWhQstV/+TkZwEuMzGUiYQWEkxXJuqwB9GTxkj09p9Wx1+Jp8ERJEusxnWBMI5/dYk3Kkgv+EFMHl5ARrMyRKnwsh8QQcR9OTCEPGuWpNFIEaXAUAAAAAAAAAAAAA///8AAAAvvNZzwEAAAAsAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFAKitNsgs0xqa3ZVNEpxNsVEWVdA4jGI9cpjdojiNEC8DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

const mintOf = async (side: string) =>
  (await PublicKey.findProgramAddress([new TextEncoder().encode(side), MARKET.toBytes()], WORLD_PROGRAM))[0];

test("reads a live market: its two mints, unsettled, five-minute dispute window", async () => {
  const market = decodeMarket(Buffer.from(BYTES, "base64"));
  assert.ok(market);
  assert.equal(market.yesMint.toBase58(), (await mintOf("yes_mint")).toBase58());
  assert.equal(market.noMint.toBase58(), (await mintOf("no_mint")).toBase58());
  assert.equal(market.yesPays, null);
  assert.equal(market.disputeWindow, 300);
});

test("checks the market's owner fields and finds it from a mint's permanent delegate", async () => {
  const market = decodeMarket(Buffer.from(BYTES, "base64"));
  assert.equal(market?.authority.toBase58(), WORLD_AUTHORITY.toBase58());
  assert.equal(market?.settlementMint.toBase58(), "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH");
  assert.equal(market?.yesPaysIndicative, null);
  // The YES mint saved from mainnet the same day names this market as its permanent delegate.
  const mint = JSON.parse(readFileSync(new URL("../../programs/giveaway/fixtures/yes-mint.json", import.meta.url), "utf8"));
  assert.equal(permanentDelegate(Buffer.from(mint.account.data[0], "base64"))?.toBase58(), MARKET.toBase58());
});

test("refuses bytes that are not a market", () => {
  assert.equal(decodeMarket(new Uint8Array(320)), null);
});
