import { type Connection, PublicKey } from "@solana/web3.js";
import { tokenName } from "./token-meta.ts";

// World's HTTP APIs (docs.world.xyz/api-access/endpoints, read 4 Dec 2026). Server only: every request carries
// WORLD_API_KEY. A purchase is GET /order, the creator's wallet signs, then Lander adds World's own signature and
// sends it to Solana.

const METADATA = "https://api.world.xyz/api/v1";
const ORDER = "https://quote-api.world.xyz/order";
const LANDER = "https://lander.world.xyz";
const CASH = "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH";
export const SOL = "So11111111111111111111111111111111111111112";

/** True when this server holds a World API key, so creators can buy the prize here. */
export const canBuy = () => !!process.env.WORLD_API_KEY;

async function world(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { cache: "no-store", ...init, headers: { ...init.headers, "x-api-key": process.env.WORLD_API_KEY ?? "" } });
  return { ok: response.ok, data: await response.json().catch(() => null) };
}

type WorldMarket = {
  ticker: string;
  title: string;
  status: string;
  /** Unix seconds as strings: when World closed the market (at full time), and the latest it will close. */
  closedAt?: string;
  closeTime?: string;
  disputeWindowSeconds?: string;
  yesAsk?: string;
  result?: string;
  imageUrl?: string;
  metadata?: { team_color?: string };
  accounts?: Record<string, { yesMint?: string }>;
};
type WorldEvent = { ticker: string; title: string; strikeDate: number; tags?: string[]; uniqueTraders?: number; markets?: WorldMarket[] };
/** `price` is World's asking price for one token that pays $1, in dollars. `crest` and `color` are World's for the team. */
export type Game = {
  title: string;
  kickoff: number;
  league: string;
  teams: { mint: string; team: string; price: number; crest: string | null; color: string | null }[];
  /** World's draw market for the game, when it has one open: the token that pays if the match ends level. */
  draw: { mint: string; price: number } | null;
};
/** How World shows a team's market: its crest and colour, and the match it belongs to. */
export type Art = { team: string; crest: string | null; color: string | null; match: string; kickoff: number; league: string };

// World's league tags, named as fans name them, in the order the creator's page lists them.
const LEAGUES: Record<string, string> = { epl: "Premier League", laliga: "LaLiga", ucl: "Champions League", seriea: "Serie A", bundesliga: "Bundesliga", ligue1: "Ligue 1", mls: "MLS" };
const league = (tags: string[] = []) => LEAGUES[tags.find((t) => t in LEAGUES) ?? ""] ?? "Other";

/**
 * World's football matches in one state, kept a minute: "active" (open), "determined" (result posted, being confirmed)
 * or "finalized" (settled; newest first, so the first page covers the last few days). A match has a draw market; a
 * season-long "who wins the league" event does not.
 */
type Status = "active" | "determined" | "finalized";
async function load(status: Status): Promise<WorldEvent[]> {
  const { ok, data } = await world(`${METADATA}/events?status=${status}&withNestedMarkets=true&tags=soccer&limit=${status === "active" ? 200 : 100}`);
  if (!ok || !Array.isArray(data?.events)) throw new Error(`World's ${status} events did not load`);
  return (data.events as WorldEvent[]).filter((e) => e.markets?.some((m) => m.ticker.endsWith("-DRAW")));
}
// Parsed once and kept in this process (World's list is about 0.7 MB). Past a minute the kept copy is still served
// while one shared request fetches the next, so no page waits on World once the first copy has arrived.
// ponytail: one server process; a second one would keep its own copy, which is fine.
const kept = new Map<Status, { at: number; list: WorldEvent[] }>();
const loading = new Map<Status, Promise<WorldEvent[]>>();
function refresh(status: Status) {
  let next = loading.get(status);
  if (!next) {
    next = load(status)
      .then((list) => (kept.set(status, { at: Date.now(), list }), list))
      .finally(() => loading.delete(status));
    loading.set(status, next);
  }
  return next;
}
async function soccer(status: Status): Promise<WorldEvent[]> {
  const k = kept.get(status);
  if (!k) return refresh(status).catch(() => []);
  if (Date.now() - k.at > 60_000) refresh(status).catch(() => {});
  return k.list;
}
const matches = () => soccer("active");

