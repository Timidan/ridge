"use client";

import { useSyncExternalStore } from "react";

// Short notes about a transaction ("Claim sent", "Confirmed") with a link to it on the explorer, as wallets and
// exchanges show them: bottom right on a computer, above the bars on a phone, gone after a few seconds. One list
// for the whole site, kept outside React so any step of any flow can add to it.

type Note = { id: number; text: string; href?: string };
const NONE: Note[] = [];
let notes: Note[] = NONE;
let next = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function watch(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** Shows `text` for six seconds, with a "View" link to `href` when given. */
export function toast(text: string, href?: string) {
  const id = next++;
  notes = [...notes, { id, text, href }];
  emit();
  setTimeout(() => {
    notes = notes.filter((n) => n.id !== id);
    emit();
  }, 6500);
}

export function Toasts() {
  const list = useSyncExternalStore(watch, () => notes, () => NONE);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((n) => (
        <div key={n.id} className="toast">
          <span>{n.text}</span>
          {n.href && (
            <a href={n.href} target="_blank" rel="noopener">
              View
              <svg viewBox="0 0 256 256" width="12" height="12" aria-hidden="true">
                <path fill="currentColor" d="M200 64v104a8 8 0 0 1-16 0V83.31L69.66 197.66a8 8 0 0 1-11.32-11.32L172.69 72H88a8 8 0 0 1 0-16h104a8 8 0 0 1 8 8Z" />
              </svg>
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
