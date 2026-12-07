// How much of a giveaway has been claimed, as a mint page shows it: one cell per share while they fit, a plain bar
// past that, and the count beside it.

export function MintBar({ claimed, max }: { claimed: number; max: number }) {
  const cells = max <= 24;
  return (
    <div className="mint">
      <span className="mint-bar" data-cells={cells || undefined} role="img" aria-label={`${claimed} of ${max} claimed`}>
        {cells ? Array.from({ length: max }, (_, i) => <span key={i} data-on={i < claimed || undefined} />) : <span className="mint-fill" style={{ width: `${(claimed / max) * 100}%` }} />}
      </span>
      <span className="mint-count num">
        {claimed}/{max} claimed
      </span>
    </div>
  );
}

/** A wallet's face: a five-by-five mirrored pattern and a tint, both worked out from its address, so the same wallet
    always looks the same. */
export function Identicon({ address, size = 28 }: { address: string; size?: number }) {
  let h = 0;
  for (const c of address) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const cells = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if ((h >> (y * 3 + x)) & 1) cells.push(...(x === 2 ? [[x, y]] : [[x, y], [4 - x, y]]));
  return (
    <svg className="identicon" viewBox="0 0 5 5" width={size} height={size} aria-hidden="true" style={{ color: `hsl(${h % 360} 55% 68%)` }}>
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="currentColor" />
      ))}
    </svg>
  );
}
