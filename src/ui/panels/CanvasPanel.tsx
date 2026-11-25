"use client";

import { useRef, useState } from "react";
import { MAX_ZOOM, MIN_ZOOM } from "@/core/grid";
import { exportGIF } from "@/export/gif";
import { exportMP4 } from "@/export/mp4";
import { downloadBlob, stamp } from "@/export/download";
import { exportPNG } from "@/export/png";
import { parseProject, serializeProject } from "@/export/project";
import { buildSVG } from "@/export/svg";
import { useStudio } from "@/store/useStudio";
import { Panel, Row, Segmented, Slider, Switch } from "./controls";

function ColorChip({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Row label={label}>
      <label className="flex w-fit cursor-pointer items-center gap-2">
        <span className="relative h-7 w-7 overflow-hidden rounded-full border-2 border-ink" style={{ background: value }}>
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            aria-label={label}
          />
        </span>
        <span className="font-mono text-[11px] uppercase opacity-70">{value}</span>
      </label>
    </Row>
  );
}

export function CanvasPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const grid = useStudio((s) => s.grid);
  const view = useStudio((s) => s.view);
  const strokes = useStudio((s) => s.strokes);
  const setGrid = useStudio((s) => s.setGrid);
  const setView = useStudio((s) => s.setView);
  const serialize = useStudio((s) => s.serialize);
  const loadProject = useStudio((s) => s.loadProject);

  const run = async (label: string, fn: () => Promise<void> | void) => {
    setError(null);
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const empty = strokes.length === 0;
  const btn =
    "rounded-full border-2 border-ink px-3 py-1 text-[13px] font-semibold transition-colors hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-35";

  return (
    <Panel id="canvas" title="Canvas">
      <Slider label="Grid" value={grid.size} min={16} max={120} onChange={(v) => setGrid({ size: v })} format={(v) => `${v}px`} />
      <Switch label="Show" checked={grid.show} onChange={(v) => setGrid({ show: v })} />
      <ColorChip label="Grid Color" value={grid.color} onChange={(v) => setGrid({ color: v })} />
      <ColorChip label="Background" value={grid.background} onChange={(v) => setGrid({ background: v })} />
      <Slider
        label="Zoom"
        value={Math.log2(view.zoom)}
        min={Math.log2(MIN_ZOOM)}
        max={Math.log2(MAX_ZOOM)}
        step={0.01}
        onChange={(v) => setView({ ...view, zoom: 2 ** v })}
        format={() => `${Math.round(view.zoom * 100)}%`}
      />
      <Segmented
        label="Quality"
        value={grid.quality}
        options={[
          { value: 0.5, label: "½×" },
          { value: 1, label: "1×" },
          { value: 2, label: "2×" },
        ]}
        onChange={(v) => setGrid({ quality: v })}
      />

      <div className="space-y-2 border-t-2 border-ink pt-3">
        <span className="text-[12px] font-bold uppercase tracking-wide">Export</span>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} disabled={empty || !!busy} onClick={() => run("PNG", () => exportPNG(serialize(), performance.now() / 1000))}>
            PNG
          </button>
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() => run("SVG", () => downloadBlob(new Blob([buildSVG(serialize())], { type: "image/svg+xml" }), `gradient-grid-${stamp()}.svg`))}
          >
            SVG
          </button>
          <button className={btn} disabled={empty || !!busy} onClick={() => run("GIF", () => exportGIF(serialize(), (p) => setBusy(`GIF ${Math.round(p * 100)}%`)))}>
            GIF
          </button>
          <button className={btn} disabled={empty || !!busy} onClick={() => run("MP4", () => exportMP4(serialize(), (p) => setBusy(`MP4 ${Math.round(p * 100)}%`)))}>
            MP4
          </button>
          <button
            className={btn}
            disabled={!!busy}
            onClick={() => run("JSON", () => downloadBlob(new Blob([serializeProject(serialize())], { type: "application/json" }), `gradient-grid-${stamp()}.json`))}
          >
            JSON
          </button>
          <button className={btn} disabled={!!busy} onClick={() => fileRef.current?.click()}>
            Import
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            run("Import", async () => loadProject(parseProject(await file.text())));
          }}
        />
        {busy && <p className="text-[12px] font-medium opacity-70">Exporting… {busy}</p>}
        {error && <p className="text-[12px] font-medium text-red-700">{error}</p>}
        <p className="text-[11px] leading-snug opacity-60">
          SVG: vector paths and gradients (metaball via filter). GIF and MP4: loop of the current animation.
        </p>
      </div>
    </Panel>
  );
}
