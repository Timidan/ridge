"use client";

import { Cash, World } from "@/components/brands";
import { Connection, PublicKey, Transaction } from "@solana/web3.js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MintBar } from "@/components/mint-bar";
import { Countdown, LocalTime } from "@/components/time";
import { toast } from "@/components/toast";
import { useWallet } from "@/components/wallet";
import { claimInstructions } from "@/lib/program";
import { rejected, waitFor } from "@/lib/wallet";

// The claim panel: what a visitor gets, whether any is left, the one button, and where the prize sits.
// The headline answers what this visitor came to learn. On an open giveaway that is the offer; once they have
// claimed it is what they own; when they are too late it says so first.
// With a gate, the site builds and pays for the claim (/api/claim) and the wallet only signs.

export type PledgeProps = {
  giveaway: string;
  program: string;
  mint: string;
  /** The giveaway's gate, or null when anyone may claim without one. */
  gate: string | null;
  /** True when the gate is this site's, so the claim costs the visitor nothing. */
  sponsored: boolean;
  rpc: string;
  /** True when `rpc` is a local chain, which no public explorer can show. */
  local: boolean;
  /** True on devnet: a test token, nothing paid out, and a practice wallet made in the browser (see `isPractice`). */
  practice: boolean;
  /** This giveaway's own address on the site, for links that reopen it in a wallet app: "/g/<address>". */
  path: string;
  /** "Tottenham Hotspur wins" or "Tottenham Hotspur doesn’t win". */
  condition: string;
  /** What one share pays: "$2". */
  each: string;
  /** One share as World's token: "2 Tottenham Hotspur Yes". */
  shareTokens: string;
  maxClaims: number;
  claimed: number;
  claimants: string[];
  postedResult: string | null;
  settlement: { headline: string; detail: string } | null;
  payouts: Record<string, { cash: string; signature: string }>;
  closedAt: number | null;
  /** The claim deadline and the chain's clock when the page was read, in Unix seconds. */
  end: number;
  now: number;
  /** The team's image from World, drawn at the top of the panel. */
  icon: React.ReactNode;
  /**
   * "no" when claims are allowed here, "country" when World restricts this country, "unknown" when it could not be
   * told, "unverified" when the prize is not a World outcome token.
   */
  blocked: "no" | "country" | "unknown" | "unverified";
  /** What one share is worth on World right now ("21¢"), or null once the result is known or World has no price. */
  worth: string | null;
};
type Step = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "error"; text: string };

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;

