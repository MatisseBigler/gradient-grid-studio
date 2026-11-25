"use client";

import { useStudio } from "@/store/useStudio";
import { Panel, Row, Segmented, Slider } from "./controls";

export function ShapePanel() {
  const roundness = useStudio((s) => s.roundness);
  const thickness = useStudio((s) => s.thickness);
  const renderMode = useStudio((s) => s.renderMode);
  const gradientBy = useStudio((s) => s.gradientBy);
  const dirs = useStudio((s) => s.dirs);
  const intersection = useStudio((s) => s.intersection);
  const metaball = useStudio((s) => s.metaball);
  const set = useStudio((s) => s.set);
  const setMetaball = useStudio((s) => s.setMetaball);
  const meta = renderMode === "metaball";
  return (
    <Panel id="shape" title="Shape">
      {!meta && <Slider label="Roundness" value={roundness} min={0} max={100} onChange={(v) => set({ roundness: v })} />}
      <Slider
        label="Thickness"
        value={thickness}
        min={0.04}
        max={1}
        step={0.01}
        onChange={(v) => set({ thickness: v })}
        format={(v) => v.toFixed(2)}
      />
      <Segmented
        label="Render"
        value={renderMode}
        options={[
          { value: "solid", label: "Solid" },
          { value: "metaball", label: "Metaball" },
        ]}
        onChange={(v) => set({ renderMode: v })}
      />
      {meta && (
        <>
          <Slider
            label="Fusion"
            value={metaball.strength}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setMetaball({ strength: v })}
            format={(v) => v.toFixed(2)}
          />
          <Slider
            label="Radius"
            value={metaball.radius}
            min={0.2}
            max={2}
            step={0.01}
            onChange={(v) => setMetaball({ radius: v })}
            format={(v) => v.toFixed(2)}
          />
          <Slider
            label="Threshold"
            value={metaball.threshold}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => setMetaball({ threshold: v })}
            format={(v) => v.toFixed(2)}
          />
        </>
      )}
      <Segmented
        label="Gradient By"
        value={gradientBy}
        options={[
          { value: "segment", label: "Segment" },
          { value: "cell", label: "Cell" },
          { value: "path", label: "Path" },
        ]}
        onChange={(v) => set({ gradientBy: v })}
      />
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
        label="Intersection"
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
            ? "Starting from a stroke endpoint extends it: the gradient continues."
            : "Each new stroke starts with its own gradient origin."}
        </p>
      </Row>
    </Panel>
  );
}
