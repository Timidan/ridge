"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { SolanaMark } from "@/components/brands";
import { Address, Out } from "@/components/chain";
import { Identicon } from "@/components/mint-bar";
import { NO_WALLETS, PHONE_APP, type Signer, connect, localSigner, practiceSecret, registerPhoneApps, rejected, walletList, watchWallets } from "@/lib/wallet";

// One wallet connection for the whole site, as in any Solana app: Connect wallet in the header opens a list of the
// browser's Solana wallets. Pages ask for a wallet with `connectWallet()`, which opens the same list and resolves with
// the wallet chosen, or null if the list was closed. On devnet the list also offers a browser wallet, made and kept
// in this browser, so a visitor with no wallet app can still try everything.

type Context = { signer: Signer | null; connectWallet: () => Promise<Signer | null>; disconnect: () => void; chain: string };
const WalletContext = createContext<Context>({ signer: null, connectWallet: async () => null, disconnect: () => {}, chain: "solana:mainnet" });
export const useWallet = () => useContext(WalletContext);

const LAST = "ridge:wallet";
const BROWSER = "Browser wallet";
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const never = () => () => {};

/**
 * Wallet apps a phone page can open itself in, by deep link; `match` finds the app's own wallet once inside it. Each
 * shows its own logo (from public/wallets), as a wallet kit lists them; `tile` backs a logo that needs a light ground.
 */
const APPS: { name: string; match: string; icon: string | null; tile?: string; get?: string; open: (h: string) => string }[] = [
  { name: "Phantom", match: "phantom", icon: "/wallets/phantom.png", get: "https://phantom.com/download", open: (h: string) => `https://phantom.app/ul/browse/${encodeURIComponent(h)}?ref=${encodeURIComponent(new URL(h).origin)}` },
  { name: "Solflare", match: "solflare", icon: "/wallets/solflare.png", get: "https://solflare.com/download", open: (h: string) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(h)}?ref=${encodeURIComponent(new URL(h).origin)}` },
  { name: "Trust Wallet", match: "trust", icon: "/wallets/trust-wallet.svg", tile: "#fff", open: (h: string) => `https://link.trustwallet.com/open_url?coin_id=501&url=${encodeURIComponent(h)}` },
];

/** An app's logo at the list's size, or its initial on a plain tile when the site has no logo for it. */
function AppIcon({ app }: { app: (typeof APPS)[number] }) {
  return app.icon ? (
    // eslint-disable-next-line @next/next/no-img-element -- a 32px local logo; the image pipeline adds nothing here
    <img src={app.icon} alt="" width={32} height={32} style={app.tile ? { background: app.tile, padding: 5 } : undefined} />
  ) : (
    <span className="browser-icon" aria-hidden="true">
      {app.name[0]}
    </span>
  );
}

type Props = {
  children: React.ReactNode;
  /** The chain wallets sign for: "solana:devnet" on the devnet site. */
  chain: `solana:${string}`;
  /** Offer the browser wallet (devnet only). */
  browser: boolean;
  /** Throwaway keys of a local chain, offered by name. */
  keys: { name: string; secret: string }[];
};

