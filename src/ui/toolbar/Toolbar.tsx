"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useStudio, type Tool } from "@/store/useStudio";
import { BrushIcon, DuplicateIcon, EraserIcon, FillIcon, MoveIcon, RedoIcon, SelectIcon, UndoIcon } from "../icons";

const TOOLS: Array<{ id: Tool; label: string; key: string; icon: ReactNode }> = [
  { id: "brush", label: "Pinceau", key: "B", icon: <BrushIcon /> },
  { id: "eraser", label: "Gomme", key: "E", icon: <EraserIcon /> },
  { id: "fill", label: "Remplir (applique le dégradé)", key: "F", icon: <FillIcon /> },
  { id: "select", label: "Sélection", key: "V", icon: <SelectIcon /> },
  { id: "move", label: "Déplacer", key: "M", icon: <MoveIcon /> },
  { id: "duplicate", label: "Dupliquer (glisser)", key: "D", icon: <DuplicateIcon /> },
];

function IconButton({
  active,
  disabled,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.92 }}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors disabled:opacity-30 ${
        active ? "text-white" : "text-ink hover:bg-black/5"
      }`}
    >
      {active && (
        <motion.span
          layoutId="tool-active"
          className="absolute inset-0 rounded-xl bg-ink"
          transition={{ type: "spring", stiffness: 500, damping: 36 }}
        />
      )}
      <span className="relative">{children}</span>
    </motion.button>
  );
}

export function Toolbar() {
  const tool = useStudio((s) => s.tool);
  const set = useStudio((s) => s.set);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const canUndo = useStudio((s) => s.past.length > 0);
  const canRedo = useStudio((s) => s.future.length > 0);

  return (
    <div className="flex flex-col gap-1 rounded-2xl border-2 border-ink bg-[#dadada] p-1.5 shadow-float">
      {TOOLS.map((t) => (
        <IconButton key={t.id} active={tool === t.id} label={`${t.label} (${t.key})`} onClick={() => set({ tool: t.id })}>
          {t.icon}
        </IconButton>
      ))}
      <div className="mx-1.5 my-0.5 h-[2px] rounded bg-ink/80" />
      <IconButton label="Annuler (Ctrl/⌘ Z)" disabled={!canUndo} onClick={undo}>
        <UndoIcon />
      </IconButton>
      <IconButton label="Refaire (Ctrl/⌘ ⇧ Z)" disabled={!canRedo} onClick={redo}>
        <RedoIcon />
      </IconButton>
    </div>
  );
}
