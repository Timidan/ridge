"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Cash, Solana, World } from "@/components/brands";
import "./explainer.css";

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg className="xp-drawing" viewBox="0 0 360 216" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

function ink(d: string, i: number, weight?: number | "swipe", stroke?: string) {
  return <path d={d} pathLength="1" data-draw="" style={{ "--i": i } as CSSProperties}
    strokeWidth={weight === "swipe" ? 8 : weight} stroke={stroke ?? (weight === "swipe" ? "var(--xp-highlighter)" : undefined)} />;
}

type CrestProps = { transform: string; i: number };

function ChelseaCrest({ transform, i }: CrestProps) {
  return (
    <g transform={transform} stroke="var(--xp-chelsea)">
      {ink("M13 1 Q24 0 25 12 Q26 24 14 25 Q2 26 1 14 Q0 3 13 1 Z", i)}
      {ink("M7 7 L7 21 M6 6 L8 5", i + 1)}
      {ink("M10 11 L9 9 L12 8 L12 6 L15 7 L17 6 L16 10 Q14 12 16 15 L18 19 L20 20 M16 15 L13 17 L12 21 L9 21 M14 12 L11 14 L7 12 M16 15 Q22 15 21 11 Q19 8 21 7", i + 2)}
    </g>
  );
}

function LiverpoolCrest({ transform, i }: CrestProps) {
  return (
    <g transform={transform} stroke="var(--xp-liverpool)">
      {ink("M2 4 Q8 5 13 1 Q18 5 24 4 L23 14 Q22 21 13 25 Q4 21 3 15 Z", i)}
      {ink("M5 10 L9 7 Q12 6 12 10 L11 14 Q15 13 20 8 Q19 14 15 16 L20 18 Q14 19 10 17 Q8 15 9 11 Z", i + 1)}
      {ink("M11 17 L10 20 L8 20 M14 18 L14 21 L12 21", i + 2)}
    </g>
  );
}

function Market() {
  return (
    <Drawing>
      {ink("M52 24 Q142 20 249 24 L251 82 M251 91 L253 182 L243 178 L233 185 L223 180 L213 186 L201 181 L191 187 L180 182 L169 187 L158 182 L147 186 L137 182 L126 187 L115 182 L104 186 L94 181 L83 185 L73 181 L61 185 L53 182 Q54 99 51 26", 0, undefined, "var(--xp-world)")}
      {ink("M66 86 Q106 84 146 86 T211 85 M66 143 Q111 141 153 143 T238 142", 1)}
      {/* Chelsea, lettered on the slip. */}
      <ChelseaCrest transform="translate(57 43)" i={1} />
      {ink("M104 48 Q93 39 89 56 Q86 71 100 65 M106 66 L108 44 M107 61 Q116 47 116 57 L115 66 M121 61 Q133 59 129 54 Q124 50 121 59 Q118 70 131 64 M136 65 Q136 56 139 45 M150 54 Q141 50 141 57 Q142 59 148 60 Q153 65 140 66 M155 61 Q166 59 163 54 Q157 50 155 58 Q151 69 165 64 M179 55 Q170 51 168 60 Q166 70 174 64 L179 55 L177 65", 2, undefined, "var(--xp-chelsea)")}
      {/* Liverpool, in the same hand. */}
      <LiverpoolCrest transform="translate(57 94)" i={2} />
      {ink("M88 95 L86 117 Q92 116 97 117 M102 104 L100 117 M103 99 L104 97 M107 104 L110 116 L118 103 M121 111 Q132 109 129 104 Q124 101 121 108 Q117 121 131 115 M135 116 L137 103 L136 109 Q140 101 145 103 M147 126 L150 104 M149 108 Q159 97 159 107 Q159 116 148 117 M165 104 Q158 116 165 117 Q172 117 173 107 Q174 101 165 104 M179 105 Q173 117 179 117 Q187 118 188 108 Q189 102 179 105 M193 116 Q194 104 197 94", 3, undefined, "var(--xp-liverpool)")}
      <text className="num" x="237" y="67" textAnchor="end" fontSize="22">28¢</text>
      <text className="num" x="237" y="118" textAnchor="end" fontSize="19">48¢</text>
      <text className="num" x="70" y="170" fontSize="17">30</text>
      {ink("M109 158 Q100 155 101 161 Q102 164 107 163 Q113 169 99 170 M114 169 L117 150 M115 164 Q125 150 123 163 L122 169 M138 158 Q130 154 127 164 Q125 174 133 168 L138 158 L136 169 M142 169 L145 157 L144 163 Q149 155 153 157 M156 164 Q167 163 163 157 Q157 155 155 163 Q152 174 165 168 M178 158 Q169 155 169 161 Q169 164 175 164 Q181 169 168 170", 4)}
      <text className="num" x="182" y="170" fontSize="15">· $8.40</text>
      {/* The pencil point meets the end of the selection stroke. */}
      {ink("M181 74 L197 73 L303 91 Q308 92 305 99 L196 81 Z M197 73 L196 81 M295 90 L294 97", 5)}
      <g className="xp-selection">
        {ink("M86 74 Q129 72 180 74", 6, "swipe")}
        {ink("M87 74 Q111 72 134 74 T179 73", 7, 2.2)}
      </g>
    </Drawing>
  );
}

