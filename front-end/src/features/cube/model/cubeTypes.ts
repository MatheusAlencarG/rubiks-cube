import type { Document } from '../../../shared/api/types';
import type { CubeType } from '@rubiks/cube-engine';
export type { CubeType } from '@rubiks/cube-engine';

export interface Appearance {
  frontColor: string;
  backColor: string;
  leftColor: string;
  rightColor: string;
  topColor: string;
  bottomColor: string;
  widthPx: number;
  pieceRadiusPx: number;
  transitionMs: number;
  initialRotationX: number;
  initialRotationY: number;
  initialRotationZ: number;
}
export interface Preset extends Document {
  name: string;
  cubeType: CubeType;
  appearance: Appearance;
}

export interface CubeState {
  version: 1;
  cubeType: CubeType;
  facelets: string;
}
export interface Move {
  move: string;
  atMs: number;
}
export interface GamePayload {
  cubeType: CubeType;
  engineVersion: 'cubejs-1.3.2' | 'grid-cube-1';
  initialState: CubeState;
  cubeState: CubeState;
  scramble?: string[] | null;
  moves: Move[];
  elapsedMs: number;
  appearanceSnapshot: Appearance;
  preset?: string | null;
  viewRotationX: number;
  viewRotationY: number;
  viewRotationZ: number;
  savedAt: string;
  name: string;
}
export interface SavedGame extends Omit<GamePayload, 'preset'>, Document {
  preset: Preset | null;
}
export interface Attempt extends Document {
  durationMs: number;
  completedAt: string;
  moves: Move[];
}
