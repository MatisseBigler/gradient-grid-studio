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
  const s = useStudio();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  const empty = s.strokes.length === 0;
  const btn =
    "rounded-full border-2 border-ink px-3 py-1 text-[13px] font-semibold transition-colors hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-35";

  return (
    <Panel id="canvas" title="Canvas">
      <Slider label="Grille" value={s.grid.size} min={16} max={120} onChange={(v) => s.setGrid({ size: v })} format={(v) => `${v}px`} />
      <Switch label="Afficher" checked={s.grid.show} onChange={(v) => s.setGrid({ show: v })} />
      <ColorChip label="Couleur grille" value={s.grid.color} onChange={(v) => s.setGrid({ color: v })} />
      <ColorChip label="Fond" value={s.grid.background} onChange={(v) => s.setGrid({ background: v })} />
      <Slider
        label="Zoom"
        value={Math.log2(s.view.zoom)}
        min={Math.log2(MIN_ZOOM)}
        max={Math.log2(MAX_ZOOM)}
        step={0.01}
        onChange={(v) => s.setView({ ...s.view, zoom: 2 ** v })}
        format={() => `${Math.round(s.view.zoom * 100)}%`}
      />
      <Segmented
        label="Qualité"
        value={s.grid.quality}
        options={[
          { value: 0.5, label: "½×" },
          { value: 1, label: "1×" },
          { value: 2, label: "2×" },
        ]}
        onChange={(v) => s.setGrid({ quality: v })}
      />

      <div className="space-y-2 border-t-2 border-ink pt-3">
        <span className="text-[12px] font-bold uppercase tracking-wide">Export</span>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} disabled={empty || !!busy} onClick={() => run("PNG", () => exportPNG(s.serialize(), performance.now() / 1000))}>
            PNG
          </button>
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() => run("SVG", () => downloadBlob(new Blob([buildSVG(s.serialize())], { type: "image/svg+xml" }), `gradient-grid-${stamp()}.svg`))}
          >
            SVG
          </button>
          <button className={btn} disabled={empty || !!busy} onClick={() => run("GIF", () => exportGIF(s.serialize(), (p) => setBusy(`GIF ${Math.round(p * 100)}%`)))}>
            GIF
          </button>
          <button className={btn} disabled={empty || !!busy} onClick={() => run("MP4", () => exportMP4(s.serialize(), (p) => setBusy(`MP4 ${Math.round(p * 100)}%`)))}>
            MP4
          </button>
          <button
            className={btn}
            disabled={!!busy}
            onClick={() => run("JSON", () => downloadBlob(new Blob([serializeProject(s.serialize())], { type: "application/json" }), `gradient-grid-${stamp()}.json`))}
          >
            JSON
          </button>
          <button className={btn} disabled={!!busy} onClick={() => fileRef.current?.click()}>
            Importer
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
            run("Import", async () => s.loadProject(parseProject(await file.text())));
          }}
        />
        {busy && <p className="text-[12px] font-medium opacity-70">Export en cours… {busy}</p>}
        {error && <p className="text-[12px] font-medium text-red-700">{error}</p>}
        <p className="text-[11px] leading-snug opacity-60">
          SVG : tracés et dégradés vectoriels (metaball via filtre). GIF et MP4 : boucle de l'animation courante.
        </p>
      </div>
    </Panel>
  );
}
