import type { Metadata, Viewport } from "next";
import { DM_Mono, Instrument_Sans } from "next/font/google";
import { headers } from "next/headers";
import { Shell } from "@/components/header";
import { Toasts } from "@/components/toast";
import { WalletProvider } from "@/components/wallet";
import { isLocal, isPractice, testCreator, testWallet } from "@/lib/config";
import "./globals.css";

// The owner's pick from the "black smoke" sample (5 Dec): Instrument Sans for words, DM Mono for small figures.
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono", display: "swap" });

// Every page reads the network from the server's settings when it is asked for, not when the site is built.
export const dynamic = "force-dynamic";
// Link cards point at whichever site served the page (mainnet or the devnet practice), and show large on X.
export async function generateMetadata(): Promise<Metadata> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "ridge.timidan.xyz";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return {
    metadataBase: new URL(`${proto}://${host}`),
    title: "Ridge · Call the match. Share the win.",
    description: "Call the match. Share the win. Back your team with a free giveaway; if they win, World pays every fan who claimed.",
    openGraph: { siteName: "Ridge", type: "website" },
    twitter: { card: "summary_large_image" },
  };
}
export const viewport: Viewport = { themeColor: "#000000", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const practice = isPractice();
  const local = isLocal();
  const keys = [
    ...(testWallet() ? [{ name: "Test wallet", secret: testWallet()! }] : []),
    ...(testCreator() ? [{ name: "Test creator", secret: testCreator()! }] : []),
  ];
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <WalletProvider chain={practice ? "solana:devnet" : "solana:mainnet"} browser={practice} keys={keys}>
          <Shell network={practice ? "Devnet" : local ? "Local chain" : null} starting={!practice || !!process.env.PRACTICE_SECRET}>
            {children}
          </Shell>
          <Toasts />
        </WalletProvider>
      </body>
    </html>
  );
}
