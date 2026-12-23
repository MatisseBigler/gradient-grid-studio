"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";
import { DEFAULT_STOPS, GRADIENT_PRESETS, sameStops, stopsToCss, type Gradient3, type GradientStops } from "@/core/gradient";
import { useStudio } from "@/store/useStudio";
import { ColorsIcon, PlusIcon } from "../icons";
import { ColorPicker, Panel } from "./controls";

export function ColorsPanel() {
  const colors = useStudio((s) => s.colors);
  const setColors = useStudio((s) => s.setColors);
  const stops = useStudio((s) => s.stops);
  const setStops = useStudio((s) => s.setStops);
  const custom = useStudio((s) => s.customPresets);
  const addPreset = useStudio((s) => s.addPreset);
  const [editing, setEditing] = useState<0 | 1 | 2 | null>(null);
  const [dragging, setDragging] = useState<0 | 1 | 2 | null>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; moved: boolean } | null>(null);
  const presets: Gradient3[] = [...GRADIENT_PRESETS, ...custom];

  const isCustomStops =
    Math.abs(stops[0] - DEFAULT_STOPS[0]) > 0.005 ||
    Math.abs(stops[1] - DEFAULT_STOPS[1]) > 0.005 ||
    Math.abs(stops[2] - DEFAULT_STOPS[2]) > 0.005;

  const setStopColor = (i: number, hex: string) => {
    const next = [...colors] as Gradient3;
    next[i] = hex;
    setColors(next);
  };

  const updateStopPos = (i: 0 | 1 | 2, clientX: number) => {
    const bar = barRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const next = [...stops] as GradientStops;
    next[i] = Math.round(t * 100) / 100;
    setStops(next);
  };

  const onStopPointerDown = (i: 0 | 1 | 2, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { x: e.clientX, moved: false };
    setDragging(i);
  };

  const onStopPointerMove = (i: 0 | 1 | 2, e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStartRef.current || dragging !== i) return;
    if (Math.abs(e.clientX - dragStartRef.current.x) > 3) {
      dragStartRef.current.moved = true;
    }
    if (dragStartRef.current.moved) {
      updateStopPos(i, e.clientX);
    }
  };

  const onStopPointerUp = (i: 0 | 1 | 2) => {
    const wasClick = dragStartRef.current && !dragStartRef.current.moved;
    dragStartRef.current = null;
    setDragging(null);
    if (wasClick) {
      setEditing((cur) => (cur === i ? null : i));
    }
  };

  return (
    <Panel id="colors" title="Couleurs" icon={<ColorsIcon />}>
      <div className="flex flex-wrap items-center gap-2.5">
        {presets.map((p, i) => {
          const active = sameStops(p, colors);
          return (
            <button
              key={i}
              onClick={() => setColors(p)}
              aria-label={`Palette ${i + 1}`}
              aria-pressed={active}
              className={`h-[30px] w-[30px] shrink-0 rounded-full border-2 border-ink transition-transform hover:scale-105 ${
                active ? "scale-105 ring-2 ring-ink ring-offset-2 ring-offset-[#dadada]" : ""
              }`}
              style={{ background: stopsToCss(p, 135) }}
            />
          );
        })}
        <button
          onClick={addPreset}
          aria-label="Ajouter la palette actuelle"
          title="Enregistrer cette palette"
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-ink transition-colors hover:bg-black/5"
        >
          <PlusIcon size={16} />
        </button>
      </div>

      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide opacity-65">
          <span>Stops (glisser pour déplacer)</span>
          {isCustomStops && (
            <button
              onClick={() => setStops([...DEFAULT_STOPS] as GradientStops)}
              className="rounded-full border border-ink/40 px-1.5 py-[1px] text-[10px] normal-case opacity-90 hover:bg-ink hover:text-white"
            >
              Répartir
            </button>
          )}
        </div>

        <div className="relative select-none px-3.5 py-2.5">
          <div
            ref={barRef}
            className="relative h-4 rounded-full border-2 border-ink/25"
            style={{ background: stopsToCss(colors, 90, stops) }}
          >
            {[0, 1, 2].map((idx) => {
              const i = idx as 0 | 1 | 2;
              const isSelected = editing === i || dragging === i;
              return (
                <button
                  key={i}
                  onPointerDown={(e) => onStopPointerDown(i, e)}
                  onPointerMove={(e) => onStopPointerMove(i, e)}
                  onPointerUp={() => onStopPointerUp(i)}
                  onPointerCancel={() => onStopPointerUp(i)}
                  aria-label={`Couleur ${"ABC"[i]} (${Math.round(stops[i] * 100)}%)`}
                  title={`Couleur ${"ABC"[i]} — ${Math.round(stops[i] * 100)}% (cliquer pour éditer, glisser pour déplacer)`}
                  className={`absolute top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 shadow transition-shadow ${
                    dragging === i ? "cursor-grabbing z-20" : "cursor-grab"
                  } ${
                    isSelected
                      ? "z-10 border-white ring-2 ring-ink scale-110"
                      : "border-white hover:ring-2 hover:ring-ink/50"
                  }`}
                  style={{ left: `${stops[i] * 100}%`, background: colors[i] }}
                />
              );
            })}
          </div>
        </div>

        <div className="flex justify-between px-1 font-mono text-[10px] opacity-60">
          {[0, 1, 2].map((idx) => {
            const i = idx as 0 | 1 | 2;
            return (
              <button
                key={i}
                onClick={() => setEditing(editing === i ? null : i)}
                className={`rounded px-1.5 py-0.5 transition-colors ${
                  editing === i ? "bg-ink text-white opacity-100" : "hover:bg-black/10"
                }`}
              >
                {"ABC"[i]} · {Math.round(stops[i] * 100)}%
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {editing !== null && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex justify-center"
          >
            <ColorPicker value={colors[editing]} onChange={(hex) => setStopColor(editing, hex)} />
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}
