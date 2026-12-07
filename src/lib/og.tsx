import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The card a link to Ridge unfolds into on X, WhatsApp, Telegram and the rest: the smoke, the team's image from World and the offer in
// large type. The smoke is a still render of the site's own SVG smoke (the renderer cannot run SVG filters), and the
// fonts are static cuts of the site's Instrument Sans and DM Mono (it cannot read variable fonts or woff2).

const dir = join(process.cwd(), "src/og");
const files = Promise.all(["instrument-sans-700.ttf", "instrument-sans-500.ttf", "dm-mono-500.ttf", "smoke.jpg"].map((f) => readFile(join(dir, f))));

/** World's team image as a data URL, or null when it does not arrive in time (the card then goes without it). */
const images = new Map<string, string>();
async function image(url: string | null | undefined) {
  if (!url) return null;
  if (images.has(url)) return images.get(url)!;
  const got = await fetchImage(url);
  if (got) images.set(url, got);
  return got;
}
/** True once a card's crest has loaded (or it has none): a card drawn without it is not worth keeping. */
export const crestReady = async (url: string | null | undefined) => !url || (await image(url)) !== null;
async function fetchImage(url: string) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!r.ok) return null;
    return `data:${r.headers.get("content-type") ?? "image/png"};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

const fonts = async () => {
  const [bold, medium, mono] = await files;
  return [
    { name: "Instrument Sans", data: bold, weight: 700 as const, style: "normal" as const },
    { name: "Instrument Sans", data: medium, weight: 500 as const, style: "normal" as const },
    { name: "DM Mono", data: mono, weight: 500 as const, style: "normal" as const },
  ];
};

export type Claim = {
  team: string;
  /** False when the giveaway pays if the team doesn't win. */
  backs: boolean;
  /** "Arsenal wins" or "Arsenal doesn’t win". */
  condition: string;
  each: string;
  left: number;
  max: number;
  match: string | null;
  when: string | null;
  crest?: string | null;
  color?: string | null;
};

/**
 * A shared giveaway's card: the question to the fan on the left ("Fans here trust Arsenal. Do you?"), and on the right
 * the claim itself as it looks on the site: the team, what a share pays, how many are left, the two steps and the fee.
 */
export async function claimCard(c: Claim) {
  const smoke = (await files)[3];
  const crest = await image(c.crest);
  const team = c.color ?? "#e5e5e5";
  const big = c.team.length > 11 ? 56 : 68;
  const step = (n: number, text: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 22, fontWeight: 500 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 32, height: 32, borderRadius: 16, border: "2px solid rgba(255,255,255,0.55)", fontFamily: "DM Mono", fontSize: 17 }}>{n}</div>
      <span>{text}</span>
    </div>
  );
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: "#000", color: "#fff", fontFamily: "Instrument Sans" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${smoke.toString("base64")}`} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, #000 0%, rgba(0,0,0,0.92) 52%, rgba(0,0,0,0.55) 100%)" }} />
      <div style={{ position: "relative", display: "flex", width: 1200, height: 630, padding: "52px 64px", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="48" height="48" viewBox="0 0 64 64">
              <rect width="64" height="64" rx="16" fill="#fff" />
              <path d="M12 44 26 24l9 12 6-8 11 16" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span style={{ fontSize: 34, fontWeight: 700 }}>Ridge</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: big, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2 }}>
              <span>{c.team === "Draw" ? `Fans here ${c.backs ? "expect" : "doubt"}` : `Fans here ${c.backs ? "trust" : "doubt"}`}</span>
              <span style={{ color: team === "#e5e5e5" ? "#fff" : lighten(team) }}>{c.team === "Draw" ? "a draw." : `${c.team}.`}</span>
              <span>Do you?</span>
            </div>
            {c.match && (
              <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#cfcfcf" }}>{`${c.match}${c.when ? ` · ${c.when}` : ""}`}</div>
            )}
          </div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 500, color: "#bdbdbd" }}>Paid by World in CASH after full time</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignSelf: "center", width: 440, padding: "26px 28px 28px", gap: 18, background: "#111", borderRadius: 28, border: "2px solid rgba(255,255,255,0.14)", borderTop: `8px solid ${team}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {crest ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={crest} width={56} height={56} alt="" style={{ borderRadius: 14 }} />
            ) : (
              <div style={{ display: "flex", width: 56, height: 56, borderRadius: 14, background: team }} />
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 26, fontWeight: 700 }}>{c.team}</span>
              <span style={{ fontSize: 18, fontWeight: 500, color: "#a3a3a3" }}>Free giveaway on Ridge</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 34, fontWeight: 700, lineHeight: 1.12, letterSpacing: -0.8 }}>
            <span>{`If ${c.condition},`}</span>
            <span>{`you get ${c.each}.`}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderTop: "1px solid rgba(255,255,255,0.14)", borderBottom: "1px solid rgba(255,255,255,0.14)", fontSize: 20 }}>
            <span style={{ color: "#a3a3a3" }}>Shares left</span>
            <span style={{ fontFamily: "DM Mono" }}>{`${c.left} of ${c.max}`}</span>
          </div>
          {step(1, "Connect a wallet")}
          {step(2, "Claim your share")}
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 }}>
            <span style={{ color: "#a3a3a3" }}>Fees</span>
            <span style={{ fontFamily: "DM Mono" }}>0 SOL · Ridge pays</span>
          </div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 60, borderRadius: 30, background: "#efefed", color: "#000", fontSize: 24, fontWeight: 700 }}>Claim free share</div>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: await fonts() },
  );
}

export type Position = {
  team: string;
  token: string;
  condition: string;
  each: string;
  wallet: string;
  crest?: string | null;
  color?: string | null;
  match: string | null;
  /** Once World has paid this wallet: what it won ("$1") and why ("Arsenal won", "it was a draw"). */
  won?: { amount: string; because: string } | null;
};

/** A fan's share as a card to post: what they hold, what it pays, and where it came from. */
export async function positionCard(c: Position) {
  const smoke = (await files)[3];
  const crest = await image(c.crest);
  const team = c.color ?? "#e5e5e5";
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: "#000", color: "#fff", fontFamily: "Instrument Sans" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${smoke.toString("base64")}`} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, #000 0%, rgba(0,0,0,0.92) 50%, rgba(0,0,0,0.35) 100%)" }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: 1200, height: 630, padding: "52px 64px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="48" height="48" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="16" fill="#fff" />
            <path d="M12 44 26 24l9 12 6-8 11 16" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontSize: 34, fontWeight: 700 }}>Ridge</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, width: 760 }}>
          <span style={{ fontSize: 34, fontWeight: 500, color: "#cfcfcf" }}>{c.won ? "I won" : "I’m holding"}</span>
          <span style={{ fontSize: c.won ? 120 : c.token.length > 18 ? 68 : 86, fontWeight: 700, lineHeight: 1.02, letterSpacing: -2.5, color: team === "#e5e5e5" ? "#fff" : lighten(team) }}>
            {c.won ? `${c.won.amount} in CASH` : c.token}
          </span>
          <span style={{ fontSize: 36, fontWeight: 700 }}>{c.won ? `Because ${c.won.because}. Paid by World.` : `Pays ${c.each} if ${c.condition}.`}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, fontWeight: 500, color: "#bdbdbd" }}>
          <span>{`Claimed free on Ridge${c.match ? ` · ${c.match}` : ""}`}</span>
          <span style={{ fontFamily: "DM Mono" }}>{`${c.wallet.slice(0, 4)}…${c.wallet.slice(-4)}`}</span>
        </div>
      </div>
      {crest && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={crest} width={260} height={260} alt="" style={{ position: "absolute", right: 96, top: 170, borderRadius: 56, border: "10px solid #000" }} />
      )}
    </div>,
    { width: 1200, height: 630, fonts: await fonts() },
  );
}

