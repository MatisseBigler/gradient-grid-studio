"use client";

import { computeFitZoom } from "@/core/grid";
import { useStudio } from "@/store/useStudio";
import { CanvasIcon } from "../icons";
import { Panel, Row, Slider, Switch } from "./controls";

const FORMAT_PRESETS = [
  { id: "1:1", label: "1:1", cols: 16, rows: 16 },
  { id: "4:3", label: "4:3", cols: 20, rows: 15 },
  { id: "16:9", label: "16:9", cols: 24, rows: 14 },
  { id: "9:16", label: "9:16", cols: 14, rows: 24 },
] as const;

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
  const cols = s.grid.cols ?? 16;
  const rows = s.grid.rows ?? 16;
  const activePreset = FORMAT_PRESETS.find((p) => p.cols === cols && p.rows === rows)?.id ?? "";

  const fitCanvas = (nextCols = cols, nextRows = rows, nextSize = s.grid.size) => {
    const w = typeof window !== "undefined" ? window.innerWidth : 1280;
    const h = typeof window !== "undefined" ? window.innerHeight : 800;
    const stageW = w >= 768 ? Math.max(240, w - 456) : w;
    s.setView({
      cx: nextCols / 2,
      cy: nextRows / 2,
      zoom: computeFitZoom(nextCols, nextRows, nextSize, stageW, h),
    });
  };

  return (
    <Panel id="canvas" title="Canvas" icon={<CanvasIcon />}>
      <div className="space-y-3 rounded-xl border-2 border-ink/15 bg-black/[0.03] p-2.5">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide opacity-65">
          <span>Dimensions</span>
          <span className="font-mono">
            {cols}×{rows} · {cols * s.grid.size}×{rows * s.grid.size}px
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {FORMAT_PRESETS.map((p) => {
            const active = activePreset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => {
                  s.setGrid({ cols: p.cols, rows: p.rows });
                  fitCanvas(p.cols, p.rows, s.grid.size);
                }}
                className={`rounded-full border-2 border-ink py-1 text-[12px] font-semibold transition-colors ${
                  active ? "bg-ink text-white" : "hover:bg-black/5"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <Slider
          label="Largeur"
          value={cols}
          min={4}
          max={48}
          onChange={(v) => s.setGrid({ cols: v })}
          format={(v) => `${v} col`}
        />
        <Slider
          label="Hauteur"
          value={rows}
          min={4}
          max={48}
          onChange={(v) => s.setGrid({ rows: v })}
          format={(v) => `${v} lig`}
        />
      </div>

      <Slider
        label="Cellule"
        value={s.grid.size}
        min={16}
        max={80}
        onChange={(v) => s.setGrid({ size: v })}
        format={(v) => `${v}px`}
      />
      <Switch label="Grille" checked={s.grid.show} onChange={(v) => s.setGrid({ show: v })} />
      <Switch label="Bordure" checked={s.grid.border !== false} onChange={(v) => s.setGrid({ border: v })} />
      <ColorChip label="Couleur grille" value={s.grid.color} onChange={(v) => s.setGrid({ color: v })} />
      <ColorChip label="Fond" value={s.grid.background} onChange={(v) => s.setGrid({ background: v })} />

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-medium">Zoom</span>
          <button
            onClick={() => fitCanvas()}
            className="rounded-full border border-ink/50 px-2 py-0.5 text-[11px] font-semibold transition-colors hover:bg-ink hover:text-white"
          >
            Adapter à la vue
          </button>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="range"
            className="ggs-range"
            min={Math.log2(0.25)}
            max={Math.log2(4)}
            step={0.01}
            value={Math.log2(Math.min(4, Math.max(0.25, s.view.zoom)))}
            onChange={(e) => s.setView({ ...s.view, zoom: 2 ** Number(e.target.value) })}
            aria-label="Zoom"
          />
          <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums opacity-70">
            {Math.round(s.view.zoom * 100)}%
          </span>
        </div>
      </div>
    </Panel>
  );
}
