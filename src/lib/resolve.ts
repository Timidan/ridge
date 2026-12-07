import type { Timing } from "@/lib/world-api";

// ponytail: a football match runs about 1h55m from kickoff (two halves, half time, stoppage); World closes the market
// when the result is in, so before then the full time below is an estimate.
const MATCH = 115 * 60;

/** Where a match's market stands on the way to being resolved, now: a label, and the time it counts to (null for none). */
export function resolveAt(t: Timing, now: number): { label: string; at: number | null } {
  if (t.final) return { label: t.final === "draw" ? "Full time: draw" : `${t.final} won`, at: null };
  if (t.status === "finalized") return { label: "Resolved", at: null };
  if (t.status === "determined") {
    const final = (t.closedAt ?? now) + t.dispute;
    return now < final ? { label: "Final in", at: final } : { label: "Result posted, World is finalizing", at: null };
  }
  if (now < t.kickoff) return { label: "Kickoff in", at: t.kickoff };
  if (now < t.kickoff + MATCH) return { label: "Full time in about", at: t.kickoff + MATCH };
  return { label: "Waiting for World’s result", at: null };
}
