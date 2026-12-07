import { Busy, Skel } from "@/components/skeleton";
import "./start.css";

export default function Loading() {
  return (
    <main className="page" aria-busy="true">
      <Busy what="World's games" />
      <div className="start">
        <section className="start-main skel-stack">
          <h1>Pick the prize.</h1>
          <Skel h={44} r={12} />
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="skel-row">
              <Skel w={64} h={14} />
              <Skel w="40%" h={18} />
              <Skel w={40} h={14} />
            </span>
          ))}
        </section>
      </div>
    </main>
  );
}
