"use client";
import Image from "next/image";
import { useState } from "react";
import { ShortTime } from "@/components/time";
import type { Art } from "@/lib/world-api";

// A team as World shows it: its image on its colour, or its initials on its colour when World no longer lists the
// match or the image fails to load. The colour shows behind the image while it loads.

export function Crest({ team, art, size = 40 }: { team: string | null; art: Art | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, "--team": art?.color ?? "#262626" } as React.CSSProperties;
  // World's images are resized by the site's image route; anything from another host falls back to the initials.
  if (art?.crest?.startsWith("https://m.world.xyz/") && !failed)
    return <Image className="crest" src={art.crest} alt="" width={size} height={size} sizes={`${size}px`} style={style} onError={() => setFailed(true)} />;
  // World has no image for its draw market: an equals sign, a level score, in its place.
  if (team === "Draw")
    return (
      <span className="crest blank crest-draw" style={{ ...style, fontSize: size * 0.5 }} aria-hidden="true">
        =
      </span>
    );
  const initials = (team ?? "?")
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  return (
    <span className="crest blank" style={{ ...style, fontSize: size * 0.38 }} aria-hidden="true">
      {initials}
    </span>
  );
}

/** "Chelsea vs Liverpool · Sat 5 Dec, 12:30 · Premier League", the kickoff in the visitor's own zone. */
export function Match({ art }: { art: Art | null }) {
  if (!art) return null;
  return (
    <>
      {art.match} · <ShortTime at={art.kickoff} /> · {art.league}
    </>
  );
}
