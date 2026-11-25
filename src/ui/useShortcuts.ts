"use client";

import { useEffect } from "react";
import { zoomAt } from "@/core/grid";
import { useStudio } from "@/store/useStudio";
import { input } from "./input";

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) &&
  !(t instanceof HTMLInputElement && (t.type === "range" || t.type === "color"));

/** Raccourcis clavier : outils, annuler/refaire, sélection, zoom. */
export function useShortcuts() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const s = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();

      if (e.code === "Space") {
        input.space = true;
        e.preventDefault();
        return;
      }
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

      switch (k) {
        case "b": return s.set({ tool: "brush" });
        case "e": return s.set({ tool: "eraser" });
        case "f": return s.set({ tool: "fill" });
        case "v": return s.set({ tool: "select" });
        case "m": return s.set({ tool: "move" });
        case "d": return s.set({ tool: "duplicate" });
        case "g": return s.setGrid({ show: !s.grid.show });
        case "k": return s.set({ renderMode: s.renderMode === "solid" ? "metaball" : "solid" });
        case "escape": return s.set({ selection: [] });
        case "delete":
        case "backspace":
          e.preventDefault();
          return s.deleteSelection();
        case "0": return s.setView({ cx: 0, cy: 0, zoom: 1 });
        case "+":
        case "=":
        case "-":
        case "_": {
          const f = k === "-" || k === "_" ? 1 / 1.25 : 1.25;
          return s.setView(zoomAt(s.view, f, window.innerWidth / 2, window.innerHeight / 2, s.grid.size, window.innerWidth, window.innerHeight));
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") input.space = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);
}
