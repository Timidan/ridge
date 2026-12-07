import { UserError, body, clientOf, limit, route } from "@/lib/http";

// POST <one JSON-RPC call> -> the RPC's answer. The public mainnet RPC refuses any request a browser page sends
// (403 when an Origin header is present), so the pages' own reads and sends come here and go on from the server.
// Only the five calls the pages make pass, from this site's pages (route() checks the origin), at a capped rate.

const ALLOWED = new Set(["getLatestBlockhash", "sendTransaction", "getBalance", "getMinimumBalanceForRentExemption", "getSignatureStatuses"]);

export const POST = route(async (request) => {
  const call = await body(request);
  if (typeof call.method !== "string" || !ALLOWED.has(call.method)) throw new UserError("That call is not available here.", 403);
  // A confirmation polls every 1.5 s for up to 90 s; sends are rarer.
  limit(`rpc:${clientOf(request)}`, 240, 60);
  if (call.method === "sendTransaction") limit(`rpc-send:${clientOf(request)}`, 20, 60);
  const upstream = await fetch(process.env.RPC_URL!, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: call.id ?? 1, method: call.method, params: call.params ?? [] }),
    signal: AbortSignal.timeout(20_000),
  });
  return new Response(await upstream.text(), { status: upstream.status, headers: { "content-type": "application/json" } });
});
