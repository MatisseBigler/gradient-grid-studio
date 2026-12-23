"use client";

import { useEffect } from "react";
import { computeFitZoom } from "@/core/grid";
import { useStudio } from "@/store/useStudio";

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) &&
  !(t instanceof HTMLInputElement && (t.type === "range" || t.type === "color"));

/** Raccourcis clavier : outils, annuler/refaire, sélection, zoom centré sur le canvas. */
export function useShortcuts() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();

      if (mod && k === "z") {
        e.preventDefault();
        e.shiftKey ? s.redo() : s.undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        s.redo();
        return;
      }
      if (mod && k === "a") {
        e.preventDefault();
        s.selectAll();
        return;
      }
      if (mod && k === "d") {
        e.preventDefault();
        s.duplicateSelection();
        return;
      }
      if (mod) return;

      const cols = s.grid.cols ?? 16;
      const rows = s.grid.rows ?? 16;
      const stageW = window.innerWidth >= 768 ? Math.max(240, window.innerWidth - 456) : window.innerWidth;

      switch (k) {
        case "b": return s.set({ tool: "brush" });
        case "e": return s.set({ tool: "eraser" });
        case "f": return s.set({ tool: "fill" });
        case "v": return s.set({ tool: "select" });
        case "m": return s.set({ tool: "move" });
        case "d": return s.set({ tool: "duplicate" });
        case "g": return s.setGrid({ show: !s.grid.show });
        case "k": return s.setRenderMode(s.renderMode === "solid" ? "metaball" : "solid");
        case "escape": return s.set({ selection: [] });
        case "delete":
        case "backspace":
          e.preventDefault();
          return s.deleteSelection();
        case "0":
          return s.setView({
            cx: cols / 2,
            cy: rows / 2,
            zoom: computeFitZoom(cols, rows, s.grid.size, stageW, window.innerHeight),
          });
        case "+":
        case "=":
        case "-":
        case "_": {
          const f = k === "-" || k === "_" ? 1 / 1.2 : 1.2;
          return s.setView({ ...s.view, zoom: s.view.zoom * f });
        }
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
}
