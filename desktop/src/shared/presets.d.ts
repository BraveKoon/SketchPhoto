import type { Adjustments } from './adjust';
export interface Preset { id: string; label: string; hint: string; values: Partial<Adjustments> }
export const PRESETS: ReadonlyArray<Preset>;
export function presetValues(id: string): Adjustments;
export function matchingPreset(adjustments: Partial<Adjustments>): string | null;