function Vault() {
  return (
    <Drawing>
      {ink("M92 76 Q92 71 100 71 Q178 69 258 72 Q267 72 267 81 L266 184 Q266 191 259 191 Q181 194 98 191 Q92 191 93 185 Z", 0)}
      {ink("M106 96 Q173 94 251 96 L252 177 Q185 180 106 177 Q108 140 106 97", 1)}
      {ink("M101 114 L112 114 L112 126 L101 126 Z M101 152 L112 151 L112 163 L101 164 Z", 2)}
      {/* A pair of notched share tickets, the lower one already in the slot. */}
      {ink("M144 39 L140 30 Q145 27 142 22 L189 12 L192 21 Q186 24 192 28 L193 33", 3)}
      {ink("M156 82 L151 57 Q159 53 150 49 L148 41 L201 30 L203 38 Q196 44 206 47 L211 82 M160 49 Q178 45 191 43 M162 55 L180 51", 4)}
      {ink("M139 83 Q174 81 220 83 M224 44 Q231 57 226 70 M222 64 L226 71 L231 65", 5)}
      {ink("M165 137 L165 125 Q165 108 179 108 Q194 107 195 124 L195 136 M172 135 L172 125 Q172 115 180 115 Q188 114 188 125 L188 135", 6, undefined, "var(--xp-solana-purple)")}
      {ink("M157 139 Q157 136 162 136 L200 135 Q204 135 204 140 L203 166 Q204 170 199 170 L161 171 Q156 170 157 165 Z", 7, undefined, "var(--xp-solana-green)")}
      {ink("M180 146 Q178 151 180 161", 8, "swipe")}
      {ink("M178 152 Q172 148 177 144 Q183 140 186 146 Q188 150 182 153 L183 161 L177 161 Z", 9, 2.2)}
    </Drawing>
  );
}

