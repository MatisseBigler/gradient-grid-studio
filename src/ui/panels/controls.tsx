"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { hexToRgb, hsvToRgb, isHex, rgbToHex, rgbToHsv } from "@/core/gradient";
import { ChevronIcon } from "../icons";
import { useStudio } from "@/store/useStudio";

/** Panneau flottant repliable (style des maquettes : titre en capitales + chevron). */
export function Panel({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const open = useStudio((s) => s.panels[id]);
  const toggle = useStudio((s) => s.togglePanel);
  return (
    <section className="overflow-hidden rounded-[18px] border-2 border-ink bg-[#dadada] shadow-float">
      <button
        onClick={() => toggle(id)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[17px] font-extrabold uppercase tracking-tight"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2">
          {icon && <span className="shrink-0 opacity-85">{icon}</span>}
          {title}
        </span>
        <ChevronIcon open={open} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t-2 border-ink px-4 py-3.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[86px] shrink-0 text-[13px] font-medium leading-tight">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <Row label={label}>
      <div className="flex items-center gap-2">
        <input
          type="range"
          className="ggs-range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={label}
        />
        <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums opacity-70">
          {format ? format(value) : value}
        </span>
      </div>
    </Row>
  );
}

/** Sélecteur en pilule : l'option active est noire avec texte blanc. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: T;
  options: Array<{ value: T; label: string; icon?: ReactNode }>;
  onChange: (v: T) => void;
}) {
  const compact = options.length >= 3;
  const body = (
    <div className="flex w-full gap-0.5 rounded-full border-2 border-ink p-[3px]">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            onClick={() => onChange(o.value)}
            className={`relative flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full py-[5px] font-medium transition-colors ${
              compact ? "px-2 text-[12px]" : "px-2.5 text-[13px]"
            } ${active ? "text-white" : "text-ink hover:bg-black/5"}`}
          >
            {active && (
              <motion.span
                layoutId={`seg-${label ?? options.map((x) => x.label).join("")}`}
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ type: "spring", stiffness: 520, damping: 38 }}
              />
            )}
            {o.icon && <span className="relative shrink-0">{o.icon}</span>}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
  if (!label) return body;
  if (options.length >= 3) {
    return (
      <div className="space-y-1.5">
        <span className="block text-[13px] font-medium">{label}</span>
        {body}
      </div>
    );
  }
  return <Row label={label}>{body}</Row>;
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row label={label}>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-[24px] w-[44px] rounded-full border-2 border-ink transition-colors ${checked ? "bg-ink" : "bg-transparent"}`}
      >
        <span
          className={`absolute top-[2px] h-[16px] w-[16px] rounded-full transition-all ${
            checked ? "left-[22px] bg-white" : "left-[2px] bg-ink"
          }`}
        />
      </button>
    </Row>
  );
}

/* ------------------------------------------------------------------ */
/* Sélecteur de couleur avancé : carré saturation/valeur + teinte + HEX + RGB */
/* ------------------------------------------------------------------ */

function useDrag(onMove: (x: number, y: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const handle = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const apply = (ev: PointerEvent | React.PointerEvent) => {
      const r = el.getBoundingClientRect();
      onMove(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)));
    };
    apply(e);
    const move = (ev: PointerEvent) => apply(ev);
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  return { ref, onPointerDown: handle };
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [r, g, b] = hexToRgb(value);
  const [h0, s0, v0] = rgbToHsv(r, g, b);
  // On garde la teinte localement : elle est indéfinie pour le gris/noir/blanc.
  const [hue, setHue] = useState(h0);
  const [hex, setHex] = useState(value);
  useEffect(() => {
    setHex(value);
    if (s0 > 0.02 && v0 > 0.02) setHue(h0);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const emit = (h: number, s: number, v: number) => {
    const [rr, gg, bb] = hsvToRgb(h, s, v);
    onChange(rgbToHex(rr, gg, bb));
  };
  const sv = useDrag((x, y) => emit(hue, x, 1 - y));
  const hs = useDrag((x) => {
    const h = x * 359.99;
    setHue(h);
    emit(h, s0, v0);
  });

  return (
    <div className="w-[216px] space-y-2.5 rounded-2xl border-2 border-ink bg-white p-3 shadow-float">
      <div
        {...sv}
        className="relative h-[130px] w-full cursor-crosshair touch-none rounded-lg"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hue} 100% 50%))`,
        }}
      >
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${s0 * 100}%`, top: `${(1 - v0) * 100}%`, background: value }}
        />
      </div>
      <div
        {...hs}
        className="relative h-3.5 w-full cursor-pointer touch-none rounded-full"
        style={{ background: "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
          style={{ left: `${(hue / 360) * 100}%`, background: `hsl(${hue} 100% 50%)` }}
        />
      </div>
      <div className="flex items-center gap-2">
        <input
          value={hex}
          onChange={(e) => {
            setHex(e.target.value);
            if (isHex(e.target.value)) onChange(rgbToHex(...hexToRgb(e.target.value)));
          }}
          className="w-[88px] rounded-md border-2 border-ink bg-transparent px-2 py-1 font-mono text-[12px] uppercase outline-none"
          aria-label="Couleur hexadécimale"
          spellCheck={false}
        />
        <span className="font-mono text-[11px] opacity-60">
          {r} {g} {b}
        </span>
      </div>
    </div>
  );
}
