import Image from "next/image";
import Link from "next/link";
import { useId } from "react";

// Who Ridge runs on, as logos rather than sentences: World's markets and Solana. On devnet, one short note.

/** Solana's mark alone, for SOL amounts. */
export function SolanaMark() {
  // Its own gradient per mark: a shared id would point at whichever mark comes first in the page, and one inside a
  // closed menu draws nothing, which blanks every other mark.
  const id = useId();
  return (
    <svg viewBox="0 0 398 312" width="20" height="16" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="360" y1="-37" x2="141" y2="383" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00FFA3" />
          <stop offset="1" stopColor="#DC1FFF" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M64.6 237.9a14.5 14.5 0 0 1 10.3-4.3h317.4c6.5 0 9.7 7.8 5.1 12.4l-62.7 62.7a14.5 14.5 0 0 1-10.3 4.3H7.1c-6.5 0-9.7-7.8-5.1-12.4l62.6-62.7z" />
      <path fill={`url(#${id})`} d="M64.6 3.8A14.9 14.9 0 0 1 74.9-.5h317.4c6.5 0 9.7 7.8 5.1 12.4l-62.7 62.7a14.5 14.5 0 0 1-10.3 4.3H7.1C.6 78.9-2.6 71.1 2 66.5L64.6 3.8z" />
      <path fill={`url(#${id})`} d="M333.1 120.1a14.5 14.5 0 0 0-10.3-4.3H5.4c-6.5 0-9.7 7.8-5.1 12.4l62.7 62.7a14.5 14.5 0 0 0 10.3 4.3h317.4c6.5 0 9.7-7.8 5.1-12.4l-62.7-62.7z" />
    </svg>
  );
}

export function PoweredBy({ devnet }: { devnet: boolean }) {
  return (
    <footer className="foot powered">
      <span>Powered by</span>
      <a href="https://world.xyz" rel="noopener" className="brand-logo">
        {/* World’s logo file is 1613 by 861; it is resized to the 44px it is shown at. */}
        <Image src="https://world.xyz/assets/world-nav-logo-white.png" alt="World" width={82} height={44} sizes="82px" />
      </a>
      <a href="https://solana.com" rel="noopener" className="brand-logo">
        <SolanaMark />
        Solana
      </a>
      {devnet && <span className="devnote">Devnet · test tokens, nothing is paid out</span>}
      <Link className="terms-link" href="/terms">
        Terms and privacy
      </Link>
    </footer>
  );
}

const WORLD_ORB = "https://world.xyz/assets/favicon.png";
const CASH_LOGO = "https://token-metadata.bridge.xyz/images/cash.png";

/** World's orb and name, as Solana's: the wordmark file is too small to read at text height. */
export function World() {
  return (
    <span className="inline-brand">
      <Image className="inline-logo world-orb" src={WORLD_ORB} alt="" width={18} height={18} sizes="18px" />
      World
    </span>
  );
}

/** Solana's mark and name. */
export function Solana() {
  return (
    <span className="inline-brand">
      <SolanaMark />
      Solana
    </span>
  );
}

/** CASH, World's dollar stablecoin that pays winning shares: its logo (from its on-chain metadata) and name. */
export function Cash() {
  return (
    <span className="inline-brand">
      <Image className="inline-logo cash-logo" src={CASH_LOGO} alt="" width={18} height={18} sizes="18px" />
      CASH
    </span>
  );
}
