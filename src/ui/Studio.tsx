"use client";

import { useState } from "react";
import { computeFitZoom } from "@/core/grid";
import { AboutModal } from "./AboutModal";
import { CanvasStage } from "./canvas/CanvasStage";
import { AppLogoIcon, HomeIcon, InfoIcon } from "./icons";
import { AnimationPanel } from "./panels/AnimationPanel";
import { CanvasPanel } from "./panels/CanvasPanel";
import { ColorsPanel } from "./panels/ColorsPanel";
import { ExportPanel } from "./panels/ExportPanel";
import { LayersPanel } from "./panels/LayersPanel";
import { ShapePanel } from "./panels/ShapePanel";
import { Toolbar } from "./toolbar/Toolbar";
import { useShortcuts } from "./useShortcuts";
import { useStudio } from "@/store/useStudio";

function ZoomChip() {
  const zoom = useStudio((s) => s.view.zoom);
  const cols = useStudio((s) => s.grid.cols ?? 16);
  const rows = useStudio((s) => s.grid.rows ?? 16);
  const cellSize = useStudio((s) => s.grid.size);
  const setView = useStudio((s) => s.setView);
  const reset = () => {
    const w = typeof window !== "undefined" ? window.innerWidth : 1280;
    const h = typeof window !== "undefined" ? window.innerHeight : 800;
    const stageW = w >= 768 ? Math.max(240, w - 456) : w;
    setView({ cx: cols / 2, cy: rows / 2, zoom: computeFitZoom(cols, rows, cellSize, stageW, h) });
  };
  return (
    <div className="flex items-center gap-1.5">
      <button
        onClick={reset}
        title="Adapter le canvas à la vue (0)"
        aria-label="Adapter le canvas à la vue (0)"
        className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-[#dadada] shadow-float transition-colors hover:bg-ink hover:text-white"
      >
        <HomeIcon size={16} />
      </button>
      <button
        onClick={reset}
        title="Adapter le canvas à la vue (0)"
        className="rounded-full border-2 border-ink bg-[#dadada] px-3 py-1 font-mono text-[12px] font-semibold shadow-float transition-colors hover:bg-black/5"
      >
        {Math.round(zoom * 100)}%
      </button>
    </div>
  );
}

export function Studio() {
  useShortcuts();
  const [aboutOpen, setAboutOpen] = useState(false);

  return (
    <main className="fixed inset-0 overflow-hidden bg-canvas text-ink">
      <CanvasStage />

      <div className="pointer-events-none absolute inset-0">
        <header className="pointer-events-auto absolute left-4 top-4 flex items-center gap-2 rounded-full border-2 border-ink bg-[#dadada] py-1.5 pl-3 pr-1.5 shadow-float">
          <AppLogoIcon size={18} />
          <span className="text-[14px] font-extrabold uppercase tracking-tight">Gradient Grid Studio</span>
          <button
            onClick={() => setAboutOpen(true)}
            title="À propos & Crédits"
            aria-label="À propos & Crédits"
            className="flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-ink hover:text-white"
          >
            <InfoIcon size={17} />
          </button>
        </header>

        <div className="pointer-events-auto absolute left-4 top-1/2 -translate-y-1/2">
          <Toolbar />
        </div>

        <aside className="ggs-scroll pointer-events-auto absolute bottom-4 right-4 top-4 w-[360px] space-y-3 overflow-y-auto pb-1 pr-1">
          <ShapePanel />
          <ColorsPanel />
          <AnimationPanel />
          <CanvasPanel />
          <ExportPanel />
          <LayersPanel />
        </aside>

        <div className="pointer-events-auto absolute bottom-4 left-4 flex items-center gap-3">
          <ZoomChip />
          <span className="hidden text-[12px] opacity-60 md:inline">
            Molette : zoom · 0 : adapter · B pinceau · E gomme · K metaball · ⌘/Ctrl Z annuler
          </span>
        </div>
      </div>

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </main>
  );
}