export type Result = {
  team: string;
  /** "Full time: a draw" style line: how the match ended, or null when World no longer lists it. */
  final: string | null;
  /** What happened to the shares, in a sentence: "Arsenal didn’t win, so the shares expired." */
  outcome: string;
  paid: boolean;
  each: string;
  claimed: number;
  max: number;
  total: string;
  match: string | null;
  crest?: string | null;
  color?: string | null;
};

/** A settled giveaway's card: how the match ended on the left; on the right, what the fans who claimed got. */
export async function resultCard(c: Result) {
  const smoke = (await files)[3];
  const crest = await image(c.crest);
  const team = c.color ?? "#e5e5e5";
  const row = (label: string, value: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderTop: "1px solid rgba(255,255,255,0.14)", fontSize: 21 }}>
      <span style={{ color: "#a3a3a3" }}>{label}</span>
      <span style={{ fontFamily: "DM Mono" }}>{value}</span>
    </div>
  );
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: "#000", color: "#fff", fontFamily: "Instrument Sans" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${smoke.toString("base64")}`} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, #000 0%, rgba(0,0,0,0.92) 52%, rgba(0,0,0,0.55) 100%)" }} />
      <div style={{ position: "relative", display: "flex", width: 1200, height: 630, padding: "52px 64px", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <svg width="48" height="48" viewBox="0 0 64 64">
              <rect width="64" height="64" rx="16" fill="#fff" />
              <path d="M12 44 26 24l9 12 6-8 11 16" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span style={{ fontSize: 34, fontWeight: 700 }}>Ridge</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 72, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2 }}>
              <span>Full time.</span>
              <span style={{ color: c.paid ? (team === "#e5e5e5" ? "#fff" : lighten(team)) : "#fff" }}>{c.final ?? (c.paid ? "Paid out." : "Shares expired.")}</span>
            </div>
            {c.match && <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: "#cfcfcf" }}>{c.match}</div>}
          </div>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 500, color: "#bdbdbd" }}>Settled by World on Solana</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignSelf: "center", width: 440, padding: "26px 28px 28px", gap: 14, background: "#111", borderRadius: 28, border: "2px solid rgba(255,255,255,0.14)", borderTop: `8px solid ${team}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {crest ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={crest} width={56} height={56} alt="" style={{ borderRadius: 14 }} />
            ) : (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 56, height: 56, borderRadius: 14, background: "#262626", fontSize: 30, fontWeight: 700 }}>
                {c.team === "Draw" ? "=" : c.team.slice(0, 1)}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 26, fontWeight: 700 }}>{c.team === "Draw" ? "Draw giveaway" : `${c.team} giveaway`}</span>
              <span style={{ fontSize: 18, fontWeight: 500, color: "#a3a3a3" }}>Settled</span>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, lineHeight: 1.15, letterSpacing: -0.6 }}>{c.outcome}</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {row("Fans who claimed", `${c.claimed} of ${c.max}`)}
            {row("Each share paid", c.paid ? c.each : "$0")}
            {row("Paid by World", c.paid ? c.total : "$0")}
          </div>
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 56, borderRadius: 28, background: "#efefed", color: "#000", fontSize: 22, fontWeight: 700 }}>
            {c.paid ? "Paid in CASH" : "Next match on Ridge"}
          </div>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: await fonts() },
  );
}

