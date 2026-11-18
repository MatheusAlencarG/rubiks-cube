export type CubeType = "3x3" | "4x4" | "5x5";
export type Face = "U" | "R" | "F" | "D" | "L" | "B";
export type Vector = readonly [number, number, number];
export const cubeTypes: readonly CubeType[];
export const engineVersion: "grid-cube-1";
export const faceLayout: Record<
  Face,
  { normal: Vector; row: Vector; column: Vector }
>;
export class GridCube {
  constructor(size: number, facelets?: string);
  asString(): string;
  isSolved(): boolean;
  move(sequence: string): this;
}
export function geometry(size: number): {
  stickers: { face: Face; normal: Vector; position: Vector }[];
};
export function inverseMove(move: string): string;
export function makeScramble(
  size: number,
  length?: number,
  random?: () => number,
): string[];
export function parseTurn(
  size: number,
  move: string,
): { axis: number; slice: number; angle: number };
export function solvedFacelets(size: number): string;
export function trivialStarts(size: number): string[];
export function layers(size: number): number;
