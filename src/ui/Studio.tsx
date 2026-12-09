"use client";

import { CanvasStage } from "./canvas/CanvasStage";
import { AnimationPanel } from "./panels/AnimationPanel";
import { CanvasPanel } from "./panels/CanvasPanel";
import { ColorsPanel } from "./panels/ColorsPanel";
import { LayersPanel } from "./panels/LayersPanel";
import { ShapePanel } from "./panels/ShapePanel";
import { Toolbar } from "./toolbar/Toolbar";
import { useShortcuts } from "./useShortcuts";
import { useStudio } from "@/store/useStudio";

function ZoomChip() {
  const zoom = useStudio((s) => s.view.zoom);
  const setView = useStudio((s) => s.setView);
  return (
    <button
      onClick={() => setView({ cx: 0, cy: 0, zoom: 1 })}
      title="Réinitialiser la vue (0)"
      className="rounded-full border-2 border-ink bg-[#dadada] px-3 py-1 font-mono text-[12px] font-semibold shadow-float"
    >
      {Math.round(zoom * 100)}%
    </button>
  );
}

export function Studio() {
  useShortcuts();
  return (
    <main className="fixed inset-0 overflow-hidden bg-canvas text-ink">
      <CanvasStage />

      <div className="pointer-events-none absolute inset-0">
        <header className="absolute left-4 top-4 text-[15px] font-extrabold uppercase tracking-tight">
          Gradient Grid Studio
        </header>

        <div className="pointer-events-auto absolute left-4 top-1/2 -translate-y-1/2">
          <Toolbar />
        </div>

        <aside className="ggs-scroll pointer-events-auto absolute bottom-4 right-4 top-4 w-[300px] space-y-3 overflow-y-auto pb-1 pr-1">
          <ShapePanel />
          <ColorsPanel />
          <AnimationPanel />
          <CanvasPanel />
          <LayersPanel />
        </aside>

        <div className="pointer-events-auto absolute bottom-4 left-4 flex items-center gap-3">
          <ZoomChip />
          <span className="hidden text-[12px] opacity-60 md:inline">
            Espace + glisser : déplacer · Molette : zoom · B pinceau · E gomme · K metaball · ⌘/Ctrl Z annuler
          </span>
        </div>
      </div>
    </main>
  );
}
