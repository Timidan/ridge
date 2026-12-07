"use client";

import { Connection, PublicKey, Transaction, type TransactionInstruction } from "@solana/web3.js";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { claimCost, closeInstructions, createInstructions } from "@/lib/program";
import { toast } from "@/components/toast";
import { conditionOf } from "@/lib/offer";
import { useWallet } from "@/components/wallet";
import { type Signer, rejected, waitFor } from "@/lib/wallet";
import { Crest, Match } from "@/components/team";
import { SolanaMark } from "@/components/brands";
import type { Art, Game } from "@/lib/world-api";
import "./start.css";

// Start a giveaway in four steps, one on screen at a time: connect, pick the prize, set the shares, lock. The header
// carries the connected wallet. Beside the steps (below them on a phone) is the rail: the page followers will see,
// drawn from the choices as they are made, or, while picking, the creator's own giveaways.
// The prize is a World position the wallet holds, or one bought here through World's order API, then locked. On the
// devnet practice, the creator picks one of World's real games and the site mints practice shares named after the team.

type Position = { mint: string; amount: string; team: string | null; side: string | null };
type Made = { address: string; mint: string; team: string | null; side: string | null; amountEach: string; maxClaims: number; claimed: number; claimEnd: number };
type Props = { program: string; rpc: string; gate: string | null; local: boolean; practice: boolean; testCreator: string | null; games: Game[] };
type Step =
  | { kind: "pick" }
  | { kind: "set"; position: Position; buy?: boolean }
  | { kind: "done"; address: string; position: Position; shares: number; each: number };

const UNIT = 1_000_000;
// ponytail: 0.01 SOL covers the new token accounts and both transactions' fees; part of it stays in the wallet.
const SETUP = 10_000_000;
function everyHalfMinute(onTick: () => void) {
  const timer = setInterval(onTick, 30_000);
  return () => clearInterval(timer);
}
const clock = () => Math.floor(Date.now() / 30_000) * 30;
const dollars = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
const tokens = (units: string | bigint) => Number(units) / UNIT;
const count = (n: number) => `${n} ${n === 1 ? "token" : "tokens"}`;
const condition = conditionOf;
const label = (p: { team: string | null; side: string | null }) => `${p.team ?? "Unknown token"}${p.side ? ` · ${p.side}` : ""}`;
/** A datetime-local value for `date`, in the visitor's own zone. */
const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const sols = (lamports: number | bigint) => (Number(lamports) / 1e9).toFixed(3);
/** "Sat 20:00" in the visitor's zone. */
const kickoffText = (seconds: number) => new Date(seconds * 1000).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "");
const cents = (price: number) => (price > 0 ? `${Math.max(1, Math.round(price * 100))}¢` : "");
/** "2d 4h", "3h 12m" or "12m". */
const until = (seconds: number) => {
  const s = Math.max(0, seconds);
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};
const HELD = "Your positions";
/** What `send` throws when a transaction left but its outcome is unknown: it may have landed. */
const UNCONFIRMED = "The transaction was sent but not confirmed here. Reload the page before trying again.";
const GAMES_SHOWN = 10;

