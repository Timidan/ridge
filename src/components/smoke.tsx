// White smoke on black, the owner's pick from the "black smoke" sample (5 Dec 2026). It is a still SVG filter: it
// never animates, so it reads the same under reduced motion. Each box darkens it in CSS where its words sit.
export function Smoke() {
  return (
    <svg className="smoke" aria-hidden="true" viewBox="0 0 1440 760" preserveAspectRatio="xMidYMid slice">
      <filter id="smoke" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.0028 0.0085" numOctaves={2} seed={4} result="warp" />
        <feTurbulence type="turbulence" baseFrequency="0.0016 0.0065" numOctaves={4} seed={11} result="t" />
        <feDisplacementMap in="t" in2="warp" scale={420} xChannelSelector="R" yChannelSelector="G" result="d" />
        <feColorMatrix in="d" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0" result="s0" />
        {/* Only a narrow band of noise values shows, so the smoke is thin filaments, then a soft glow under them. */}
        <feComponentTransfer in="s0" result="s">
          <feFuncA type="table" tableValues="0 0 0 0 0 .15 .7 1 .7 .15 0 0 0 0 0 0 0 0 0 0" />
        </feComponentTransfer>
        <feGaussianBlur in="s" stdDeviation={3} result="a" />
        <feGaussianBlur in="s" stdDeviation={18} result="b" />
        <feComponentTransfer in="b" result="b2">
          <feFuncA type="linear" slope={0.6} />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode in="b2" />
          <feMergeNode in="a" />
        </feMerge>
      </filter>
      <rect width="1440" height="760" fill="#fff" filter="url(#smoke)" opacity={0.85} />
    </svg>
  );
}
