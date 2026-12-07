import { restricted } from "@/lib/gate";
import { UserError, body, clientOf, limit, route } from "@/lib/http";
import { canBuy, land } from "@/lib/world-api";

// POST { transaction } -> { signature }. A World order the creator's wallet signed, sent through Lander, which adds
// World's signature. Lander only sends; the page confirms on its own RPC.

export const POST = route(async (request) => {
  if (!process.env.ALLOW_ANY_COUNTRY && restricted(request.headers.get("cf-ipcountry"))) {
    throw new UserError("World is not available in your country.", 451);
  }
  if (!canBuy()) throw new UserError("Buying on World is not set up on this site.", 404);
  limit(`send:${clientOf(request)}`, 10, 60);
  const { transaction } = await body(request);
  if (typeof transaction !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(transaction)) throw new UserError("Send the signed transaction.");
  const { signature, error } = await land(transaction);
  if (!signature) {
    console.error("Lander refused the order:", error);
    throw new UserError("World didn’t take the order. Nothing was bought. Try again.", 502);
  }
  return Response.json({ signature });
});
