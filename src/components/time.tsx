"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { resolveAt } from "@/lib/resolve";
import type { Timing } from "@/lib/world-api";

// Times are drawn in the browser, in the visitor's own zone. `at` is Unix seconds.
// The server cannot know the visitor's clock or zone, so each piece has a placeholder for the first paint.

const two = (n: number) => String(n).padStart(2, "0");
const never = () => () => {};
function everySecond(onTick: () => void) {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}

/** Counts down to `at`: "2d 04:12:33". When it reaches zero the page is read again, so it shows what the chain now says. */
export function Countdown({ at }: { at: number }) {
  const router = useRouter();
  const now = useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000), () => null);
  const over = now != null && now > at;
  useEffect(() => {
    // The chain's clock can trail this one by a few seconds; wait them out before asking.
    if (!over) return;
    const timer = setTimeout(() => router.refresh(), 4000);
    return () => clearTimeout(timer);
  }, [over, router]);
  if (now == null) return <span className="num">–d ––:––:––</span>;
  const s = Math.max(0, at - now);
  // In the mono every character is the same width, so the clock does not jitter.
  return (
    <span className="num">
      {s >= 86400 && `${Math.floor(s / 86400)}d `}
      {two(Math.floor(s / 3600) % 24)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}
    </span>
  );
}

function written(at: number) {
  const d = new Date(at * 1000);
  return `${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} at ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

/** "Sunday 6 December at 16:30" in the visitor's zone. */
export function LocalTime({ at }: { at: number }) {
  const text = useSyncExternalStore(never, () => written(at), () => "–");
  return <time dateTime={new Date(at * 1000).toISOString()}>{text}</time>;
}

/** "Sat 5 Dec, 12:30" in the visitor's zone, for a kickoff. */
export function ShortTime({ at }: { at: number }) {
  const text = useSyncExternalStore(
    never,
    () => new Date(at * 1000).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    () => "–",
  );
  return <time dateTime={new Date(at * 1000).toISOString()}>{text}</time>;
}

/** "13h 04m" or "2d 4h" to `at`, kept current each half minute: a list row's short clock. */
export function Until({ at }: { at: number }) {
  const now = useSyncExternalStore(everyHalfMinute, () => Math.floor(Date.now() / 30_000) * 30, () => null);
  if (now == null) return <span className="num">–</span>;
  const s = Math.max(0, at - now);
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return <span className="num">{d ? `${d}d ${h}h` : h ? `${h}h ${two(m)}m` : `${m}m`}</span>;
}
function everyHalfMinute(onTick: () => void) {
  const timer = setInterval(onTick, 30_000);
  return () => clearInterval(timer);
}

/**
 * The resolution clock for a match's market, counting each second: "Kickoff in 02:10:04", "Full time in about 00:41:12",
 * "Waiting for World’s result", "Final in 00:04:12", "Resolved". `short` gives a list row's form: "Kickoff 2h 10m".
 */
export function ResolveClock({ timing, short = false }: { timing: Timing; short?: boolean }) {
  const now = useSyncExternalStore(everySecond, () => Math.floor(Date.now() / 1000), () => null);
  if (now == null) return <span className="num">–</span>;
  const { label, at } = resolveAt(timing, now);
  if (at == null) return <span>{label}</span>;
  const s = Math.max(0, at - now);
  if (short) {
    const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    const word = label === "Kickoff in" ? "Kickoff" : label === "Final in" ? "Final" : "Full time";
    return (
      <span>
        {word} <span className="num">{d ? `${d}d ${h}h` : h ? `${h}h ${two(m)}m` : `${m}m ${two(s % 60)}s`}</span>
      </span>
    );
  }
  return (
    <span>
      {label}{" "}
      <span className="num">
        {s >= 86400 && `${Math.floor(s / 86400)}d `}
        {two(Math.floor(s / 3600) % 24)}:{two(Math.floor(s / 60) % 60)}:{two(s % 60)}
      </span>
    </span>
  );
}
