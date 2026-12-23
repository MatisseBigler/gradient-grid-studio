"use client";

import { useState } from "react";
import { stopsToCss } from "@/core/gradient";
import { useStudio } from "@/store/useStudio";
import { EyeIcon, LayersIcon, LockIcon } from "../icons";
import { Panel } from "./controls";

const GripDots = () => (
  <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" className="shrink-0 opacity-35" aria-hidden="true">
    <circle cx="2.5" cy="2.5" r="1.2" />
    <circle cx="7.5" cy="2.5" r="1.2" />
    <circle cx="2.5" cy="7" r="1.2" />
    <circle cx="7.5" cy="7" r="1.2" />
    <circle cx="2.5" cy="11.5" r="1.2" />
    <circle cx="7.5" cy="11.5" r="1.2" />
  </svg>
);

export function LayersPanel() {
  const strokes = useStudio((s) => s.strokes);
  const selection = useStudio((s) => s.selection);
  const selectStroke = useStudio((s) => s.selectStroke);
  const toggleVisible = useStudio((s) => s.toggleVisible);
  const toggleLock = useStudio((s) => s.toggleLock);
  const moveStroke = useStudio((s) => s.moveStroke);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: number; place: "above" | "below" } | null>(null);

  const list = [...strokes].reverse(); // le plus haut en Z est en haut de la liste

  const clearDrag = () => {
    setDragId(null);
    setDropTarget(null);
  };

  return (
    <Panel id="layers" title="Calques" icon={<LayersIcon />}>
      {list.length === 0 ? (
        <p className="py-1 text-[13px] opacity-60">Aucun tracé. Dessinez sur la grille avec le pinceau (B).</p>
      ) : (
        <div className="space-y-1">
          {list.length > 1 && (
            <p className="text-[11px] opacity-55">Glissez-déposez un calque pour changer son ordre (devant / derrière).</p>
          )}
          <ul className="ggs-scroll -mr-2 max-h-[240px] space-y-0.5 overflow-y-auto pr-2">
            {list.map((q) => {
              const selected = selection.includes(q.id);
              const isDragging = dragId === q.id;
              const indicator = dropTarget?.id === q.id && dragId !== q.id ? dropTarget.place : null;
              return (
                <li
                  key={q.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(q.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(q.id));
                  }}
                  onDragOver={(e) => {
                    if (dragId === null || dragId === q.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    const rect = e.currentTarget.getBoundingClientRect();
                    const place = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
                    if (!dropTarget || dropTarget.id !== q.id || dropTarget.place !== place) {
                      setDropTarget({ id: q.id, place });
                    }
                  }}
                  onDragLeave={() => {
                    if (dropTarget?.id === q.id) setDropTarget(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const rawId = dragId ?? Number(e.dataTransfer.getData("text/plain"));
                    const rect = e.currentTarget.getBoundingClientRect();
                    const place = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
                    if (Number.isFinite(rawId) && rawId !== q.id) {
                      moveStroke(rawId, q.id, place);
                    }
                    clearDrag();
                  }}
                  onDragEnd={clearDrag}
                  onClick={(e) => selectStroke(q.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                  className={`relative flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 transition-colors active:cursor-grabbing ${
                    selected ? "bg-ink/90 text-white" : "hover:bg-black/5"
                  } ${isDragging ? "opacity-40" : ""}`}
                >
                  {indicator === "above" && (
                    <span className="pointer-events-none absolute -top-[2px] left-1 right-1 h-[3px] rounded-full bg-[#2F6BFF]" />
                  )}
                  {indicator === "below" && (
                    <span className="pointer-events-none absolute -bottom-[2px] left-1 right-1 h-[3px] rounded-full bg-[#2F6BFF]" />
                  )}
                  <GripDots />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{q.name}</span>
                  <span
                    className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-current"
                    style={{ background: stopsToCss(q.colors, 135, q.stops) }}
                  />
                  <button
                    aria-label={q.locked ? "Déverrouiller" : "Verrouiller"}
                    draggable={false}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLock(q.id);
                    }}
                    className="opacity-80 hover:opacity-100"
                  >
                    <LockIcon on={q.locked} />
                  </button>
                  <button
                    aria-label={q.visible ? "Masquer" : "Afficher"}
                    draggable={false}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleVisible(q.id);
                    }}
                    className="opacity-80 hover:opacity-100"
                  >
                    <EyeIcon on={q.visible} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
