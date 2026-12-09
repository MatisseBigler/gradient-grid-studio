/** Animation temps réel des dégradés (évaluée dans le shader). */

export type AnimationType = "none" | "flow" | "pulse" | "liquid" | "noise" | "breathing";

export const ANIMATION_IDS: Record<AnimationType, number> = {
  none: 0,
  flow: 1,
  pulse: 2,
  liquid: 3,
  noise: 4,
  breathing: 5,
};

export const ANIMATION_LABELS: Record<AnimationType, string> = {
  none: "Aucune",
  flow: "Flow",
  pulse: "Pulse",
  liquid: "Liquid",
  noise: "Noise Drift",
  breathing: "Breathing",
};

export interface AnimationSettings {
  type: AnimationType;
  /** Cycles par seconde (0 → 3). */
  speed: number;
  /** Amplitude (0 → 1). */
  intensity: number;
  /** 1 = vers l'avant du tracé, -1 = vers l'arrière. */
  direction: 1 | -1;
  /** Nombre de répétitions / fréquence spatiale (0.25 → 4). */
  frequency: number;
  /** Boucle miroir (sans couture) ; sinon répétition en dents de scie. */
  loop: boolean;
}

export const DEFAULT_ANIMATION: AnimationSettings = {
  type: "flow",
  speed: 0.35,
  intensity: 0.6,
  direction: 1,
  frequency: 1,
  loop: true,
};
