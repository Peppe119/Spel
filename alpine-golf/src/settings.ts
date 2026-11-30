// Player settings + graphics quality presets.

export type Quality = "low" | "medium" | "high" | "ultra";

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowSize: number;
  shadowHalf: number;
  spacing: number;
  texSize: number;
  farRes: number;
  nearTrees: number;
  farTrees: number;
  antialias: boolean;
}

export const QUALITY: Record<Quality, QualityPreset> = {
  low: { pixelRatio: 1, shadows: false, shadowSize: 1024, shadowHalf: 60, spacing: 3, texSize: 1024, farRes: 120, nearTrees: 250, farTrees: 1200, antialias: false },
  medium: { pixelRatio: 1.25, shadows: true, shadowSize: 2048, shadowHalf: 80, spacing: 2, texSize: 2048, farRes: 180, nearTrees: 500, farTrees: 2800, antialias: true },
  high: { pixelRatio: 1.75, shadows: true, shadowSize: 2048, shadowHalf: 90, spacing: 1.5, texSize: 3072, farRes: 220, nearTrees: 800, farTrees: 5000, antialias: true },
  ultra: { pixelRatio: 2, shadows: true, shadowSize: 4096, shadowHalf: 110, spacing: 1, texSize: 4096, farRes: 280, nearTrees: 1200, farTrees: 8000, antialias: true },
};

export interface Settings {
  quality: Quality;
}

export const settings: Settings = { quality: "medium" };