/** A team colour lifted toward white so it reads as text on black (Chelsea's navy, for one, would not). */
function lighten(hex: string) {
  const n = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (!Number.isFinite(n)) return "#fff";
  const mix = (v: number) => Math.round(v + (255 - v) * 0.35);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export type Card = { headline: string; line?: string | null; crest?: string | null; facts: string[] };

export async function card(c: Card) {
  const [bold, medium, mono, smoke] = await files;
  const crest = await image(c.crest);
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: "flex", position: "relative", background: "#000", color: "#fff", fontFamily: "Instrument Sans" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`data:image/jpeg;base64,${smoke.toString("base64")}`} width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} alt="" />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 630, display: "flex", background: "linear-gradient(90deg, #000 0%, rgba(0,0,0,0.94) 46%, rgba(0,0,0,0) 74%)" }} />
      <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: 1200, height: 630, padding: "52px 64px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="48" height="48" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="16" fill="#fff" />
            <path d="M12 44 26 24l9 12 6-8 11 16" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span style={{ fontSize: 34, fontWeight: 700 }}>Ridge</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, width: crest ? 700 : 900 }}>
          <div style={{ fontSize: 70, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2, whiteSpace: "pre-line" }}>{c.headline}</div>
          {c.line && <div style={{ fontSize: 26, fontWeight: 500, color: "#d4d4d4" }}>{c.line}</div>}
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          {c.facts.map((f, i) => (
            <div
              key={f}
              style={{
                display: "flex",
                fontFamily: "DM Mono",
                fontSize: 24,
                padding: "10px 20px",
                borderRadius: 999,
                background: i === 0 ? "#efefed" : "#000",
                color: i === 0 ? "#000" : "#fff",
                border: i === 0 ? "2px solid #efefed" : "2px solid rgba(255,255,255,0.45)",
              }}
            >
              {f}
            </div>
          ))}
        </div>
      </div>
      {crest && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={crest} width={300} height={300} alt="" style={{ position: "absolute", right: 96, top: 165, borderRadius: 64, border: "10px solid #000" }} />
      )}
    </div>,
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Instrument Sans", data: bold, weight: 700, style: "normal" },
        { name: "Instrument Sans", data: medium, weight: 500, style: "normal" },
        { name: "DM Mono", data: mono, weight: 500, style: "normal" },
      ],
    },
  );
}