export function WalletProvider({ children, chain, browser, keys }: Props) {
  const wallets = useSyncExternalStore(watchWallets, walletList, () => NO_WALLETS);
  const href = useSyncExternalStore(never, () => location.href, () => "");
  // A phone opens this page inside a wallet app; a computer needs the wallet's browser extension installed first.
  const phone = useSyncExternalStore(never, () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent), () => false);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const waiting = useRef<((s: Signer | null) => void) | null>(null);
  const tried = useRef(false);
  // On Android, wallet apps sign over this page instead of opening it in their own browser.
  useEffect(() => registerPhoneApps(chain), [chain]);

  // Reconnect the wallet used last time without asking: the browser wallet from its kept key, an app only if it
  // already trusts this site (a silent connect fails otherwise, and nothing is shown).
  useEffect(() => {
    if (tried.current || signer) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST);
    } catch {}
    if (last === BROWSER && browser) {
      tried.current = true;
      void practiceSecret().then((secret) => localSigner(secret, "your browser wallet")).then(setSigner);
      return;
    }
    const wallet = wallets.find((w) => w.name === last);
    if (wallet) {
      tried.current = true;
      connect(wallet, chain, true).then(setSigner, () => {});
    }
  }, [wallets, signer, browser, chain]);

  const settle = (s: Signer | null) => {
    waiting.current?.(s);
    waiting.current = null;
  };
  const connectWallet = useCallback(
    () =>
      new Promise<Signer | null>((resolve) => {
        waiting.current?.(null);
        waiting.current = resolve;
        setError("");
        dialog.current?.showModal();
      }),
    [],
  );
  const disconnect = useCallback(() => {
    setSigner(null);
    try {
      localStorage.removeItem(LAST);
    } catch {}
  }, []);

  async function pick(name: string, make: () => Promise<Signer>) {
    try {
      setError("");
      setBusy(name);
      const s = await make();
      setSigner(s);
      try {
        localStorage.setItem(LAST, name);
      } catch {}
      settle(s);
      dialog.current?.close();
    } catch (e) {
      const app = name === PHONE_APP ? "your wallet app" : name;
      setError(rejected(e) ? `You closed the request in ${app}.` : `${name === PHONE_APP ? "Your wallet app" : name} didn’t connect. Try again.`);
    } finally {
      setBusy("");
    }
  }

  return (
    <WalletContext.Provider value={{ signer, connectWallet, disconnect, chain }}>
      {children}
      <dialog ref={dialog} className="wallets" aria-labelledby="wallets-title" onClose={() => settle(null)}>
        <div className="wallets-head">
          <h2 id="wallets-title">Connect a wallet</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <ul>
          {[...wallets].sort((a, b) => Number(b.name === PHONE_APP) - Number(a.name === PHONE_APP)).map((w) =>
            w.name === PHONE_APP ? (
              <li key={w.name}>
                <button type="button" onClick={() => void pick(w.name, () => connect(w, chain))} disabled={!!busy}>
                  <span className="app-pair" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 32px local logos */}
                    <img src="/wallets/phantom.png" alt="" width={32} height={32} />
                    {/* eslint-disable-next-line @next/next/no-img-element -- 32px local logos */}
                    <img src="/wallets/solflare.png" alt="" width={32} height={32} />
                  </span>
                  <span>Phantom or Solflare</span>
                  <span className="wallet-note">{busy === w.name ? "Approve in app" : "Stay here"}</span>
                </button>
              </li>
            ) : (
              <li key={w.name}>
                <button type="button" onClick={() => void pick(w.name, () => connect(w, chain))} disabled={!!busy}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- the wallet's own icon, a data URL it registers */}
                  <img src={w.icon} alt="" width={32} height={32} />
                  <span>{w.name}</span>
                  {busy === w.name && <span className="wallet-note">Approve in {w.name}</span>}
                </button>
              </li>
            ),
          )}
          {browser && (
            <li>
              <button type="button" onClick={() => void pick(BROWSER, async () => localSigner(await practiceSecret(), "your browser wallet"))} disabled={!!busy}>
                <span className="browser-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18">
                    <rect x="3" y="6" width="18" height="13" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M16 12.5h2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </span>
                <span>{BROWSER}</span>
                <span className="wallet-note">Nothing to install</span>
              </button>
            </li>
          )}
          {keys.map((k) => (
            <li key={k.name}>
              <button type="button" onClick={() => void pick(k.name, () => localSigner(k.secret, k.name))} disabled={!!busy}>
                <span>{k.name}</span>
              </button>
            </li>
          ))}
          {!wallets.length &&
            href &&
            !phone &&
            APPS.filter((a) => a.get).map((a) => (
              <li key={a.name}>
                <a href={a.get} target="_blank" rel="noopener">
                  <AppIcon app={a} />
                  <span>Get {a.name}</span>
                  <span className="wallet-note">Then reload this page</span>
                </a>
              </li>
            ))}
          {/* On a phone, wallet apps are reached by opening this page inside them: offer each one not already here,
              even when the browser has a wallet of its own (Brave's, say), which most fans don't use. */}
          {href &&
            phone &&
            APPS.filter((a) => !wallets.some((w) => w.name.toLowerCase().includes(a.match))).map((a) => (
              <li key={a.name}>
                <a href={a.open(href)}>
                  <AppIcon app={a} />
                  <span>{a.name}</span>
                  <span className="wallet-note">Open app</span>
                </a>
              </li>
            ))}
        </ul>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </WalletContext.Provider>
  );
}

/** The header's wallet control: Connect wallet, or the connected address with a way to disconnect. */
export function WalletButton() {
  const { signer, connectWallet, disconnect, chain } = useWallet();
  const menu = useRef<HTMLDetailsElement>(null);
  // The wallet's SOL, read through the site's own RPC route and again whenever the page regains focus.
  const [sol, setSol] = useState<{ address: string; lamports: number } | null>(null);
  useEffect(() => {
    if (!signer) return;
    const read = () =>
      fetch("/api/rpc", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [signer.address] }) })
        .then((r) => r.json())
        .then((d) => typeof d?.result?.value === "number" && setSol({ address: signer.address, lamports: d.result.value }))
        .catch(() => {});
    void read();
    addEventListener("focus", read);
    return () => removeEventListener("focus", read);
  }, [signer]);
  const have = signer && sol?.address === signer.address ? (sol.lamports / 1e9).toFixed(3) : null;
  // The address menu closes on Escape or a click anywhere else, as a menu does.
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    addEventListener("keydown", close);
    addEventListener("pointerdown", close);
    return () => {
      removeEventListener("keydown", close);
      removeEventListener("pointerdown", close);
    };
  }, []);
  if (!signer)
    return (
      <button type="button" className="go small" onClick={() => void connectWallet()}>
        Connect wallet
      </button>
    );
  return (
    <details className="account" ref={menu}>
      <summary>
        <Identicon address={signer.address} size={20} />
        <code>{short(signer.address)}</code>
        {have && <span className="account-sol num">{have} SOL</span>}
      </summary>
      <div className="account-menu">
        <div className="account-id">
          <Identicon address={signer.address} size={36} />
          <span>
            <strong>{signer.name}</strong>
            <Address value={signer.address} what="address" />
          </span>
          <Out href={`https://solscan.io/account/${signer.address}${chain === "solana:devnet" ? "?cluster=devnet" : ""}`} tip="View wallet" />
        </div>
        {have && (
          <div className="account-row">
            <span>Balance</span>
            <span className="num">
              <SolanaMark /> {have} SOL
            </span>
          </div>
        )}
        <Link className="account-link" href="/start" onClick={() => menu.current && (menu.current.open = false)}>
          My giveaways
        </Link>
        <button type="button" className="quiet small" onClick={disconnect}>
          Disconnect
        </button>
      </div>
    </details>
  );
}
