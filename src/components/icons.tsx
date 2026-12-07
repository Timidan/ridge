// Small line icons that stand in for labels. Each is hidden from screen readers; the caller gives the words in an
// sr-only span beside it.

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const box = { viewBox: "0 0 24 24", width: 18, height: 18, "aria-hidden": true } as const;

export const Fans = () => (
  <svg {...box}>
    <circle cx="9" cy="8" r="3.2" {...stroke} />
    <path d="M3.5 19c.7-3.2 2.9-5 5.5-5s4.8 1.8 5.5 5M16 5.2a3 3 0 0 1 0 5.6M18 14.4c1.4.7 2.3 2.3 2.6 4.6" {...stroke} />
  </svg>
);
export const Clock = () => (
  <svg {...box}>
    <circle cx="12" cy="12" r="8.5" {...stroke} />
    <path d="M12 7.5V12l3 2" {...stroke} />
  </svg>
);
export const Free = () => (
  <svg {...box}>
    <path d="M20 12.6 12.6 20a1.8 1.8 0 0 1-2.5 0L4 13.9V4h9.9l6.1 6.1a1.8 1.8 0 0 1 0 2.5Z" {...stroke} />
    <circle cx="8.5" cy="8.5" r="1.4" fill="currentColor" />
  </svg>
);
export const Gift = () => (
  <svg {...box}>
    <rect x="3.5" y="8.5" width="17" height="5" rx="1.2" {...stroke} />
    <path d="M5 13.5V20h14v-6.5M12 8.5V20M12 8.5C10.5 5 7 4.5 7 6.8 7 8.5 12 8.5 12 8.5Zm0 0c1.5-3.5 5-4 5-1.7 0 1.7-5 1.7-5 1.7Z" {...stroke} />
  </svg>
);
export const Coin = () => (
  <svg {...box}>
    <circle cx="12" cy="12" r="8.5" {...stroke} />
    <path d="M14.8 9.2c-.6-1-1.6-1.5-2.8-1.5-1.7 0-3 1-3 2.3 0 3.2 6 1.6 6 4.8 0 1.3-1.3 2.3-3 2.3-1.2 0-2.3-.6-2.9-1.6M12 6v1.7M12 16.3V18" {...stroke} />
  </svg>
);