function watchStorage(onChange: () => void) {
  addEventListener("storage", onChange);
  return () => removeEventListener("storage", onChange);
}
/** The wallet this browser claimed with, remembered so a reload still shows the claim. */
function remembered(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function Pledge(p: PledgeProps) {
  const router = useRouter();
  const { signer, connectWallet } = useWallet();
  const key = `ridge:claim:${p.giveaway}`;
  const stored = useSyncExternalStore(watchStorage, () => remembered(key), () => null);
  const [justClaimed, setJustClaimed] = useState<string | null>(null);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  // Where keyboard focus goes when the control that had it disappears: Claim, or the new headline.
  const heading = useRef<HTMLHeadingElement>(null);
  const claimButton = useRef<HTMLButtonElement>(null);
  // The claim runs in a dialog, as a swap's review does: what you get, the fee, then connect and claim in one place.
  const modal = useRef<HTMLDialogElement>(null);
  // Only when the step really changes: React runs effects twice on mount in development, and a focus on load would
  // scroll a phone straight to the button.
  const lastKind = useRef(step.kind);
  useEffect(() => {
    if (lastKind.current === step.kind) return;
    lastKind.current = step.kind;
    if (step.kind === "idle" || step.kind === "error") (claimButton.current ?? heading.current)?.focus();
  }, [step.kind]);
  useEffect(() => {
    if (justClaimed) heading.current?.focus();
  }, [justClaimed]);

  // A remembered wallet counts only while the chain still lists it among the claimants.
  const mine = justClaimed ?? (stored && p.claimants.includes(stored) ? stored : null);
  const left = p.maxClaims - p.claimed;
  const resultPhase = p.settlement ? "settled" : p.postedResult ? "posted" : p.closedAt !== null ? "archived" : null;
  const phase = resultPhase ?? (mine ? "mine" : p.now > p.end ? "closed" : left === 0 ? "full" : "open");
  const myPayout = mine ? p.payouts[mine] : null;
  const solscan = (path: string) => `https://solscan.io/${path}${p.practice ? "?cluster=devnet" : ""}`;

  function keep(address: string) {
    try {
      localStorage.setItem(key, address);
    } catch {}
    setJustClaimed(address);
    setStep({ kind: "idle" });
  }

  /** Builds the claim for `address`, has `sign` sign it, sends it and waits for it to land. */
  async function claim(address: string, walletName: string, sign: (tx: Transaction) => Promise<Uint8Array>) {
    // A wallet that has already claimed is shown its share, not an error.
    if (p.claimants.includes(address)) return keep(address);
    const connection = new Connection(p.rpc, "confirmed");
    setStep({ kind: "busy", text: "Preparing your claim" });
    let tx: Transaction;
    if (p.gate) {
      const response = await fetch("/api/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ giveaway: p.giveaway, claimant: address }),
      });
      const data = await response.json();
      if (!response.ok) return setStep({ kind: "error", text: data.error ?? "The claim could not be prepared. Try again." });
      tx = Transaction.from(bytes(data.transaction));
    } else {
      const fresh = await connection.getLatestBlockhash("confirmed");
      const me = new PublicKey(address);
      const instructions = await claimInstructions({ program: new PublicKey(p.program), claimant: me, giveaway: new PublicKey(p.giveaway), mint: new PublicKey(p.mint), cash: !p.practice });
      tx = new Transaction({ feePayer: me, ...fresh }).add(...instructions);
    }
    setStep({ kind: "busy", text: `Approve in ${walletName}` });
    const signed = await sign(tx);
    setStep({ kind: "busy", text: "Confirming your claim" });
    const signature = await connection.sendRawTransaction(signed);
    const view = p.local ? undefined : solscan(`tx/${signature}`);
    toast("Claim sent", view);
    // From here the claim has left the browser: a lost reply must not read as "nothing was sent".
    const outcome = await waitFor(connection, signature);
    if (outcome === "failed") return setStep({ kind: "error", text: "The claim did not go through, and nothing was taken. Try again." });
    if (outcome === "unknown") {
      router.refresh();
      return setStep({ kind: "error", text: "Your claim was sent but isn’t confirmed yet. Wait a moment, then press Claim your share again to check." });
    }
    keep(address);
    toast("Claim confirmed. The share is in your wallet.", view);
    router.refresh();
    // The server may read from a node a few seconds behind the one that confirmed the claim; read again once it has caught up.
    setTimeout(() => router.refresh(), 4000);
  }

  /** Claims with the connected wallet, asking for one first if none is connected. */
  async function start() {
    const who = signer ?? (await connectWallet());
    if (!who) return;
    try {
      await claim(who.address, who.name, who.sign);
    } catch (e) {
      setStep({ kind: "error", text: rejected(e) ? `You closed the request in ${who.name}. Nothing was signed.` : "The claim stopped before it was sent. Nothing was taken. Try again." });
    }
  }

  const pays = p.practice ? "On devnet nothing is paid out." : `If ${p.condition}, World pays each one ${p.each} once it settles the result.`;

  // Each phase draws exactly one headline; `h` gives it the ref that focus returns to.
  const h = { ref: heading, tabIndex: -1 };
  return (
    <div className="pledge">
      <span className="panel-icon">{p.icon}</span>
      {/* What the page is waiting on, for screen readers: one quiet region, not the whole column with its clock. */}
      <p className="sr-only" role="status">
        {step.kind === "busy" ? `${step.text}…` : ""}
      </p>
      {phase === "posted" && (
        <>
          <h1 {...h}>Full time.</h1>
          <p className="lede">{p.postedResult}</p>
        </>
      )}
      {p.settlement && (
        <>
          <h1 {...h}>{myPayout ? `You were paid ${myPayout.cash}.` : p.settlement.headline}</h1>
          <p className="lede">{p.settlement.detail}</p>
        </>
      )}
      {phase === "archived" && (
        <>
          <h1 {...h}>Giveaway closed.</h1>
          <p className="lede">The result hasn’t been recorded yet.</p>
        </>
      )}
      {phase === "mine" && (
        <>
          <h1 {...h} className={justClaimed ? "arrive" : undefined}>
            {/* A tick that draws itself the moment the share lands; already drawn when the page opens on a claimed share. */}
            <svg className="got" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.35" />
              <path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
            </svg>
            You got a share.
          </h1>
          <p className="lede">
            {p.practice
              ? `It’s in your wallet. On World a share like this pays ${p.each} if ${p.condition}; on devnet nothing is paid out.`
              : (
                <>
                  If {p.condition}, <World /> sends {p.each} in <Cash /> to your wallet. There is nothing more to do.
                </>
              )}
          </p>
          {/* The share as a picture to save or post, as trading apps offer for a position. */}
          {!p.practice && mine && (!p.settlement || myPayout) && (
            <div className="act-row position-share">
              <a className="quiet" href={`${p.path}/position?wallet=${mine}`} download="ridge-position.png">
                Save card
              </a>
              <a
                className="quiet"
                href="https://x.com/intent/post"
                target="_blank"
                rel="noopener"
                onClick={(e) => {
                  const text = myPayout ? `I won ${myPayout.cash} in CASH from a free giveaway on Ridge, paid by World.` : `I’m holding ${p.shareTokens} from a free giveaway on Ridge. If ${p.condition}, World pays me ${p.each}.`;
                  e.currentTarget.href = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(location.origin + p.path)}`;
                }}
              >
                Post on X
              </a>
            </div>
          )}
        </>
      )}
      {phase === "open" && (
        <>
          <h1 {...h}>
            If {p.condition}, you get {p.each}.
          </h1>
          <MintBar claimed={p.claimed} max={p.maxClaims} />
          <dl className="facts three">
            <div>
              <dt>Shares left</dt>
              <dd className="num">
                {left} of {p.maxClaims}
              </dd>
            </div>
            <div>
              <dt>Closes in</dt>
              <dd>
                <Countdown at={p.end} />
              </dd>
            </div>
            <div>
              <dt>Cost to you</dt>
              <dd>{p.sponsored ? "Free" : "A fee"}</dd>
            </div>
          </dl>
        </>
      )}
      {phase === "full" && (
        <>
          <h1 {...h}>No shares left.</h1>
          <MintBar claimed={p.claimed} max={p.maxClaims} />
          <p className="lede">
            {p.maxClaims === 1 ? "The only share was claimed." : `All ${p.maxClaims} shares were claimed.`} {pays}
          </p>
        </>
      )}
      {phase === "closed" && (
        <>
          <h1 {...h}>Claims closed.</h1>
          <MintBar claimed={p.claimed} max={p.maxClaims} />
          <p className="lede">
            {p.claimed} of {p.maxClaims} {p.maxClaims === 1 ? "share" : "shares"} {p.claimed === 1 ? "was" : "were"} claimed before <LocalTime at={p.end} />. {pays}
          </p>
        </>
      )}

      {phase === "open" && p.blocked !== "no" && (
        <div className="act">
          <p className="result">
            {p.blocked === "unverified"
              ? "This prize isn’t a World position."
              : p.blocked === "country"
                ? "Claims are unavailable in your country."
                : "Ridge couldn’t tell which country you’re in."}
          </p>
          {p.blocked === "unverified" ? (
            <p>Ridge only offers prizes that World&rsquo;s own market can confirm, so this one can&rsquo;t be claimed here.</p>
          ) : (
            <p>
              {p.blocked === "unknown" && "If you use a VPN or Tor, turn it off and reload this page. "}
              World does not offer its markets in some countries, so claims are off there.{" "}
              <a href="https://docs.world.xyz/countries" rel="noopener">
                See the list
              </a>
            </p>
          )}
        </div>
      )}
      {phase === "open" && p.blocked === "no" && p.gate && !p.sponsored && (
        <div className="act">
          <p className="result">This giveaway is claimed on another site.</p>
        </div>
      )}
      {phase === "open" && p.blocked === "no" && (!p.gate || p.sponsored) && step.kind === "busy" && (
        <div className="act">
          <p className="result" aria-hidden="true">
            {step.text}…
          </p>
          <div className="working" aria-hidden="true" />
        </div>
      )}
      {phase === "open" && p.blocked === "no" && (!p.gate || p.sponsored) && (step.kind === "idle" || step.kind === "error") && (
        <div className="act">
          <div className="act-row">
            <button type="button" className="go wide" onClick={() => modal.current?.showModal()} ref={claimButton}>
              {p.sponsored ? "Claim free share" : "Claim share"}
            </button>
            {!p.sponsored && <p>Your wallet pays the network fee, about 0.005 SOL.</p>}
          </div>
          {step.kind === "error" && (
            <p className="error" role="alert">
              {step.text}
            </p>
          )}
        </div>
      )}


      {/* On a phone the claim stays under the thumb: a bar fixed to the bottom, in the tab bar's place, opening the same dialog. */}
      {phase === "open" && p.blocked === "no" && (!p.gate || p.sponsored) && (
        <div className="claim-bar">
          <span>
            <strong>
              {p.each} if {p.condition}
            </strong>
            <span className="soft">
              <span className="num">{left}</span> left · closes in <Countdown at={p.end} />
            </span>
          </span>
          <button type="button" className="go" onClick={() => modal.current?.showModal()}>
            {p.sponsored ? "Claim free" : "Claim"}
          </button>
        </div>
      )}
      {p.blocked === "no" && (!p.gate || p.sponsored) && (
        <dialog ref={modal} className="wallets claim-modal" aria-labelledby="claim-title">
          <div className="wallets-head">
            <h2 id="claim-title">{justClaimed ? "You got a share" : "Claim your share"}</h2>
            <button type="button" className="icon-button" aria-label="Close" onClick={() => modal.current?.close()}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          {justClaimed ? (
            <div className="claim-done">
              <svg className="got" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.35" />
                <path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
              </svg>
              <p>
                {p.practice ? (
                  `It’s in your wallet. On devnet nothing is paid out.`
                ) : (
                  <>
                    If {p.condition}, <World /> sends {p.each} in <Cash /> to your wallet. There is nothing more to do.
                  </>
                )}
              </p>
              <button type="button" className="go wide" onClick={() => modal.current?.close()}>
                Done
              </button>
            </div>
          ) : (
            <>
              <dl className="claim-sum">
                <div>
                  <dt>You get</dt>
                  <dd>{p.shareTokens}</dd>
                </div>
                <div>
                  <dt>It pays</dt>
                  <dd>
                    {p.each} in <Cash /> if {p.condition}
                  </dd>
                </div>
                <div>
                  <dt>Fees</dt>
                  <dd className="num">{p.sponsored ? "0 SOL · Ridge pays" : "About 0.005 SOL"}</dd>
                </div>
              </dl>
              {/* The two things to do, in order; each shows its state as a word. */}
              <ol className="claim-steps">
                <li data-state={signer ? "done" : "now"}>
                  <span className="run-mark">
                    {signer ? (
                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                        <path d="m6 12.5 4 4L18 8" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      "1"
                    )}
                  </span>
                  <strong>Connect a wallet</strong>
                  <span className="soft">{signer ? <code>{short(signer.address)}</code> : ""}</span>
                </li>
                <li data-state={signer ? "now" : "next"}>
                  <span className="run-mark">2</span>
                  <strong>Claim your share</strong>
                  <span className="soft" />
                </li>
              </ol>
              {step.kind === "error" && (
                <p className="error" role="alert">
                  {step.text}
                </p>
              )}
              <button
                type="button"
                className="go wide"
                aria-disabled={step.kind === "busy"}
                onClick={() => {
                  if (step.kind === "busy") return;
                  if (signer) void start();
                  else void connectWallet();
                }}
              >
                {step.kind === "busy" ? `${step.text}…` : signer ? (p.sponsored ? "Claim free share" : "Claim share") : "Connect wallet"}
              </button>
            </>
          )}
        </dialog>
      )}

      <dl className="details">
        {mine && phase === "mine" && (
          <>
            <div>
              <dt>Your wallet</dt>
              <dd>
                <code>{short(mine)}</code>
                {!p.local && (
                  <a href={solscan(`account/${mine}`)} rel="noopener">
                    View your wallet
                  </a>
                )}
              </dd>
            </div>
            <div className={justClaimed ? "arrive-row" : undefined}>
              <dt>You hold</dt>
              <dd>{p.shareTokens}</dd>
            </div>
            {p.worth && (
              <div>
                <dt>Worth now</dt>
                <dd>
                  <span className="num">{p.worth}</span> on <World />, pays {p.each} if {p.condition}
                </dd>
              </div>
            )}
          </>
        )}
      </dl>
    </div>
  );
}
