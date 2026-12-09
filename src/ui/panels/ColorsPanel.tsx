"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { GRADIENT_PRESETS, sameStops, stopsToCss, type Gradient3 } from "@/core/gradient";
import { useStudio } from "@/store/useStudio";
import { PlusIcon } from "../icons";
import { ColorPicker, Panel, Segmented } from "./controls";

export function ColorsPanel() {
  const colors = useStudio((s) => s.colors);
  const setColors = useStudio((s) => s.setColors);
  const custom = useStudio((s) => s.customPresets);
  const addPreset = useStudio((s) => s.addPreset);
  const space = useStudio((s) => {
    const sel = s.strokes.find((st) => s.selection.includes(st.id));
    return sel?.space ?? s.space;
  });
  const setSpace = useStudio((s) => s.setSpace);
  const [editing, setEditing] = useState<0 | 1 | 2 | null>(null);
  const presets: Gradient3[] = [...GRADIENT_PRESETS, ...custom];

  const setStop = (i: number, hex: string) => {
    const next = [...colors] as Gradient3;
    next[i] = hex;
    setColors(next);
  };

  return (
    <Panel id="colors" title="Couleurs">
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p, i) => {
          const active = sameStops(p, colors);
          return (
            <button
              key={i}
              onClick={() => setColors(p)}
              aria-label={`Palette ${i + 1}`}
              className={`rounded-full border-2 border-ink transition-all ${active ? "h-[46px] w-[28px] bg-ink p-[3px]" : "h-[28px] w-[28px]"}`}
              style={active ? undefined : { background: stopsToCss(p, 180) }}
            >
              {active && <span className="block h-full w-full rounded-full" style={{ background: stopsToCss(p, 180) }} />}
            </button>
          );
        })}
        <button
          onClick={addPreset}
          aria-label="Ajouter la palette actuelle"
          className="flex h-[28px] w-[28px] items-center justify-center rounded-full border-2 border-dashed border-ink"
        >
          <PlusIcon />
        </button>
      </div>

      <div className="relative px-3 pb-1 pt-2">
        <div className="h-3 rounded-full" style={{ background: stopsToCss(colors, 90) }} />
        {[0, 1, 2].map((i) => (
          <button
            key={i}
            onClick={() => setEditing(editing === i ? null : (i as 0 | 1 | 2))}
            aria-label={`Couleur ${"ABC"[i]}`}
            className={`absolute top-[2px] h-7 w-7 -translate-x-1/2 rounded-full border-2 shadow transition-transform hover:scale-110 ${
              editing === i ? "scale-110 border-ink" : "border-white"
            }`}
            style={{ left: `calc(12px + (100% - 24px) * ${i / 2})`, background: colors[i] }}
          />
        ))}
      </div>

      <AnimatePresence>
        {editing !== null && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex justify-center"
          >
            <ColorPicker value={colors[editing]} onChange={(hex) => setStop(editing, hex)} />
          </motion.div>
        )}
      </AnimatePresence>

      <Segmented
        label="Espace"
        value={space}
        options={[
          { value: "local", label: "Chemin" },
          { value: "world", label: "Monde" },
          { value: "radial", label: "Radial" },
          { value: "noise", label: "Bruit" },
        ]}
        onChange={(v) => setSpace(v)}
      />
    </Panel>
  );
}