function Wallets() {
  return (
    <Drawing>
      <svg x="151" y="9" width="58" height="37" viewBox="0 0 58 37" overflow="hidden">
        <g className="xp-reel num" fontSize="32" textAnchor="middle">
          <text x="29" y="-81">30</text>
          <text x="29" y="-44">29</text>
          <text x="29" y="-7">28</text>
          <text x="29" y="30">27</text>
        </g>
      </svg>
      {/* Three faces above their phones. Leave gaps where fingers cover the cases. */}
      {ink("M46 90 Q42 69 56 64 Q76 55 86 73 Q91 85 82 98 Q73 110 60 103 Q50 99 46 89 M46 82 Q54 80 57 70 Q67 79 83 76 M61 88 Q64 91 67 88 M75 86 Q78 88 81 85", 0)}
      {ink("M19 181 Q20 131 40 117 L54 110 Q67 123 80 110 Q92 110 102 124 M33 178 L42 148", 1)}
      {ink("M71 150 L68 122 Q68 117 73 117 L99 114 Q103 114 103 119 L107 159 Q107 164 102 164 L78 167 M74 122 L96 120", 2)}
      {ink("M44 175 Q61 172 69 161 L66 151 Q65 146 70 148 L80 158 Q85 165 76 174 L60 187", 3)}
      {ink("M77 139 L81 143 Q87 136 94 131", 4)}
      {ink("M157 82 Q151 60 168 55 Q186 47 198 63 Q206 77 196 92 Q186 104 169 97 Q161 93 157 81 M156 70 Q171 67 181 57 Q186 67 199 70 M169 80 Q173 83 176 80 M185 79 Q189 82 192 78", 5)}
      {ink("M126 177 Q127 125 153 108 L164 103 Q178 117 193 102 Q215 108 223 134 M143 170 Q145 153 151 142", 6)}
      <ChelseaCrest transform="translate(148 117)" i={6} />
      {ink("M177 147 L176 111 Q176 107 181 107 L209 106 Q213 106 213 111 L214 154 Q214 159 209 159 L184 160 M182 112 L204 111", 7)}
      {ink("M146 180 Q162 170 175 157 L172 146 Q172 141 177 144 L187 155 Q192 162 184 169 L164 187", 8)}
      {ink("M185 132 L191 138 Q199 129 205 123", 9, "swipe")}
      {ink("M185 132 L191 138 Q198 130 205 123", 10, 2.2)}
      {ink("M265 91 Q257 77 264 65 Q271 53 287 58 Q307 62 305 80 Q303 99 286 104 Q272 106 265 91 M261 76 Q269 75 277 66 Q288 75 304 73 M274 85 Q277 88 280 85 M289 84 Q292 87 295 84", 11)}
      {ink("M238 181 Q239 132 260 116 L271 109 Q282 122 297 109 Q322 111 337 144 M254 172 L259 149", 12)}
      {ink("M286 153 L285 122 Q284 117 290 117 L315 118 Q320 118 319 124 L317 163 Q317 167 312 167 L293 166 M291 123 L312 124", 13)}
      {ink("M256 180 Q273 171 283 160 L281 150 Q281 145 286 148 L295 159 Q299 165 292 173 L276 187", 14)}
      {ink("M292 139 L297 144 Q304 137 311 132", 15)}
    </Drawing>
  );
}

function Payout() {
  return (
    <Drawing>
      {ink("M105 23 Q178 21 255 23 L256 74 Q184 76 105 73 Q106 49 105 24 M116 75 L115 87 M245 75 L246 87", 0)}
      <ChelseaCrest transform="translate(114 35)" i={1} />
      <LiverpoolCrest transform="translate(221 35)" i={1} />
      <text className="num" x="180" y="61" textAnchor="middle" fontSize="36">2–1</text>
      {ink("M28 116 Q69 91 121 88 M239 88 Q290 93 332 115 M37 121 Q78 100 115 97 M245 97 Q291 102 323 121", 1)}
      {ink("M54 106 L57 91 M49 89 L68 82 L70 88 L51 95 Z M298 105 L302 91 M293 84 L312 90 L310 96 L291 90 Z", 2)}
      {/* The visible part of each banknote ends at the mouth of its wallet. */}
      {ink("M52 155 L49 124 Q67 122 89 120 L94 154 M56 128 L64 127 M82 126 L86 125", 3)}
      <text className="num" x="72" y="149" textAnchor="middle" fontSize="18">$1</text>
      {ink("M31 154 Q68 156 108 153 L108 187 Q108 193 101 193 L38 194 Q32 194 32 187 Z M108 166 L94 166 Q87 172 94 176 L107 176", 4)}
      {ink("M268 154 L271 119 Q292 121 312 124 L308 156 M276 125 L285 126 M301 128 L307 129", 5)}
      <text className="num" x="290" y="149" textAnchor="middle" fontSize="18">$1</text>
      {ink("M251 153 Q288 154 328 156 L327 188 Q327 194 320 194 L259 192 Q252 193 252 186 Z M326 167 L313 166 Q305 171 312 176 L327 176", 6)}
      {ink("M151 163 L149 107 Q177 104 207 106 L209 163 M155 112 L166 111 M191 111 L201 112", 7)}
      <text className="num" x="179" y="143" textAnchor="middle" fontSize="27">$1</text>
      {ink("M132 162 Q177 165 227 162 L226 196 Q226 202 219 202 L140 203 Q133 203 133 196 Z M226 175 L208 175 Q200 180 207 186 L225 186", 8)}
      <g className="xp-payout-mark" stroke="var(--xp-world)">
        {ink("M161 151 Q178 149 197 151", 9, "swipe")}
        {ink("M162 151 Q171 150 180 151 T196 150", 10, 2.2)}
      </g>
    </Drawing>
  );
}

