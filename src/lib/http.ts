/** An error whose message is safe to show the person who made the request. */
export class UserError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// Shared plumbing for the JSON routes: one error shape, a same-origin check, a body parser and a rate limit.

type Handler<C> = (request: Request, context: C) => Promise<Response> | Response;

/** Wrap a route so a UserError becomes its message and status, and anything else becomes a plain 500 with the detail logged. */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") sameOrigin(request);
      return await handler(request, context);
    } catch (e) {
      if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
      console.error(`[api] ${request.method} ${new URL(request.url).pathname}`, e);
      return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500 });
    }
  };
}

/**
 * Refuse a state-changing request that a page on another site sent from the visitor's browser.
 * Browsers always send Origin on a cross-site POST; a request with no Origin is a script, which the rate limit covers.
 */
function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let from: string | null = null;
  try {
    from = new URL(origin).host;
  } catch {}
  if (!from || from !== host) throw new UserError("This request came from another site.", 403);
}

const MAX_BODY = 4096;

/** Read a small JSON object from the request, or fail with a message the client can show. Stops reading past the cap. */
export async function body(request: Request): Promise<Record<string, unknown>> {
  const tooLarge = () => new UserError("That request is too large.", 413);
  if (Number(request.headers.get("content-length")) > MAX_BODY) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let r = await reader?.read(); r && !r.done; r = await reader!.read()) {
    size += r.value.byteLength;
    if (size > MAX_BODY) {
      await reader!.cancel();
      throw tooLarge();
    }
    chunks.push(r.value);
  }
  const text = new TextDecoder().decode(Buffer.concat(chunks));
  try {
    const data = text ? JSON.parse(text) : {};
    if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {}
  throw new UserError("Send a JSON object.");
}

// ponytail: counters live in this process. One server is the plan; move them to the database if there are ever two.
const hits = new Map<string, { count: number; reset: number }>();

/** Allow `max` calls per `seconds` for one key (an address). Throws 429 when the allowance is spent. */
export function limit(key: string, max: number, seconds: number) {
  const t = Date.now();
  if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset < t) hits.delete(k);
  const hit = hits.get(key);
  if (!hit || hit.reset < t) return void hits.set(key, { count: 1, reset: t + seconds * 1000 });
  if (++hit.count > max) throw new UserError("Too many requests. Wait a moment and try again.", 429);
}

/**
 * The caller's address as our proxy reports it. Only good enough for rate limiting.
 * The right-most entry is the one our own proxy added; anything to its left was sent by the client and can be made up.
 */
export const clientOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
