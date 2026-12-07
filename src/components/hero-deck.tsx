"use client";

import { conditionOf } from "@/lib/offer";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Clock, Fans } from "@/components/icons";
import { Crest, Match } from "@/components/team";
import { Countdown } from "@/components/time";
import { Odds } from "@/components/odds";
import type { Listed } from "@/lib/giveaways";
import type { Live } from "@/lib/world-api";

// The landing's live card: each open giveaway in turn, five seconds each, with dots to pick one. It stops while the
// pointer or keyboard is on it, has a pause button, and does not move at all under reduced motion.

const dollars = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);
function watchMotion(onChange: () => void) {
  const query = matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function HeroDeck({ rows }: { rows: (Listed & { live: Live | null; state?: "open" | "full" | "closed"; ended?: boolean })[] }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = useSyncExternalStore(watchMotion, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
  const turning = rows.length > 1 && !still && !paused;
  useEffect(() => {
    if (!turning || held) return;
    const timer = setInterval(() => setAt((n) => (n + 1) % rows.length), 5000);
    return () => clearInterval(timer);
  }, [turning, held, rows.length]);
  const g = rows[at % rows.length];
  const each = Number(g.amountEach) / 1e6;

  return (
    <div className="deck" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <Link key={g.address} className="land-card deck-card" href={`/g/${g.address}`} style={{ "--team": g.art?.color ?? "#262626" } as React.CSSProperties}>
        <span className="team-line">
          <Crest team={g.team} art={g.art} size={48} />
          <span>
            <strong>{g.team}</strong>
            <span className="soft">
              <Match art={g.art} />
            </span>
          </span>
        </span>
        <span className="land-offer">
          If {conditionOf(g.team, g.side)}, you get <span className="gold">{dollars(each)}</span>.
        </span>
        {g.live && <Odds live={g.live} />}
        <span className="land-rows">
          <span>
            <Fans />
            <span className="sr-only">Shares left:</span>
            <strong className="num">
              {g.maxClaims - g.claimed}/{g.maxClaims}
            </strong>
          </span>
          <span>
            <Clock />
            <span className="sr-only">Closes in:</span>
            <strong>{g.ended ? "Claims closed" : <Countdown at={g.claimEnd} />}</strong>
          </span>
        </span>
        <span className="go wide">{g.state === "full" ? "Fully claimed · see it" : g.state === "closed" ? "See the giveaway" : "Claim free share"}</span>
      </Link>
      {rows.length > 1 && (
        <div className="dots">
          <div role="group" aria-label="Open giveaways">
            {rows.map((r, n) => (
              <button key={r.address} type="button" aria-label={`${r.team}, ${dollars(Number(r.amountEach) / 1e6)} each${r.art ? `, ${r.art.match}` : ""}`} aria-pressed={n === at % rows.length} onClick={() => setAt(n)} />
            ))}
          </div>
          {!still && (
            <button type="button" className="icon-button" aria-label={paused ? "Play" : "Pause"} onClick={() => setPaused(!paused)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                {paused ? <path d="M5 3.5v9l7-4.5z" fill="currentColor" /> : <path d="M5 3.5v9M11 3.5v9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}
              </svg>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
