// Placeholders in a page's own shape, shown the moment a link is tapped while the server reads the chain.
// One shimmering block; it holds still under reduced motion. Screen readers hear one "Loading" line instead.

export function Skel({ w = "100%", h = 16, r }: { w?: number | string; h?: number; r?: number }) {
  return <span className="skel" style={{ width: w, height: h, borderRadius: r }} />;
}

export function Busy({ what }: { what: string }) {
  return (
    <p className="sr-only" role="status">
      Loading {what}
    </p>
  );
}