type Order = { inAmount: string; minOutAmount: string; transaction?: string };
/** World's order for `lamports` of SOL into `mint`, through this site's route. With `wallet`, it carries the transaction. */
async function worldOrder(mint: string, lamports: bigint, wallet?: string): Promise<Order> {
  const response = await fetch(`/api/order?mint=${mint}&lamports=${lamports}${wallet ? `&wallet=${wallet}` : ""}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "World didn’t give a price. Try again.");
  return data;
}

export function Start(p: Props) {
  const { signer, connectWallet } = useWallet();
  // The time in seconds, to the half minute: enough to check a deadline without redrawing every second.
  const now = useSyncExternalStore(everyHalfMinute, clock, () => 0);
  const [positions, setPositions] = useState<Position[]>([]);
  const [made, setMade] = useState<Made[]>([]);
  const [step, setStep] = useState<Step>({ kind: "pick" });
  // What a buy, lock or collect is waiting on, shown in place: the page never swaps out while a wallet is asked.
  // `stage` is the step of the run (0 buy, 1 lock when buying; 0 alone otherwise).
  const [busy, setBusy] = useState<{ stage: number; text: string } | null>(null);
  // For the history listener, which is registered once and so cannot read `busy` itself.
  const busyNow = useRef(false);
  useEffect(() => {
    busyNow.current = !!busy;
  }, [busy]);
  const [error, setError] = useState("");
  const [shares, setShares] = useState("5");
  const [each, setEach] = useState("1");
  const [closes, setCloses] = useState("");
  // Which quick pick set the close time, if one did; typing a time clears it.
  const [closePick, setClosePick] = useState("");
  // The review shown before anything is signed, and the wallet that will sign once it is confirmed.
  const review = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<Signer | null>(null);
  // The match's kickoff when buying World tokens for it: claims must close by then, before the result can be known.
  const [kickoff, setKickoff] = useState(0);
  const [copied, setCopied] = useState(false);
  // Lamports the gate spends per sponsored claim, read from the chain once a wallet connects.
  const [perClaim, setPerClaim] = useState(0n);
  // World's price for the team being bought, as lamports per base unit of the token, after its slippage allowance.
  const [rate, setRate] = useState<{ mint: string; lamports: number } | null>(null);
  // World's asking price for the team being bought, for the set step's line.
  const [price, setPrice] = useState(0);
  const [tab, setTab] = useState("");
  const [allMade, setAllMade] = useState(false);
  const [allGames, setAllGames] = useState(false);
  // Each step draws one headline; when the step changes, keyboard and screen-reader focus moves to it.
  const heading = useRef<HTMLHeadingElement>(null);
  // Only when the step really changes, never on load (React runs effects twice on mount in development).
  const lastKind = useRef(step.kind);
  useEffect(() => {
    if (lastKind.current === step.kind) return;
    lastKind.current = step.kind;
    heading.current?.focus();
  }, [step.kind]);

  // The steps live in the browser's history too, so its back and forward (and the arrows in the top bar) move between
  // picking and setting instead of leaving the page. A finished lock replaces the set step, so back from it starts a
  // new giveaway rather than offering to lock the same one again. Next.js keeps its own state in each entry it is given.
  const lastSet = useRef<Step | null>(null);
  useEffect(() => {
    const here = (history.state ?? {}) as { ridge?: string };
    if (step.kind === "set") {
      lastSet.current = step;
      if (here.ridge !== "set") history.pushState({ ...history.state, ridge: "set" }, "");
    } else if (step.kind === "done") {
      lastSet.current = null;
      if (here.ridge === "set") history.replaceState({ ...history.state, ridge: "done" }, "");
    }
  }, [step]);
  useEffect(() => {
    const moved = (e: PopStateEvent) => {
      const to = (e.state ?? {}).ridge;
      // A transaction is on its way: the page stays where it is.
      if (busyNow.current) return;
      // A note about the step being left (a balance, a price) is not about the one arrived at.
      setError("");
      setStep((now) => {
        if (to === "set" && lastSet.current) return lastSet.current;
        return now.kind === "set" ? { kind: "pick" } : now;
      });
    };
    addEventListener("popstate", moved);
    return () => removeEventListener("popstate", moved);
  }, []);

  async function load(who: Signer) {
    const response = await fetch(`/api/creator?wallet=${who.address}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "Your wallet could not be read. Try again.");
    setPositions(data.positions);
    setMade(data.giveaways);
  }

  // What the gate spends per sponsored claim, read once: the set step prices fans' fees before any wallet connects.
  useEffect(() => {
    if (p.gate) claimCost(new Connection(p.rpc, "confirmed")).then(setPerClaim, () => {});
  }, [p.gate, p.rpc]);

  // The connected wallet's SOL, shown beside the cost as a swap app does; read again whenever the page regains focus,
  // so SOL added in the wallet shows on return.
  const [solHeld, setSolHeld] = useState<{ address: string; lamports: number } | null>(null);
  useEffect(() => {
    if (!signer) return;
    const chain = new Connection(p.rpc, "confirmed");
    const read = () => chain.getBalance(new PublicKey(signer.address)).then((b) => setSolHeld({ address: signer.address, lamports: Number(b) }), () => {});
    void read();
    addEventListener("focus", read);
    return () => removeEventListener("focus", read);
  }, [signer, p.rpc]);
  const have = signer && solHeld?.address === signer.address ? solHeld.lamports : null;

  // Whenever a wallet connects (in the header, or at Buy and lock), read what it holds and has made, quietly:
  // the page never waits on it, since the matches are shown before any wallet.
  const reading = useRef<string | null>(null);
  useEffect(() => {
    if (!signer) {
      reading.current = null;
      return;
    }
    if (reading.current === signer.address) return;
    reading.current = signer.address;
    load(signer).catch((e) => setError(e instanceof Error ? e.message : "Your wallet could not be read. Try again."));
    // load reads only stable props; the wallet is the one thing this waits on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signer]);

  /** A team was picked: set the shares and see the price first; the wallet is asked for at Buy and lock. */
  function pickTeam(position: Position, kickoff: number, ask: number) {
    setPrice(ask);
    setShares("5");
    setEach("1");
    setCloses(localInput(new Date(kickoff * 1000)));
    setClosePick("At kickoff");
    setKickoff(kickoff);
    setError("");
    setStep({ kind: "set", position, buy: true });
    if (p.practice) return;
    worldOrder(position.mint, 100_000_000n).then(
      (o) => setRate({ mint: position.mint, lamports: Number(o.inAmount) / Number(o.minOutAmount) }),
      (e) => setError(e.message),
    );
  }

  function choose(position: Position) {
    const held = tokens(position.amount);
    const n = Math.max(1, Math.min(5, Math.floor(held)));
    setShares(String(n));
    setEach(String(held / n >= 1 ? Math.floor(held / n) : Math.max(0.01, Math.floor((held / n) * 100) / 100)));
    if (!closes) {
      const soon = new Date(now * 1000 + 24 * 3600_000);
      soon.setMinutes(0, 0, 0);
      setCloses(localInput(soon));
      setClosePick("");
    }
    setKickoff(0);
    setError("");
    setStep({ kind: "set", position });
  }

  /** A transaction's page on the explorer; a local chain has none. */
  const explorer = (signature: string) => (p.local ? undefined : `https://solscan.io/tx/${signature}${p.practice ? "?cluster=devnet" : ""}`);

  /** Signs and sends `instructions` from the connected wallet; returns once confirmed. */
  async function send(instructions: TransactionInstruction[], approve: string, who: Signer = signer!, stage = 0) {
    const chain = new Connection(p.rpc, "confirmed");
    const latest = await chain.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: new PublicKey(who.address), ...latest }).add(...instructions);
    setBusy({ stage, text: approve });
    const signed = await who.sign(tx);
    setBusy({ stage, text: "Confirming on Solana" });
    const signature = await chain.sendRawTransaction(signed);
    toast("Transaction sent", explorer(signature));
    const outcome = await waitFor(chain, signature);
    if (outcome === "failed") throw new Error("Solana refused the transaction, and nothing moved. Try again.");
    if (outcome === "unknown") throw new Error(UNCONFIRMED);
  }

  const position = step.kind === "set" ? step.position : null;
  const buying = step.kind === "set" && !!step.buy;
  const n = Math.floor(Number(shares));
  const most = p.practice ? 20 : 500;
  const fansOk = Number.isInteger(Number(shares)) && n >= 1 && n <= most;
  const amount = Math.round(Number(each) * 100) / 100;
  const end = closes ? Math.floor(new Date(closes).getTime() / 1000) : 0;
  const held = position ? tokens(position.amount) : 0;
  const needed = Math.round(n * amount * UNIT);
  // Lamports of SOL that buy `needed` tokens at World's price, or 0 while the price is still on its way.
  const cost = buying && rate && rate.mint === position?.mint ? Math.max(1_000_000, Math.ceil(needed * rate.lamports)) : 0;
  const problem = !position
    ? ""
    : !fansOk
      ? `Choose a whole number of fans, 1 to ${most}.`
      : !(amount >= 0.01)
        ? "Each share needs at least $0.01."
        : !buying && n * amount > held + 1e-9
          ? `You hold ${count(held)}, enough for ${Math.floor(held / amount)} ${Math.floor(held / amount) === 1 ? "share" : "shares"} of ${dollars(amount)}. Choose fewer fans or less each.`
          : cost > 10e9
            ? "That costs more than 10 SOL. Choose fewer fans or less each."
            : !(end > now + 300)
              ? "Claims must close at least five minutes from now."
              : buying && kickoff && end > kickoff
                ? `Claims must close by kickoff, ${kickoffText(kickoff)}, before the result can be known.`
                : "";
  const sol = (Number(perClaim) * n) / 1e9;
  const total = cost ? cost + Number(perClaim) * n + SETUP : 0;
  // Known short of SOL for this buy: the button says so instead of failing after a press.
  const short = buying && !p.practice && total > 0 && have != null && have < total;
  // Dollars per lamport from World's own quote: its price per share over the SOL that buys one.
  const usd = rate && price ? price / (rate.lamports * UNIT) : 0;
  // The field the problem is about, for aria-invalid and for focus when the form is sent anyway.
  const wrong = !position
    ? ""
    : !fansOk
      ? "followers"
      : !(amount >= 0.01)
        ? "each"
        : problem && !problem.startsWith("Claims must close")
          ? "followers each"
          : problem
            ? "closes"
            : "";

  /** Buys `position` on World with SOL, waits until it lands, then locks it. */
  async function buy(position: Position, who: Signer) {
    if (problem || !cost) return;
    const chain = new Connection(p.rpc, "confirmed");
    const want = BigInt(needed);
    let signed: Uint8Array;
    try {
      setError("");
      setBusy({ stage: 0, text: "Getting World’s price" });
      // Known short (a wallet connected just now): back to the form, whose button then reads Not enough SOL.
      const balance = BigInt(await chain.getBalance(new PublicKey(who.address)));
      setSolHeld({ address: who.address, lamports: Number(balance) });
      if (balance < BigInt(total)) return setBusy(null);
      let lamports = BigInt(cost);
      let order = await worldOrder(position.mint, lamports, who.address);
      // World has no exact-amount-out order, so pay a little more if the slippage floor falls short. A wallet's own
      // quote can come in a few hundredths of a percent under the price read earlier, so the top-up carries 0.3%.
      if (BigInt(order.minOutAmount) < want) {
        lamports = (lamports * want * 1003n) / (BigInt(order.minOutAmount) * 1000n) + 1n;
        order = await worldOrder(position.mint, lamports, who.address);
        if (BigInt(order.minOutAmount) < want) throw new Error("World’s price moved. Try again.");
      }
      const need = lamports + perClaim * BigInt(n) + BigInt(SETUP);
      if (balance < need) throw new Error(`World’s price moved: this now needs up to ${sols(need)} SOL and ${who.name} has ${sols(balance)} SOL. Nothing was bought.`);
      setBusy({ stage: 0, text: `Approve in ${who.name}` });
      signed = await who.signRaw!(Uint8Array.from(atob(order.transaction!), (c) => c.charCodeAt(0)));
    } catch (e) {
      setBusy(null);
      setError(rejected(e) ? `You closed the request in ${who.name}. Nothing was bought.` : e instanceof Error ? e.message : "The purchase did not go through. Nothing was bought.");
      return;
    }
    setBusy({ stage: 0, text: "Buying on World" });
    const response = await fetch("/api/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transaction: btoa(String.fromCharCode(...signed)) }),
    }).catch(() => null);
    const sent = await response?.json().catch(() => ({}));
    // Lander or this site said no, so nothing reached Solana. Any other failure from here on may still have bought.
    if (response && !response.ok && response.status !== 500) {
      setBusy(null);
      setError(sent.error ?? "World did not take the order. Nothing was bought.");
      return;
    }
    if (response?.ok) toast("Purchase sent to World", explorer(sent.signature));
    const outcome = response?.ok ? await waitFor(chain, sent.signature) : "unknown";
    if (outcome === "failed") {
      setBusy(null);
      setError("The purchase failed on Solana. Nothing was bought.");
      return;
    }
    if (outcome === "unknown") {
      // Never offer a second purchase: show the wallet's positions, where a purchase that landed appears.
      await load(who).catch(() => {});
      setBusy(null);
      setStep({ kind: "pick" });
      setError("The purchase was sent but not confirmed here. If it went through, it is in your positions below; lock it from there. Otherwise check your wallet before buying again.");
      return;
    }
    toast("Bought on World", explorer(sent.signature));
    // Bought. If the lock does not go through, the page keeps this as a position the wallet holds, ready to lock.
    await lock({ ...position, amount: String(want) }, true, who);
  }

  /** The practice's stand-in for buying: World's game, practice shares minted by this site, then the same lock. */
  async function practiceLock(position: Position, who: Signer) {
    if (problem) return;
    try {
      setError("");
      setBusy({ stage: 0, text: "Making test shares" });
      const response = await fetch("/api/practice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: who.address, team: position.mint, shares: n, each: amount }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "The test shares weren’t made. Try again.");
      await lock({ ...position, mint: data.mint, amount: String(needed) }, true, who);
    } catch (e) {
      setBusy(null);
      setError(e instanceof Error ? e.message : "The test shares weren’t made. Try again.");
    }
  }

  async function lock(position: Position, bought: boolean, who: Signer) {
    if (problem) return;
    // After a purchase this is the run's second step.
    const stage = bought ? 1 : 0;
    try {
      setError("");
      const made = await createInstructions({
        program: new PublicKey(p.program),
        creator: new PublicKey(who.address),
        id: BigInt(Date.now()),
        mint: new PublicKey(position.mint),
        amountEach: BigInt(Math.round(amount * UNIT)),
        maxClaims: n,
        claimEnd: BigInt(end),
        gate: p.gate ? new PublicKey(p.gate) : undefined,
        gateFunding: perClaim,
        cash: !p.practice,
      });
      setBusy({ stage, text: "Preparing" });
      await send(made.instructions, `Approve in ${who.name}`, who, stage);
      toast("Prize locked. Your giveaway is open.");
      setBusy(null);
      setStep({ kind: "done", address: made.giveaway.toBase58(), position, shares: n, each: amount });
      void load(who).catch(() => {});
    } catch (e) {
      if (e instanceof Error && e.message === UNCONFIRMED) {
        // It may have locked: never offer a second lock. The pick step lists the giveaways this wallet made.
        void load(who).catch(() => {});
        setBusy(null);
        setStep({ kind: "pick" });
        setError(`${bought ? (p.practice ? "Test shares made. " : "Bought on World. ") : ""}The lock was sent but not confirmed here. If it went through, it is under Your giveaways. Reload the page before trying again.`);
        return;
      }
      setBusy(null);
      setStep({ kind: "set", position });
      setError(
        bought
          ? `${p.practice ? "Test shares made" : "Bought on World"}, but not locked yet${rejected(e) ? `: you closed the request in ${who.name}` : ""}. Press Lock the prize.`
          : rejected(e)
            ? `You closed the request in ${who.name}. Nothing was locked.`
            : e instanceof Error
              ? e.message
              : "The lock did not go through. Nothing was locked. Try again.",
      );
    }
  }

  async function collect(g: Made) {
    try {
      setError("");
      await send(
        await closeInstructions({ program: new PublicKey(p.program), creator: new PublicKey(signer!.address), giveaway: new PublicKey(g.address), mint: new PublicKey(g.mint), cash: !p.practice }),
        `Approve collecting in ${signer!.name}`,
      );
      await load(signer!);
      setBusy(null);
    } catch (e) {
      setBusy(null);
      setError(rejected(e) ? `You closed the request in ${signer!.name}.` : e instanceof Error && e.message === UNCONFIRMED ? UNCONFIRMED : "Collecting did not go through. Try again.");
    }
  }

  const link = step.kind === "done" ? `${origin}/g/${step.address}` : "";
  // World's crest, colour and match for a team's token, from the game list.
  const artOf = (mint: string): Art | null => {
    for (const g of p.games) {
      const t = g.teams.find((t) => t.mint === mint);
      if (t) return { team: t.team, crest: t.crest, color: t.color, match: g.title, kickoff: g.kickoff, league: g.league };
      if (g.draw?.mint === mint) return { team: "Draw", crest: null, color: null, match: g.title, kickoff: g.kickoff, league: g.league };
    }
    return null;
  };
  // Quick picks for when claims close: hours from now, never past kickoff (the result must not be known while fans can
  // still claim), and kickoff itself.
  const closePicks: { label: string; hours?: number }[] = [3, 6, 12, 24]
    .filter((h) => !kickoff || now + h * 3600 <= kickoff - 300)
    .map((h) => ({ label: `In ${h}h`, hours: h }));
  if (buying && kickoff) closePicks.push({ label: "At kickoff" });
  // The steps of a run: buying is two wallet approvals (World's order, then the lock); a held position is one.
  const stages = step.kind === "set" && step.buy ? [p.practice ? "Make test shares" : "Buy on World", "Lock on Solana"] : ["Lock on Solana"];
  const preview = step.kind === "set" ? { position: step.position, n, amount } : step.kind === "done" ? { position: step.position, n: step.shares, amount: step.each } : null;
  // One list at a time: the positions the wallet holds, then each league World has games in.
  const buyable = p.games.length > 0 && (p.practice || !signer || !!signer.signRaw);
  const tabs = [...(positions.length ? [HELD] : []), ...(buyable ? [...new Set(p.games.map((g) => g.league))] : [])];
  const current = tabs.includes(tab) ? tab : tabs[0];
  // A league's next ten games, about a phone screen; the Champions League's two match days are behind "Show all".
  const leagueGames = p.games.filter((g) => g.league === current);
  const shownMade = allMade ? made : made.slice(0, 4);
  return (
    <div className="page">
      <div className="start">
        <section className="start-main">
          {/* What the page is waiting on, for screen readers: one quiet region rather than the whole column. */}
          <p className="sr-only" role="status">
            {busy ? `${busy.text}…` : copied ? "Link copied" : ""}
          </p>

          {step.kind === "pick" && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                Pick the prize.
              </h1>
              {error && (
                <p className="act error" role="alert">
                  {error}
                </p>
              )}
              {busy && (
                <p className="act" aria-hidden="true">
                  {busy.text}…
                </p>
              )}
              {tabs.length > 1 && (
                <div className="track" role="group" aria-label="Prizes">
                  {tabs.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={t === current}
                      onClick={(e) => {
                        setTab(t);
                        setAllGames(false);
                        // On a phone the track scrolls sideways; bring a half-hidden tab fully into view.
                        e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              {current === HELD && (
                <ul className="positions">
                  {positions.map((position) => (
                    <li key={position.mint}>
                      <button type="button" onClick={() => choose(position)}>
                        <span>{label(position)}</span>
                        <span className="num">{count(tokens(position.amount))}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {current && current !== HELD && (
                <ul className="games">
                  {leagueGames
                    .slice(0, allGames ? undefined : GAMES_SHOWN)
                    .map((g) => (
                      <li key={g.title + g.kickoff}>
                        <span className="when">{kickoffText(g.kickoff)}</span>
                        {/* Home, the draw, away: the three ways the match can end, each with World's price. */}
                        {[g.teams[0], g.draw && { ...g.draw, team: "Draw" }, ...g.teams.slice(1)].map(
                          (t) =>
                            t && (
                              <button
                                key={t.mint}
                                type="button"
                                className={t.team === "Draw" ? "game-draw" : undefined}
                                onClick={() => pickTeam({ mint: t.mint, amount: "0", team: t.team, side: "Yes" }, g.kickoff, t.price)}
                              >
                                <span className="team-line">
                                  <Crest team={t.team} art={artOf(t.mint)} size={24} />
                                  {t.team}
                                </span>
                                <span className="num price">{cents(t.price)}</span>
                              </button>
                            ),
                        )}
                        {g.teams.length === 2 && g.teams.every((t) => t.price > 0) && (
                          // World's split for the match: home, the draw (what is left of a dollar), away.
                          <span className="game-bar" aria-hidden="true">
                            <span style={{ flexGrow: g.teams[0].price }} />
                            <span data-draw="" style={{ flexGrow: g.draw?.price || Math.max(0.03, 1 - g.teams[0].price - g.teams[1].price) }} />
                            <span style={{ flexGrow: g.teams[1].price }} />
                          </span>
                        )}
                      </li>
                    ))}
                </ul>
              )}
              {current && current !== HELD && !allGames && leagueGames.length > GAMES_SHOWN && (
                <button type="button" className="cancel more-games" onClick={() => setAllGames(true)}>
                  Show all {leagueGames.length}
                </button>
              )}
              {!current && (
                <>
                  <p className="lede">
                    {p.practice
                      ? "World’s games didn’t load. Try again in a moment."
                      : signer
                        ? "This wallet holds no World position on an upcoming game. In Phantom, open Predict, pick the game and buy the side you want to give away."
                        : "Connect a wallet to see the World positions you hold."}
                  </p>
                  {(p.practice || signer) && (
                    <div className="act">
                      <button type="button" className="quiet" onClick={() => (p.practice ? location.reload() : void load(signer!).catch((e) => setError(e.message)))}>
                        Check again
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {preview && (step.kind === "set" || step.kind === "done") && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {step.kind === "done" ? "Your prize is locked." : "Set the shares."}
              </h1>
              {step.kind === "set" && (
                <p className="lede">
                  {step.buy ? `${condition(step.position.team, step.position.side).replace(/^./, (c) => c.toUpperCase())}${price ? `, ${cents(price)} on World` : ""}.` : `${label(step.position)}, ${count(held)} in your wallet.`}{" "}
                  <button
                    type="button"
                    className="cancel inline"
                    disabled={!!busy}
                    onClick={() => {
                      if ((history.state ?? {}).ridge === "set") return history.back();
                      setError("");
                      setStep({ kind: "pick" });
                    }}
                  >
                    Change
                  </button>
                </p>
              )}
              {/* One panel: what fans will see beside the fields that shape it. Buying and locking run inside it, as a
                  swap does, so nothing on the page moves while the wallet asks. */}
              <form
                className="deal"
                style={{ "--team": artOf(preview.position.mint)?.color ?? "#262626" } as React.CSSProperties}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (step.kind !== "set" || busy) return;
                  // Not sendable yet: take the person to the field the note is about.
                  if (problem) return e.currentTarget.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
                  if ((buying && !cost && !p.practice) || short) return;
                  // The first moment a wallet is needed: ask for one here if none is connected.
                  const who = signer ?? (await connectWallet());
                  if (!who) return;
                  // Nothing is signed yet: say what the wallet is about to ask, as a swap's review does.
                  setPending(who);
                  review.current?.showModal();
                }}
              >
                <div className="preview-card" role="group" aria-label="What fans will see">
                  <span className="team-line">
                    <Crest team={preview.position.team} art={artOf(preview.position.mint)} size={40} />
                    <span>
                      <strong>{preview.position.team}</strong>
                      <span className="soft">
                        <Match art={artOf(preview.position.mint)} />
                      </span>
                    </span>
                  </span>
                  <p className="preview-h">
                    If {condition(preview.position.team, preview.position.side)}, each fan gets {dollars(preview.amount)}.
                  </p>
                  <dl className="facts three">
                    <div>
                      <dt>Shares left</dt>
                      <dd className="num">
                        {preview.n} of {preview.n}
                      </dd>
                    </div>
                    <div>
                      <dt>Closes in</dt>
                      <dd className="num">{end && now ? until(end - now) : "–"}</dd>
                    </div>
                    <div>
                      <dt>Cost to claim</dt>
                      <dd>{p.gate ? "Free" : "A fee"}</dd>
                    </div>
                  </dl>
                </div>

                {step.kind === "set" ? (
                  <div className="fields">
                    <fieldset disabled={!!busy}>
                      <label>
                        <span>Fans</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={500}
                          step={1}
                          value={shares}
                          onChange={(e) => setShares(e.target.value)}
                          required
                          aria-describedby="set-note"
                          aria-invalid={wrong.includes("followers") || undefined}
                        />
                      </label>
                      {buying && (
                        <div className="track close-picks" role="group" aria-label="Fans">
                          {[5, 10, 25, 50].filter((v) => v <= most).map((v) => (
                            <button key={v} type="button" aria-pressed={shares === String(v)} onClick={() => setShares(String(v))}>
                              {v}
                            </button>
                          ))}
                        </div>
                      )}
                      <label>
                        <span>Each fan gets if {condition(step.position.team, step.position.side)}</span>
                        <span className="money">
                          <span>$</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0.01}
                            step={0.01}
                            value={each}
                            onChange={(e) => setEach(e.target.value)}
                            required
                            aria-describedby="set-note"
                            aria-invalid={wrong.includes("each") || undefined}
                          />
                        </span>
                      </label>
                      {buying && (
                        <div className="track close-picks" role="group" aria-label="Each fan gets">
                          {[1, 2, 5].map((v) => (
                            <button key={v} type="button" aria-pressed={each === String(v)} onClick={() => setEach(String(v))}>
                              ${v}
                            </button>
                          ))}
                        </div>
                      )}
                      <label>
                        <span>Claims close</span>
                        <input
                          type="datetime-local"
                          value={closes}
                          onChange={(e) => {
                            setCloses(e.target.value);
                            setClosePick("");
                          }}
                          max={buying && kickoff ? localInput(new Date(kickoff * 1000)) : undefined}
                          required
                          aria-describedby="set-note"
                          aria-invalid={wrong === "closes" || undefined}
                        />
                      </label>
                      {closePicks.length > 1 && (
                        <div className="track close-picks" role="group" aria-label="Close claims">
                          {closePicks.map((c) => (
                            <button
                              key={c.label}
                              type="button"
                              aria-pressed={closePick === c.label}
                              onClick={() => {
                                setCloses(localInput(new Date((c.hours ? Math.floor(Date.now() / 1000) + c.hours * 3600 : kickoff) * 1000)));
                                setClosePick(c.label);
                              }}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </fieldset>
                    <div className="deal-act">
                      {buying && !p.practice && cost && !problem ? (
                        // What the buy costs and what the wallet holds, above the button as a swap app lists them: SOL with
                        // Solana's mark, dollars beside it from World's own quote.
                        <dl className="pay" id="set-note">
                          <div className="pay-total">
                            <dt>You pay up to</dt>
                            <dd>
                              <SolanaMark />
                              <span className="num">{sols(total)} SOL</span>
                              {usd ? <span className="usd num">{dollars(Math.ceil(total * usd * 100) / 100)}</span> : null}
                            </dd>
                          </div>
                          {p.gate && (
                            <div>
                              <dt>Fans’ claim fees, included</dt>
                              <dd>
                                <SolanaMark />
                                <span className="num">{sol.toFixed(3)} SOL</span>
                              </dd>
                            </div>
                          )}
                          {have != null && (
                            <div>
                              <dt>Your balance</dt>
                              <dd>
                                <SolanaMark />
                                <span className="num">{sols(have)} SOL</span>
                              </dd>
                            </div>
                          )}
                        </dl>
                      ) : (
                        <p id="set-note" className={problem ? "error" : undefined}>
                          {problem ||
                            (buying && p.practice
                              ? `≈ ${dollars(price * n * amount)} on World · free on devnet`
                              : buying
                                ? "Getting World’s price…"
                                : p.gate
                                  ? `+ ${sol.toFixed(4)} SOL for fans’ fees`
                                  : "Fans pay their own fee.")}
                        </p>
                      )}
                      {busy ? (
                        // One step at a time, as a swap's approval does, in the button's place and height: the step's
                        // number, its name, what it waits on, and a track with one segment per step.
                        <div className="run">
                          <div className="run-now">
                            <span className="run-mark num">{busy.stage + 1}</span>
                            <strong>{stages[busy.stage]}</strong>
                            <span className="run-text">{busy.text}…</span>
                          </div>
                          {stages.length > 1 && (
                            <span className="run-track" aria-hidden="true">
                              {stages.map((name, i) => (
                                <span key={name} data-on={i <= busy.stage || undefined} />
                              ))}
                            </span>
                          )}
                        </div>
                      ) : (
                        // Stays in the tab order while it can't be sent, so the note above it is found and the click explains itself.
                        <button type="submit" className="go" aria-disabled={!!problem || short || (buying && !cost && !p.practice)}>
                          {short ? "Not enough SOL" : buying ? (p.practice ? "Lock the prize" : "Buy and lock") : "Lock the prize"}
                        </button>
                      )}
                    </div>
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="fields">
                    <p className="link">
                      <code>{link}</code>
                    </p>
                    <div className="choices">
                      <button
                        type="button"
                        className="go"
                        onClick={() =>
                          void navigator.clipboard
                            .writeText(link)
                            .then(() => setCopied(true))
                            .catch(() => setCopied(false))
                        }
                      >
                        {copied ? "Link copied" : "Copy link"}
                      </button>
                      <a
                        className="quiet"
                        href={`https://x.com/intent/post?text=${encodeURIComponent(
                          `${p.practice ? "On Solana devnet: if" : "If"} ${condition(step.position.team, step.position.side)}, ${step.shares === 1 ? `the first to claim gets ${dollars(step.each)}` : `the first ${step.shares} to claim get ${dollars(step.each)} each`}. ${p.practice ? "" : "The prize is locked on Solana and paid by World. "}Claim a share:`,
                        )}&url=${encodeURIComponent(link)}`}
                        rel="noopener"
                      >
                        Post on X
                      </a>
                      <Link className="quiet" href={`/g/${step.address}`}>
                        Open the page
                      </Link>
                    </div>
                  </div>
                )}
              </form>
              <dialog ref={review} className="wallets claim-modal" aria-labelledby="review-title">
                <div className="wallets-head">
                  <h2 id="review-title">Review</h2>
                  <button type="button" className="icon-button" aria-label="Close" onClick={() => review.current?.close()}>
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <path d="M3 3l10 10M13 3 3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
                {step.kind === "set" && (
                  <>
                    <ol className="review-steps">
                      {step.buy && (
                        <li>
                          <span className="run-mark num">1</span>
                          <span>
                            <strong>{p.practice ? "Make test shares" : "Buy on World"}</strong>
                            <span className="soft">
                              {p.practice ? "Free on devnet" : `Pay up to ${sols(cost)} SOL`}, receive {Number.isInteger(n * amount) ? n * amount : (n * amount).toFixed(2)} {step.position.team} {step.position.side}
                            </span>
                          </span>
                        </li>
                      )}
                      <li>
                        <span className="run-mark num">{step.buy ? 2 : 1}</span>
                        <span>
                          <strong>Lock on Solana</strong>
                          <span className="soft">
                            {n} {n === 1 ? "share" : "shares"} of {dollars(amount)} for fans{p.gate ? `, plus ${sol.toFixed(3)} SOL for their claim fees` : ""}
                          </span>
                        </span>
                      </li>
                    </ol>
                    <p className="review-note">
                      {pending?.name ?? "Your wallet"} will ask you to approve {step.buy && !p.practice ? "twice, once for each step" : "once"}.
                    </p>
                    <button
                      type="button"
                      className="go wide"
                      onClick={() => {
                        review.current?.close();
                        if (!pending) return;
                        void (step.buy ? (p.practice ? practiceLock(step.position, pending) : buy(step.position, pending)) : lock(step.position, false, pending));
                      }}
                    >
                      Confirm in {pending?.name ?? "wallet"}
                    </button>
                  </>
                )}
              </dialog>
            </>
          )}
        </section>

        <aside className="start-rail">
          {step.kind === "pick" && made.length > 0 ? (
            <section className="made">
              <h2>Your giveaways</h2>
              <ul>
                {shownMade.map((g) => {
                  const over = now > g.claimEnd || g.claimed >= g.maxClaims;
                  return (
                    <li key={g.address}>
                      <div>
                        <Link href={`/g/${g.address}`}>{label(g)}</Link>
                        <span className="num" id={`made-${g.address}`}>
                          {g.claimed} of {g.maxClaims} claimed · {dollars(tokens(g.amountEach))} each
                        </span>
                      </div>
                      {over ? (
                        <button type="button" className="quiet" aria-describedby={`made-${g.address}`} onClick={() => void collect(g)}>
                          Collect
                        </button>
                      ) : (
                        <span className="state">Open</span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {made.length > shownMade.length && (
                <button type="button" className="cancel" onClick={() => setAllMade(true)}>
                  Show all {made.length}
                </button>
              )}
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
