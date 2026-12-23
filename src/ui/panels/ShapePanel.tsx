"use client";

import { useStudio } from "@/store/useStudio";
import { ShapeIcon } from "../icons";
import { Panel, Row, Segmented, Slider } from "./controls";

/** Mini pictogrammes pour illustrer le mode de dégradé en rendu Solide. */
const GradSegmentGlyph = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
    <path d="M2 10L6.5 4L12 4" />
    <circle cx="6.5" cy="4" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

const GradCellGlyph = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
    <rect x="2" y="4.5" width="4" height="5" rx="1" />
    <rect x="8" y="4.5" width="4" height="5" rx="1" />
  </svg>
);

const GradPathGlyph = () => (
  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <path d="M2 10C4 10 4 4 7 4C10 4 10 10 12 10" />
  </svg>
);

export function ShapePanel() {
  const activeStroke = useStudio((s) =>
    s.selection.length > 0 ? s.strokes.find((st) => st.id === s.selection[s.selection.length - 1]) : undefined
  );
  const selCount = useStudio((s) => s.selection.length);
  const defaultMode = useStudio((s) => s.renderMode);
  const defaultSolid = useStudio((s) => s.solid);
  const defaultMeta = useStudio((s) => s.metaball);
  const dirs = useStudio((s) => s.dirs);
  const intersection = useStudio((s) => s.intersection);
  const set = useStudio((s) => s.set);
  const setRenderMode = useStudio((s) => s.setRenderMode);
  const setSolid = useStudio((s) => s.setSolid);
  const setMetaball = useStudio((s) => s.setMetaball);

  const renderMode = activeStroke?.renderMode ?? defaultMode;
  const solid = activeStroke?.solid ?? defaultSolid;
  const meta = activeStroke?.metaball ?? defaultMeta;
  const isMeta = renderMode === "metaball";

  const scopeLabel =
    selCount > 1
      ? `${selCount} calques sélectionnés`
      : activeStroke
        ? activeStroke.name
        : "Nouveau tracé";

  return (
    <Panel id="shape" title="Forme" icon={<ShapeIcon />}>
      <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide opacity-60">
        <span>Cible</span>
        <span>{scopeLabel}</span>
      </div>

      <Segmented
        label="Rendu"
        value={renderMode}
        options={[
          { value: "solid", label: "Solide" },
          { value: "metaball", label: "Metaball" },
        ]}
        onChange={setRenderMode}
      />

      {!isMeta ? (
        <div className="space-y-3 rounded-xl border-2 border-ink/15 bg-black/[0.03] p-2.5">
          <Slider
            label="Roundness"
            value={solid.roundness}
            min={0}
            max={100}
            onChange={(v) => setSolid({ roundness: v })}
          />
          <Slider
            label="Épaisseur"
            value={solid.thickness}
            min={0.04}
            max={1}
            step={0.01}
            onChange={(v) => setSolid({ thickness: v })}
            format={(v) => v.toFixed(2)}
          />
          <Segmented
            label="Dégradé"
            value={solid.gradientBy}
            options={[
              { value: "segment", label: "Segment", icon: <GradSegmentGlyph /> },
              { value: "cell", label: "Cellule", icon: <GradCellGlyph /> },
              { value: "path", label: "Chemin", icon: <GradPathGlyph /> },
            ]}
            onChange={(v) => setSolid({ gradientBy: v })}
          />
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border-2 border-dashed border-ink/35 bg-black/[0.03] p-2.5">
          <Slider
            label="Épaisseur"
            value={meta.thickness}
            min={0.04}
            max={1}
            step={0.01}
            onChange={(v) => setMetaball({ thickness: v })}
            format={(v) => v.toFixed(2)}
          />
          <Slider
            label="Force"
            value={meta.strength}
            min={0.5}
            max={3}
            step={0.01}
            onChange={(v) => setMetaball({ strength: v })}
            format={(v) => v.toFixed(2)}
          />
          <Slider
            label="Influence"
            value={meta.influence}
            min={0.05}
            max={1.5}
            step={0.01}
            onChange={(v) => setMetaball({ influence: v })}
            format={(v) => v.toFixed(2)}
          />
          <Slider
            label="Seuil"
            value={meta.threshold}
            min={0.2}
            max={1.2}
            step={0.01}
            onChange={(v) => setMetaball({ threshold: v })}
            format={(v) => v.toFixed(2)}
          />
        </div>
      )}

      <Segmented
        label="Directions"
        value={dirs}
        options={[
          { value: 4, label: "4" },
          { value: 8, label: "8" },
        ]}
        onChange={(v) => set({ dirs: v })}
      />

      <Segmented
        label="Croisement"
        value={intersection}
        options={[
          { value: "continue", label: "Continue" },
          { value: "restart", label: "Restart" },
        ]}
        onChange={(v) => set({ intersection: v })}
      />
      <Row label="">
        <p className="text-[11px] leading-snug opacity-60">
          {intersection === "continue"
            ? "Partir de l'extrémité d'un tracé le prolonge : le dégradé continue."
            : "Chaque nouveau tracé repart avec sa propre origine de dégradé."}
        </p>
      </Row>
    </Panel>
  );
}
