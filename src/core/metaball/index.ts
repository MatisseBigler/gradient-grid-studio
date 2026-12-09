/**
 * Metaballs. Le moteur GPU somme un champ par forme :
 *   g(d) = clamp(0.5 − 0.5·d / influence, 0, 1)      (d = distance signée à la forme)
 * puis teste  Σg · force > seuil.
 * Pour une forme isolée, g(0) = 0.5 → avec force = 1 et seuil = 0.5 le contour reste exact.
 * Deux formes séparées par un vide ≤ influence fusionnent.
 */

export interface MetaballSettings {
  /** Multiplie le champ cumulé (0.5 → 3). */
  strength: number;
  /** Rayon d'influence en cellules (0.05 → 1.5). */
  influence: number;
  /** Seuil de fusion (0.2 → 1.2). */
  threshold: number;
}

export const DEFAULT_METABALL: MetaballSettings = {
  strength: 1,
  influence: 0.5,
  threshold: 0.5,
};

export function fieldKernel(d: number, influence: number): number {
  const i = Math.max(1e-4, influence);
  return Math.min(1, Math.max(0, 0.5 - (0.5 * d) / i));
}

/** Test de remplissage identique à celui du shader. */
export function fieldInside(sumField: number, s: MetaballSettings): boolean {
  return sumField * s.strength > s.threshold;
}

/** Paramètres du filtre « goo » SVG qui approxime le rendu metaball. */
export function gooParams(s: MetaballSettings, cellPx: number) {
  const std = Math.max(0.5, s.influence * cellPx * 0.45);
  const contrast = 28;
  const thr = Math.min(0.92, Math.max(0.12, s.threshold / Math.max(0.2, s.strength)));
  return { std, contrast, offset: 0.5 - contrast * thr };
}
