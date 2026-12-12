export type AdjustmentId = 'exposure' | 'contrast' | 'highlights' | 'shadows' | 'temperature' | 'tint' | 'saturation' | 'vibrance' | 'fade' | 'sharpen' | 'vignette';
export type Adjustments = Record<AdjustmentId, number>;
export type AdjustmentGroupId = 'light' | 'color' | 'effect';
export interface AdjustmentDef { id: AdjustmentId; label: string; group: AdjustmentGroupId; min: number; max: number }
export const ADJUSTMENTS: ReadonlyArray<AdjustmentDef>;
export const ADJUSTMENT_GROUPS: ReadonlyArray<{ id: AdjustmentGroupId; label: string }>;
export function defaultAdjustments(): Adjustments;
export function normalizeAdjustments(partial?: Partial<Adjustments> | null): Adjustments;
export function isNeutral(adj: Partial<Adjustments>): boolean;
export function toneLut(adj: Adjustments): Uint8ClampedArray;
export function applyAdjustments<T extends Uint8ClampedArray | Uint8Array>(adjustments: Partial<Adjustments>, data: T, width: number, height: number): T;
export function histogram(data: ArrayLike<number>): { r: Uint32Array; g: Uint32Array; b: Uint32Array };