/** World's live view of one team's market: its price, both teams with their images and prices, traders, and the result once posted. */
export type Live = {
  /** World's asking price for one YES token, in dollars (it pays $1 if the team wins), or null with no offer. */
  price: number | null;
  teams: { team: string; crest: string | null; color: string | null; price: number | null; mine: boolean }[];
  traders: number;
  /** "yes" if the team won, "no" if not, once World has posted the result; null before. */
  result: "yes" | "no" | null;
  /** When the market resolves, from World's own record of it (see `Timing`). */
  timing: Timing;
  /** World's price for the draw, and whether this giveaway's token is the draw's. */
  draw: number | null;
  mineDraw: boolean;
};
/**
 * The market's clock, as World keeps it: kickoff; World's state ("active" while the match is unsettled, "determined"
 * once the result is posted, "finalized" once it can no longer be disputed); when World closed it; how long a posted
 * result can be disputed; and the latest World will close it. All in Unix seconds.
 */
export type Timing = {
  kickoff: number;
  status: "active" | "determined" | "finalized";
  closedAt: number | null;
  dispute: number;
  latest: number | null;
  /** How the match ended, once World says: "draw", or the winning team's name. */
  final: string | null;
};
export async function worldLive(yesMint: string): Promise<Live | null> {
  for (const status of ["active", "determined", "finalized"] as const) {
    for (const e of await soccer(status)) {
      const m = e.markets?.find((x) => x.accounts?.[CASH]?.yesMint === yesMint);
      if (!m) continue;
      const teams = (e.markets ?? [])
        .filter((x) => !x.ticker.endsWith("-DRAW"))
        .map((x) => ({ team: x.title, crest: x.imageUrl ?? null, color: x.metadata?.team_color ?? null, price: Number(x.yesAsk) || null, mine: x === m }))
        // In the order the title names them: home team first.
        .sort((a, b) => e.title.indexOf(a.team) - e.title.indexOf(b.team));
      // The match's result: the market World settled "yes"; with both teams settled "no", it was a draw.
      const markets = e.markets ?? [];
      const yes = markets.find((x) => x.result === "yes");
      const sides = markets.filter((x) => !x.ticker.endsWith("-DRAW"));
      const final = yes ? (yes.ticker.endsWith("-DRAW") ? "draw" : yes.title) : sides.length === 2 && sides.every((x) => x.result === "no") ? "draw" : null;
      const drawMarket = markets.find((x) => x.ticker.endsWith("-DRAW"));
      const timing: Timing = {
        kickoff: Number(e.strikeDate),
        status: m.status === "finalized" || m.status === "determined" ? m.status : "active",
        closedAt: Number(m.closedAt) || null,
        dispute: Number(m.disputeWindowSeconds) || 300,
        latest: Number(m.closeTime) || null,
        final,
      };
      return {
        price: Number(m.yesAsk) || null,
        teams,
        traders: e.uniqueTraders ?? 0,
        result: m.result === "yes" || m.result === "no" ? m.result : null,
        timing,
        draw: Number(drawMarket?.yesAsk) || null,
        mineDraw: m === drawMarket,
      };
    }
  }
  return null;
}

/** World's crest, colour and match for the team whose YES token is `yesMint`, or null once World no longer lists it. */
export async function worldArt(yesMint: string): Promise<Art | null> {
  for (const e of await matches()) {
    const m = e.markets?.find((m) => m.accounts?.[CASH]?.yesMint === yesMint);
    if (m) return { team: m.title, crest: m.imageUrl ?? null, color: m.metadata?.team_color ?? null, match: e.title, kickoff: e.strikeDate, league: league(e.tags) };
  }
  return null;
}

const names = new Map<string, string>();

