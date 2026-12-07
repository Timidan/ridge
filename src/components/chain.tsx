"use client";

import { useState } from "react";

// The small pieces every on-chain thing on the site is shown with: a short address that copies in full when pressed,
// an arrow out to the explorer with a tooltip saying where it goes, and a copy-link button.

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function useCopied() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1400);
      },
      () => {},
    );
  return [copied, copy] as const;
}

/** A short address; pressing it copies the whole one. */
export function Address({ value, what = "address" }: { value: string; what?: string }) {
  const [copied, copy] = useCopied();
  return (
    <button type="button" className="addr" data-tip={copied ? "Copied" : `Copy ${what}`} aria-label={`Copy ${what} ${value}`} onClick={() => void copy(value)}>
      <code>{short(value)}</code>
    </button>
  );
}

/** An arrow out to the explorer. `tip` says what it opens, as its tooltip and its name. */
export function Out({ href, tip }: { href: string; tip: string }) {
  return (
    <a className="out" href={href} target="_blank" rel="noopener" aria-label={tip} data-tip={tip}>
      <svg viewBox="0 0 256 256" width="14" height="14" aria-hidden="true">
        <path fill="currentColor" d="M200 64v104a8 8 0 0 1-16 0V83.31L69.66 197.66a8 8 0 0 1-11.32-11.32L172.69 72H88a8 8 0 0 1 0-16h104a8 8 0 0 1 8 8Z" />
      </svg>
    </a>
  );
}

/** Copies the page's link; the button says so for a moment. */
export function CopyLink({ url }: { url: string }) {
  const [copied, copy] = useCopied();
  return (
    <button type="button" className="quiet" onClick={() => void copy(url)}>
      {copied ? "Link copied" : "Copy link"}
    </button>
  );
}
