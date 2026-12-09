"use client";

import { stopsToCss } from "@/core/gradient";
import { useStudio } from "@/store/useStudio";
import { EyeIcon, LockIcon } from "../icons";
import { Panel } from "./controls";

export function LayersPanel() {
  const strokes = useStudio((s) => s.strokes);
  const selection = useStudio((s) => s.selection);
  const selectStroke = useStudio((s) => s.selectStroke);
  const toggleVisible = useStudio((s) => s.toggleVisible);
  const toggleLock = useStudio((s) => s.toggleLock);
  const list = [...strokes].reverse(); // le plus récent en haut

  return (
    <Panel id="layers" title="Calques">
      {list.length === 0 ? (
        <p className="py-1 text-[13px] opacity-60">Aucun tracé. Dessinez sur la grille avec le pinceau (B).</p>
      ) : (
        <ul className="ggs-scroll -mr-2 max-h-[220px] space-y-0.5 overflow-y-auto pr-2">
          {list.map((q) => {
            const selected = selection.includes(q.id);
            return (
              <li
                key={q.id}
                onClick={(e) => selectStroke(q.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors ${
                  selected ? "bg-ink/90 text-white" : "hover:bg-black/5"
                }`}
              >
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{q.name}</span>
                <span
                  className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-current"
                  style={{ background: stopsToCss(q.colors, 135) }}
                />
                <button
                  aria-label={q.locked ? "Déverrouiller" : "Verrouiller"}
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
      )}
    </Panel>
  );
}