/** The soonest World match this week, its home team and World's price for that team: the cost example on the home page. */
export async function soonPrice(): Promise<{ team: string; match: string; price: number } | null> {
  const now = Date.now() / 1000;
  for (const e of (await matches()).filter((e) => e.strikeDate > now + 600 && e.strikeDate < now + 7 * 86400).sort((a, b) => a.strikeDate - b.strikeDate)) {
    const home = (e.markets ?? []).filter((m) => !m.ticker.endsWith("-DRAW") && Number(m.yesAsk) > 0).sort((a, b) => e.title.indexOf(a.title) - e.title.indexOf(b.title))[0];
    if (home) return { team: home.title, match: e.title, price: Number(home.yesAsk) };
  }
  return null;
}

/** Football games on World that kick off in the next week, with the token that pays if each team wins and, when World lists one, if it is a draw. */
export async function upcomingGames(connection: Connection): Promise<Game[]> {
  const now = Date.now() / 1000;
  const events = (await matches()).filter((e) => e.strikeDate > now + 600 && e.strikeDate < now + 7 * 86400).sort((a, b) => a.strikeDate - b.strikeDate);
  const wins = events.map((e) =>
    (e.markets ?? [])
      .filter((m) => m.status === "active" && !m.ticker.endsWith("-DRAW"))
      .flatMap((m) =>
        m.accounts?.[CASH]?.yesMint ? [{ mint: m.accounts[CASH].yesMint, price: Number(m.yesAsk) || 0, crest: m.imageUrl ?? null, color: m.metadata?.team_color ?? null }] : [],
      ),
  );

  // Team names come from the tokens' own on-chain names, as on the giveaway page. A token's name never changes, so
  // each is read once; later visits read only tokens World has added since.
  const mints = wins.flat().filter((w) => !names.has(w.mint)).map((w) => new PublicKey(w.mint));
  for (let i = 0; i < mints.length; i += 100) {
    const batch = mints.slice(i, i + 100);
    (await connection.getMultipleAccountsInfo(batch)).forEach((info, j) => {
      const team = info && tokenName(info.data)?.match(/^(.*) \(Yes\)$/)?.[1];
      if (team) names.set(batch[j].toBase58(), team);
    });
  }
  return events
    .map((e, i) => {
      const teams = wins[i].flatMap((w) => (names.has(w.mint) ? [{ ...w, team: names.get(w.mint)! }] : []));
      const d = (e.markets ?? []).find((m) => m.status === "active" && m.ticker.endsWith("-DRAW") && m.accounts?.[CASH]?.yesMint);
      const draw = d ? { mint: d.accounts![CASH].yesMint!, price: Number(d.yesAsk) || 0 } : null;
      // In the order the title names them: home team first.
      return { title: e.title, kickoff: e.strikeDate, league: league(e.tags), teams: teams.sort((a, b) => e.title.indexOf(a.team) - e.title.indexOf(b.team)), draw };
    })
    .filter((g) => g.teams.length > 0)
    // League by league in the order above (kickoff order within each), so the page can show one league at a time.
    .sort((a, b) => rank(a.league) - rank(b.league) || a.kickoff - b.kickoff);
}
const rank = (name: string) => {
  const i = Object.values(LEAGUES).indexOf(name);
  return i < 0 ? 99 : i;
};

/** World's order for `lamports` of SOL into `mint`. With `wallet`, it carries the transaction for that wallet to sign. */
export function order(mint: string, lamports: bigint, wallet?: string) {
  const params = new URLSearchParams({ inputMint: SOL, outputMint: mint, amount: String(lamports) });
  if (wallet) {
    params.set("userPublicKey", wallet);
    params.set("dynamicComputeUnitLimit", "true");
  }
  return world(`${ORDER}?${params}`);
}

/** Sends a signed order through Lander, which adds World's signature. Returns the signature, or Lander's error. */
export async function land(transaction: string): Promise<{ signature?: string; error?: string }> {
  const { data } = await world(LANDER, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [transaction, { encoding: "base64", skipPreflight: true }] }),
  });
  return typeof data?.result === "string" ? { signature: data.result } : { error: data?.error?.message ?? "Lander did not answer." };
}
