import { SolanaSignTransaction, type SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import type { Connection, Transaction } from "@solana/web3.js";
import { getWallets } from "@wallet-standard/app";
import type { Wallet } from "@wallet-standard/base";
import { StandardConnect, type StandardConnectFeature } from "@wallet-standard/features";

// Browser-side wallet helpers: which Solana wallets this browser has, and a signer for the one the visitor picks.
// Any Wallet Standard wallet works (Phantom, Solflare, Backpack and the rest); keys never leave the wallet.

/**
 * A connected wallet: its address, its name for messages, and a way to have it sign a transaction. `signRaw` signs
 * one already serialized, such as a World order on mainnet; only real wallets have it.
 */
export type Signer = { address: string; name: string; sign: (tx: Transaction) => Promise<Uint8Array>; signRaw?: (transaction: Uint8Array) => Promise<Uint8Array> };

const usable = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && StandardConnect in w.features && SolanaSignTransaction in w.features;

// The list lives outside React so that a render always reads the same array until it really changes.
export const NO_WALLETS: Wallet[] = [];
let found: Wallet[] = NO_WALLETS;
/** For useSyncExternalStore: keeps `walletList()` current as extensions register. */
export function watchWallets(onChange: () => void) {
  const api = getWallets();
  const update = () => {
    found = api.get().filter(usable);
    onChange();
  };
  found = api.get().filter(usable);
  const offRegister = api.on("register", update);
  const offUnregister = api.on("unregister", update);
  return () => {
    offRegister();
    offUnregister();
  };
}
export const walletList = () => found;

/** The name Solana's Mobile Wallet Adapter registers under. It stands for whichever wallet app on the phone answers. */
export const PHONE_APP = "Mobile Wallet Adapter";

let phoneApps = false;
/**
 * Android only: a wallet app on the phone (Phantom, Solflare and others) signs for this page while the visitor stays
 * in their browser, through Solana's Mobile Wallet Adapter. Loaded only on Android, registered once.
 */
export function registerPhoneApps(chain: `solana:${string}`) {
  if (phoneApps || typeof window === "undefined" || !/android/i.test(navigator.userAgent)) return;
  phoneApps = true;
  // The adapter shows its own steps (allow connections, connect, errors) on document.body. While one of this site's
  // dialogs is open, everything outside it is inert and below it, so each step moves into the top open dialog.
  new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.addedNodes) {
        if (!(node instanceof HTMLElement) || !node.tagName.startsWith("MOBILE-WALLET-ADAPTER-")) continue;
        [...document.querySelectorAll("dialog")].filter((d) => d.matches(":modal")).at(-1)?.append(node);
      }
  }).observe(document.body, { childList: true });
  void import("@solana-mobile/wallet-standard-mobile").then((m) =>
    m.registerMwa({
      appIdentity: { name: "Ridge", uri: location.origin, icon: "apple-icon.png" },
      authorizationCache: m.createDefaultAuthorizationCache(),
      chains: [chain],
      chainSelector: m.createDefaultChainSelector(),
      onWalletNotFound: m.createDefaultWalletNotFoundHandler(),
    }),
  );
}

/** True when the wallet said no (closed the window, rejected the request). */
export const rejected = (e: unknown) => /reject|denied|cancel|closed|declin/i.test(e instanceof Error ? e.message : String(e));

/**
 * Connects to `wallet` and returns a signer for its first Solana account. Transactions are signed for `chain`, so a
 * wallet shows a devnet transaction as devnet. `silent` reconnects a wallet that already trusts this site, or fails.
 */
export async function connect(wallet: Wallet, chain: `solana:${string}` = "solana:mainnet", silent = false): Promise<Signer> {
  const { accounts } = await (wallet.features[StandardConnect] as StandardConnectFeature[typeof StandardConnect]).connect(silent ? { silent } : undefined);
  const account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
  if (!account) throw new Error("The wallet shared no account.");
  const feature = wallet.features[SolanaSignTransaction] as SolanaSignTransactionFeature[typeof SolanaSignTransaction];
  return {
    address: account.address,
    name: wallet.name === PHONE_APP ? "your wallet app" : wallet.name,
    sign: async (tx) => {
      const [out] = await feature.signTransaction({ account, chain, transaction: await tx.serialize({ requireAllSignatures: false, verifySignatures: false }) });
      return out.signedTransaction;
    },
    signRaw: async (transaction) => (await feature.signTransaction({ account, transaction, chain: "solana:mainnet" }))[0].signedTransaction,
  };
}

/**
 * Waits for a sent transaction by asking for its status every 1.5 s, for 90 s, longer than a blockhash lives.
 * "unknown" means it may still land. Not confirmTransaction: publicnode answers getBlockHeight with the slot, so
 * web3.js calls every fresh transaction expired at once, and some RPCs refuse a browser's WebSocket.
 */
export async function waitFor(chain: Connection, signature: string): Promise<"confirmed" | "failed" | "unknown"> {
  for (let i = 0; i < 60; i++) {
    try {
      const [status] = (await chain.getSignatureStatuses([signature])).value;
      if (status?.err) return "failed";
      if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return "confirmed";
    } catch {
      // A throttled RPC: ask again.
    }
    await new Promise((done) => setTimeout(done, 1500));
  }
  return "unknown";
}

/** The devnet practice wallet made in this browser, kept so a reload, the claim page and the creator page use the same one. */
export async function practiceSecret() {
  const key = "ridge:practice-wallet";
  let secret: string | null = null;
  try {
    secret = localStorage.getItem(key);
  } catch {}
  if (!secret) {
    const { Keypair } = await import("@solana/web3.js");
    secret = JSON.stringify([...(await Keypair.generate()).secretKey]);
    try {
      localStorage.setItem(key, secret);
    } catch {}
  }
  return secret;
}

/** A signer from a secret key, for the throwaway wallets of a local chain. */
export async function localSigner(secret: string, name: string): Promise<Signer> {
  const { Keypair } = await import("@solana/web3.js");
  const key = await Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret) as number[]));
  return {
    address: key.publicKey.toBase58(),
    name,
    sign: async (tx) => {
      await tx.partialSign(key);
      return tx.serialize();
    },
  };
}
