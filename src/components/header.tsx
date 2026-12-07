"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { PoweredBy } from "@/components/brands";
import { WalletButton } from "@/components/wallet";

// The app shell, laid out as Jupiter's: a sidebar of places on a wide screen, a bar along the top with search and the
// wallet, and a tab bar along the bottom on a phone.

const icon = {
  browse: "M4 19V9m6 10V5m6 14v-7m4 7H2",
  start: "M12 5v14M5 12h14",
};
function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
/** Search by team. It keeps what was searched and the league being looked at, as the address says. */
function SearchField({ className = "" }: { className?: string }) {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const league = params.get("league");
  return (
    <form action="/giveaways" role="search" className={`search ${className}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="m20 20-4-4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <input key={q} name="q" type="search" defaultValue={q} placeholder="Search teams" aria-label="Search giveaways by team" />
      {league && <input type="hidden" name="league" value={league} />}
    </form>
  );
}
export function SearchBox({ className }: { className?: string }) {
  return (
    <Suspense fallback={<div className={`search ${className ?? ""}`} />}>
      <SearchField className={className} />
    </Suspense>
  );
}

function Mark() {
  return (
    <svg viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#fff" />
      <path d="M12 44 26 24l9 12 6-8 11 16" fill="none" stroke="#000" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type HistoryNav = { canGoBack: boolean; canGoForward: boolean; addEventListener(type: string, listener: () => void): void; removeEventListener(type: string, listener: () => void): void };

/**
 * Back and forward, as a browser's: a wallet's in-app browser often hides its own. Back with nothing behind (a link
 * opened from a post) goes to the giveaways, or from there to the home page. The steps of /start are history entries
 * too, so these move between them. Where the browser cannot say whether there is anything ahead, forward stays on.
 */
function NavArrows() {
  const router = useRouter();
  const path = usePathname();
  const [can, setCan] = useState({ back: true, forward: false });
  useEffect(() => {
    const nav = (window as unknown as { navigation?: HistoryNav }).navigation;
    // Read a tick later: the Navigation API fires while Next is still writing history inside React's insertion phase,
    // where a state update is not allowed.
    const read = () => setTimeout(() => setCan(nav ? { back: nav.canGoBack, forward: nav.canGoForward } : { back: history.length > 1, forward: true }));
    read();
    nav?.addEventListener("currententrychange", read);
    addEventListener("popstate", read);
    return () => {
      nav?.removeEventListener("currententrychange", read);
      removeEventListener("popstate", read);
    };
  }, [path]);
  return (
    <span className="nav-arrows">
      <button type="button" className="icon-button" aria-label="Back" onClick={() => (can.back ? history.back() : router.push(path === "/giveaways" ? "/" : "/giveaways"))}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className="icon-button" aria-label="Forward" disabled={!can.forward} onClick={() => history.forward()}>
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </span>
  );
}

export function Shell({ children, network, starting }: { children: React.ReactNode; network: string | null; starting: boolean }) {
  const path = usePathname();
  const places = [
    { href: "/giveaways", label: "Browse", d: icon.browse, on: path === "/giveaways" || path.startsWith("/g/") },
    ...(starting ? [{ href: "/start", label: "Start a giveaway", d: icon.start, on: path === "/start" }] : []),
  ];
  // The landing page has its own header: the name, a few links and Open app, no sidebar.
  if (path === "/")
    return (
      <div className="landing">
        <header className="land-nav">
          <Link href="/" className="brand">
            <Mark />
            Ridge
          </Link>
          <nav aria-label="Ridge">
            <Link href="/giveaways">Giveaways</Link>
            {starting && <Link href="/start">Start a giveaway</Link>}
            <Link href="#how">How it works</Link>
          </nav>
          <Link href="/giveaways" className="go small">
            Open app
          </Link>
        </header>
        {children}
        <div className="land">
          <PoweredBy devnet={network === "Devnet"} />
        </div>
      </div>
    );
  return (
    <div className="shell">
      <div className="main">
        {/* One bar across the top: the name, the app's two places, search and the wallet. On a phone the places move to
            the tab bar at the bottom. How it works lives on the landing page. */}
        <header className="topbar">
          <NavArrows />
          <Link href="/" className="brand top-brand">
            <Mark />
            Ridge
          </Link>
          <nav className="top-nav" aria-label="Ridge">
            {places.map((p) => (
              <Link key={p.href} href={p.href} aria-current={p.on ? "page" : undefined}>
                {p.label}
              </Link>
            ))}
          </nav>
          <SearchBox />
          <div className="topbar-end">
            {network && <span className="network">{network}</span>}
            <WalletButton />
          </div>
        </header>
        {children}
        <div className="page">
          <PoweredBy devnet={network === "Devnet"} />
        </div>
      </div>
      <nav className="tabbar" aria-label="Ridge">
        {places.map((p) => (
          <Link key={p.href} href={p.href} aria-current={p.on ? "page" : undefined}>
            <Icon d={p.d} />
            {p.label === "Start a giveaway" ? "Start" : p.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
