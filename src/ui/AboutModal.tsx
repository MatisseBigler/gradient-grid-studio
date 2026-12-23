"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { AppLogoIcon, CloseIcon } from "./icons";
import { ICON_PROVENANCE, SVG_REPO_COLLECTION } from "./iconProvenance";

export function AboutModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-title"
        >
          <motion.section
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-[460px] flex-col overflow-hidden rounded-[18px] border-2 border-ink bg-[#dadada] text-ink shadow-float"
          >
            <div className="flex items-center justify-between border-b-2 border-ink px-4 py-3">
              <div className="flex items-center gap-2">
                <AppLogoIcon size={20} />
                <h2 id="about-title" className="text-[16px] font-extrabold uppercase tracking-tight">
                  À propos & Crédits
                </h2>
              </div>
              <button
                onClick={onClose}
                aria-label="Fermer"
                title="Fermer (Échap)"
                className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/10"
              >
                <CloseIcon size={20} />
              </button>
            </div>

            <div className="ggs-scroll space-y-4 overflow-y-auto px-4 py-4 text-[13px]">
              <p className="leading-snug opacity-80">
                <strong className="font-bold opacity-100">Gradient Grid Studio</strong> — Dessin expérimental sur grille :
                tubes continus, metaballs et dégradés animés.
              </p>

              <div className="space-y-2 rounded-xl border-2 border-ink bg-white/40 p-3">
                <div className="text-[12px] font-bold uppercase tracking-wide">Icônes & Licences</div>
                <p className="font-semibold">
                  <a
                    href={SVG_REPO_COLLECTION.creditUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-2 underline-offset-2 hover:opacity-75"
                  >
                    Icons from SVG Repo
                  </a>{" "}
                  — <span className="font-mono text-[12px]">{SVG_REPO_COLLECTION.creditUrl}</span>
                </p>
                <ul className="space-y-1 text-[12px] opacity-85">
                  <li>
                    Collection :{" "}
                    <a
                      href={SVG_REPO_COLLECTION.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline underline-offset-2 hover:opacity-75"
                    >
                      {SVG_REPO_COLLECTION.name}
                    </a>{" "}
                    (<span className="font-mono">{SVG_REPO_COLLECTION.slug}</span>)
                  </li>
                  <li>
                    Auteur :{" "}
                    <a
                      href={SVG_REPO_COLLECTION.authorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline underline-offset-2 hover:opacity-75"
                    >
                      {SVG_REPO_COLLECTION.author}
                    </a>
                  </li>
                  <li>
                    Licence :{" "}
                    <a
                      href={SVG_REPO_COLLECTION.licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium underline underline-offset-2 hover:opacity-75"
                    >
                      {SVG_REPO_COLLECTION.license}
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-bold uppercase tracking-wide opacity-75">
                  Icônes intégrées ({ICON_PROVENANCE.length})
                </div>
                <ul className="ggs-scroll max-h-[210px] divide-y divide-ink/15 overflow-y-auto rounded-xl border-2 border-ink/25 bg-black/[0.03] px-2.5 py-1 text-[12px]">
                  {ICON_PROVENANCE.map((asset) => (
                    <li key={asset.id} className="flex items-center justify-between gap-2 py-1.5">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{asset.usage}</div>
                        <div className="truncate text-[11px] opacity-65">
                          {asset.title} · {asset.author} · {asset.license}
                        </div>
                      </div>
                      <a
                        href={asset.pageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-full border border-ink/40 px-2 py-0.5 font-mono text-[10px] font-semibold hover:bg-ink hover:text-white"
                      >
                        #{asset.id}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
