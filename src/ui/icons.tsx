import type { ReactNode } from "react";

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const I = ({ children }: { children: ReactNode }) => <svg {...base}>{children}</svg>;

export const BrushIcon = () => (
  <I>
    <path d="M4 20c3 0 5-1 5-4" />
    <path d="M9 16 19.5 5.5a2.1 2.1 0 0 0-3-3L6 13" />
    <path d="M9 16 6 13" />
  </I>
);
export const EraserIcon = () => (
  <I>
    <path d="M8 20h12" />
    <path d="m5 15 9-9a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3l-8 8H8l-3-3a1.4 1.4 0 0 1 0-1Z" />
    <path d="m9 11 6 6" />
  </I>
);
export const FillIcon = () => (
  <I>
    <path d="m6 11 6-8 6 8a6 6 0 0 1-12 0Z" transform="rotate(0)" />
    <path d="M19 17c1 1.2 2 2.2 2 3.2a2 2 0 0 1-4 0c0-1 1-2 2-3.2Z" />
  </I>
);
export const MoveIcon = () => (
  <I>
    <path d="M12 3v18M3 12h18" />
    <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
  </I>
);
export const SelectIcon = () => (
  <I>
    <path d="m5 3 14 7-6 2-2 6Z" />
  </I>
);
export const DuplicateIcon = () => (
  <I>
    <rect x="8" y="8" width="12" height="12" rx="3" />
    <path d="M16 8V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h2" />
  </I>
);
export const UndoIcon = () => (
  <I>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
  </I>
);
export const RedoIcon = () => (
  <I>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H10a6 6 0 0 0 0 12h3" />
  </I>
);
export const ChevronIcon = ({ open }: { open: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ transform: open ? "rotate(0deg)" : "rotate(-90deg)", transition: "transform .2s" }}>
    <path d="m5 9 7 7 7-7" />
  </svg>
);
export const LockIcon = ({ on }: { on: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" opacity={on ? 1 : 0.35}>
    <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" transform={on ? "" : "translate(2.5 -1.5) rotate(10 12 8)"} />
  </svg>
);
export const EyeIcon = ({ on }: { on: boolean }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" opacity={on ? 1 : 0.35}>
    <path d="M12 5C6.5 5 2.7 9.2 1.5 12c1.2 2.8 5 7 10.5 7s9.3-4.2 10.5-7C21.3 9.2 17.5 5 12 5Zm0 11.2A4.2 4.2 0 1 1 12 7.8a4.2 4.2 0 0 1 0 8.4Z" />
    <circle cx="12" cy="12" r="2" />
    {!on && <path d="M3 21 21 3" stroke="currentColor" strokeWidth="2" />}
  </svg>
);
export const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const DownloadIcon = () => (
  <I>
    <path d="M12 4v11M7 11l5 5 5-5" />
    <path d="M5 20h14" />
  </I>
);
export const HandIcon = () => (
  <I>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.7-2.3L3 15.5a1.5 1.5 0 0 1 2.4-1.8L8 16" />
  </I>
);
