import { Busy, Skel } from "@/components/skeleton";

export default function Loading() {
  return (
    <main className="page" aria-busy="true">
      <Busy what="the giveaway" />
      <div className="skel-row">
        <Skel w={220} h={16} />
      </div>
      <div className="campaign">
        <div className="campaign-main skel-stack">
          <Skel h={260} r={20} />
          <Skel w={120} h={22} />
          <Skel h={72} r={16} />
        </div>
        <div className="pledge skel-stack">
          <Skel w={56} h={56} r={12} />
          <Skel w="80%" h={28} />
          <Skel h={56} r={12} />
          <Skel h={48} r={999} />
        </div>
      </div>
    </main>
  );
}
