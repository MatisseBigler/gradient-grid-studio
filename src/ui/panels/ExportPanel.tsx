"use client";

import { useRef, useState } from "react";
import { downloadBlob, stamp } from "@/export/download";
import { exportGIF } from "@/export/gif";
import { exportMP4 } from "@/export/mp4";
import { exportPNG } from "@/export/png";
import { parseProject, serializeProject } from "@/export/project";
import { buildSVG } from "@/export/svg";
import { useStudio } from "@/store/useStudio";
import { DownloadIcon, ImportIcon } from "../icons";
import { Panel } from "./controls";

export function ExportPanel() {
  const s = useStudio();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cols = s.grid.cols ?? 16;
  const rows = s.grid.rows ?? 16;
  const empty = s.strokes.length === 0;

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

  const btn =
    "rounded-full border-2 border-ink px-3 py-1 text-[13px] font-semibold transition-colors hover:bg-ink hover:text-white disabled:pointer-events-none disabled:opacity-35";

  return (
    <Panel id="export" title="Export" icon={<DownloadIcon size={18} />}>
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-65">Image & Animation</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() => run("PNG", () => exportPNG(s.serialize(), performance.now() / 1000))}
          >
            PNG
          </button>
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() =>
              run("SVG", () =>
                downloadBlob(new Blob([buildSVG(s.serialize())], { type: "image/svg+xml" }), `gradient-grid-${stamp()}.svg`)
              )
            }
          >
            SVG
          </button>
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() => run("GIF", () => exportGIF(s.serialize(), (p) => setBusy(`GIF ${Math.round(p * 100)}%`)))}
          >
            GIF
          </button>
          <button
            className={btn}
            disabled={empty || !!busy}
            onClick={() => run("MP4", () => exportMP4(s.serialize(), (p) => setBusy(`MP4 ${Math.round(p * 100)}%`)))}
          >
            MP4
          </button>
        </div>
      </div>

      <div className="space-y-1.5 border-t-2 border-ink/15 pt-2.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wide opacity-65">Projet</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            className={btn}
            disabled={!!busy}
            onClick={() =>
              run("JSON", () =>
                downloadBlob(new Blob([serializeProject(s.serialize())], { type: "application/json" }), `gradient-grid-${stamp()}.json`)
              )
            }
          >
            Sauvegarder JSON
          </button>
          <button
            className={`${btn} inline-flex items-center gap-1.5`}
            disabled={!!busy}
            onClick={() => fileRef.current?.click()}
          >
            <ImportIcon size={14} />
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
      </div>

      {busy && <p className="text-[12px] font-medium opacity-70">Export en cours… {busy}</p>}
      {error && <p className="text-[12px] font-medium text-red-700">{error}</p>}
      <p className="text-[11px] leading-snug opacity-60">
        Cadrage exact sur le canvas ({cols}×{rows} cellules). SVG : tracés vectoriels ; GIF/MP4 : boucle d'animation.
      </p>
    </Panel>
  );
}
