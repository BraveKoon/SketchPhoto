import type { Adjustments } from './shared/adjust';
import type { Geometry } from './shared/geometry';

/** The part of a photo's state that undo/redo restores. */
export interface EditState { adj: Adjustments; geom: Geometry }

export interface Photo extends EditState {
  id: string;
  uri: string;
  width: number;
  height: number;
  name: string;
  undo: EditState[];
  redo: EditState[];
}

export interface ExportSettings {
  name: string;
  scope: 'current' | 'all';
  size: 'small' | 'medium' | 'large' | 'max';
  quality: 'good' | 'high' | 'best';
}
