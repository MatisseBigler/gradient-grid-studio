"use client";

import { ANIMATION_LABELS, type AnimationType } from "@/core/animation";
import { useStudio } from "@/store/useStudio";
import { Panel, Row, Segmented, Slider, Switch } from "./controls";

const TYPES = Object.keys(ANIMATION_LABELS) as AnimationType[];

export function AnimationPanel() {
  const a = useStudio((s) => s.animation);
  const setA = useStudio((s) => s.setAnimation);
  const active = a.type !== "none";
  return (
    <Panel id="animation" title="Animation">
      <Row label="Type">
        <div className="flex flex-wrap gap-1.5">
          {TYPES.map((t) => (
            <button
              key={t}
              onClick={() => setA({ type: t })}
              className={`rounded-full border-2 border-ink px-2.5 py-[3px] text-[12px] font-medium transition-colors ${
                a.type === t ? "bg-ink text-white" : "hover:bg-black/5"
              }`}
            >
              {ANIMATION_LABELS[t]}
            </button>
          ))}
        </div>
      </Row>
      <div className={active ? "space-y-3" : "pointer-events-none space-y-3 opacity-40"}>
        <Slider label="Vitesse" value={a.speed} min={0} max={3} step={0.01} onChange={(v) => setA({ speed: v })} format={(v) => v.toFixed(2)} />
        <Slider label="Intensité" value={a.intensity} min={0} max={1} step={0.01} onChange={(v) => setA({ intensity: v })} format={(v) => v.toFixed(2)} />
        <Slider label="Fréquence" value={a.frequency} min={0.25} max={4} step={0.05} onChange={(v) => setA({ frequency: v })} format={(v) => v.toFixed(2)} />
        <Segmented
          label="Direction"
          value={a.direction}
          options={[
            { value: 1, label: "Avant" },
            { value: -1, label: "Arrière" },
          ]}
          onChange={(v) => setA({ direction: v })}
        />
        <Switch label="Boucle" checked={a.loop} onChange={(v) => setA({ loop: v })} />
      </div>
    </Panel>
  );
}