const steps = [
  { key: "pick", title: <>Pick a team on <World /></>, line: "At 28¢ a share, a creator can buy 30 Chelsea shares for $8.40. Each pays $1 if Chelsea wins.", Scene: Market },
  { key: "lock", title: <>Lock the prize on <Solana /></>, line: "Before kickoff, the creator locks the shares in a vault that anyone can check.", Scene: Vault },
  { key: "claim", title: "Claim a share for free", line: "Fans can claim one share per wallet until kickoff. The creator covers the fees, so fans need no SOL.", Scene: Wallets },
  { key: "paid", title: "Get paid if the team wins", line: <>After full time, <World /> pays $1 in <Cash /> per share to each fan’s wallet if their team wins. If the team loses, the shares expire.</>, Scene: Payout },
];

const cinemaQuery = "(prefers-reduced-motion: no-preference) and (min-height: 30rem)";

function subscribe(listener: () => void) {
  const query = window.matchMedia(cinemaQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function canPin() {
  return "IntersectionObserver" in window && window.matchMedia(cinemaQuery).matches;
}

const staticView = () => false;

function Shot({ step }: { step: number }) {
  const { Scene } = steps[step];
  return (
    <div className="xp-shot" aria-hidden="true">
      <Scene key={step} />
    </div>
  );
}

function Count({ step }: { step: number }) {
  return <span className="xp-count">Step <span className="num">{step + 1}</span> of <span className="num">4</span></span>;
}

export function Explainer() {
  const pinned = useSyncExternalStore(subscribe, canPin, staticView);
  const stage = useRef<HTMLDivElement>(null);
  const captions = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pinned || !stage.current || !captions.current) return;
    const rows = Array.from(captions.current.children);
    const visibility = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    visibility.observe(stage.current);

    let reading: IntersectionObserver;
    function watchCaptions() {
      reading?.disconnect();
      const height = document.documentElement.clientHeight;
      const wide = window.matchMedia("(min-width: 50rem)").matches;
      const line = Math.floor(height * (wide ? 0.5 : 0.68));
      // A two-pixel reading band works in either direction, even after a scroll jump.
      reading = new IntersectionObserver(() => {
        const next = rows.findIndex(row => row.getBoundingClientRect().bottom > line);
        setActive(next < 0 ? rows.length - 1 : next);
      }, { rootMargin: `-${line}px 0px -${Math.max(0, height - line - 2)}px 0px` });
      rows.forEach(row => reading.observe(row));
    }

    watchCaptions();
    window.addEventListener("resize", watchCaptions);
    return () => {
      visibility.disconnect();
      reading.disconnect();
      window.removeEventListener("resize", watchCaptions);
    };
  }, [pinned]);

  return (
    <div className="xp-story" data-pinned={pinned ? "" : undefined} data-visible={visible ? "" : undefined}>
      {pinned && (
        <div className="xp-stage" ref={stage} aria-hidden="true">
          <Shot step={active} />
          <div className="xp-progress"><Count step={active} /><span className="xp-track" data-step={active} /></div>
        </div>
      )}
      <ol className="xp-captions" role="list" ref={captions}>
        {steps.map(({ key, title, line }, i) => (
          <li className="xp-caption" key={key}>
            {!pinned && <Shot step={i} />}
            <div className="xp-copy">
              {!pinned && <div aria-hidden="true"><Count step={i} /></div>}
              <h3>{title}</h3>
              <p>{line}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
