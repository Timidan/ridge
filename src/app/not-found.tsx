import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Giveaway not found · Ridge" };

export default function NotFound() {
  return (
    <main className="page">
      <div className="solo">
        <h1>That giveaway isn&rsquo;t here.</h1>
        <p className="lede">Check the link in the creator&rsquo;s post.</p>
        <div className="choices">
          <Link href="/giveaways" className="go">
            See open giveaways
          </Link>
        </div>
      </div>
    </main>
  );
}
