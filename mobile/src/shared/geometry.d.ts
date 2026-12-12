export type AspectId = 'original' | '1:1' | '4:5' | '3:4' | '2:3' | '9:16' | '16:9' | '3:2' | '4:3';
export type Rotation = 0 | 90 | 180 | 270;
export interface Geometry { rotation: Rotation; flipH: boolean; aspect: AspectId }
export interface Rect { x: number; y: number; width: number; height: number }
export const ASPECTS: ReadonlyArray<{ id: AspectId; label: string; ratio: number | null }>;
export function defaultGeometry(): Geometry;
export function normalizeGeometry(g?: Partial<Geometry> | null): Geometry;
export function isDefaultGeometry(g?: Partial<Geometry> | null): boolean;
export function rotatedSize(width: number, height: number, rotation: number): { width: number; height: number };
export function cropRect(width: number, height: number, aspectId: AspectId): Rect;
export function outputSize(srcWidth: number, srcHeight: number, geometry: Partial<Geometry> | null | undefined, maxEdge?: number | null): { width: number; height: number; crop: Rect };
