import { Busy, Skel } from "@/components/skeleton";

export default function Loading() {
  return (
    <main className="page" aria-busy="true">
      <Busy what="giveaways" />
      <div className="skel-row">
        {[40, 120, 64, 140].map((w) => (
          <Skel key={w} w={w} h={32} r={10} />
        ))}
      </div>
      <Skel h={240} r={20} />
      <ul className="grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i}>
            <div className="mcard">
              <span className="skel-row">
                <Skel w={40} h={40} r={10} />
                <Skel w="60%" h={18} />
              </span>
              <Skel h={14} />
              <Skel h={14} />
              <Skel w="70%" h={14} />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
