import Cube from 'cubejs/lib/cube';
import {
  GridCube,
  engineVersion,
  inverseMove,
  makeScramble,
  trivialStarts,
} from '@rubiks/cube-engine';
import type { Appearance, CubeState, CubeType, GamePayload, Move, SavedGame } from './cubeTypes';
import type { RubiksCube3x3 } from './RubiksCube3x3';
import type { PieceClassKeys, PieceClassValues, PieceColors } from './visualCubeTypes';

export const DEFAULT_APPEARANCE: Appearance = {
  frontColor: '#ff0000',
  backColor: '#ffa500',
  leftColor: '#0000ff',
  rightColor: '#008000',
  topColor: '#ffff00',
  bottomColor: '#ffffff',
  widthPx: 240,
  pieceRadiusPx: 20,
  transitionMs: 500,
  initialRotationX: -45,
  initialRotationY: -45,
  initialRotationZ: 0,
};
type LogicalCube = Cube | GridCube;
const state = (cube: LogicalCube, cubeType: CubeType): CubeState => ({
  version: 1,
  cubeType,
  facelets: cube.asString(),
});
export const SOLVED = new Cube().asString();
const AUTO_SOLVE = 'AUTO_SOLVE';
const minimumScrambleMoves = 20;
const trivialByType = new Map<CubeType, string[]>();

function isTrivial(cubeType: CubeType, facelets: string) {
  const starts = trivialByType.get(cubeType) ?? trivialStarts(Number(cubeType[0]));
  trivialByType.set(cubeType, starts);
  return starts.includes(facelets);
}

function logicalCube(cubeType: CubeType, facelets?: string): LogicalCube {
  if (cubeType === '3x3') return facelets ? Cube.fromString(facelets) : new Cube();
  return new GridCube(Number(cubeType[0]), facelets);
}

export function countManualMoves(moves: Move[]) {
  return moves.filter(entry => entry.move !== AUTO_SOLVE).length;
}

export const KEY_MOVES: Record<string, string> = { f: 'F', l: 'L', b: 'B', r: 'R', u: 'U', d: 'D' };
export function keyMove(key: string, inverse: boolean) {
  const move = KEY_MOVES[key.toLowerCase()];
  return move && inverse ? (move.endsWith("'") ? move[0] : `${move}'`) : move;
}

/** Fixed URFDLB facelet positions for the legacy cubies (x right, y down, z front). */
export function faceletPositions(piece: ReturnType<RubiksCube3x3['getPieces']>[number]) {
  const x = piece.getStyle('translateX') / 80;
  const y = piece.getStyle('translateY') / 80;
  const z = piece.getStyle('translateZ') / 80;
  return [
    ...(y === 0 ? [{ key: 'topClass', index: (z + 1) * 3 + x }] : []),
    ...(x === 2 ? [{ key: 'rightClass', index: 9 + y * 3 + 1 - z }] : []),
    ...(z === 1 ? [{ key: 'frontClass', index: 18 + y * 3 + x }] : []),
    ...(y === 2 ? [{ key: 'bottomClass', index: 27 + (1 - z) * 3 + x }] : []),
    ...(x === 0 ? [{ key: 'leftClass', index: 36 + y * 3 + z + 1 }] : []),
    ...(z === -1 ? [{ key: 'backClass', index: 45 + y * 3 + 2 - x }] : []),
  ] as { key: PieceClassKeys; index: number }[];
}
const faceNames: Record<string, PieceClassValues> = {
  U: 'top',
  R: 'right',
  F: 'front',
  D: 'bottom',
  L: 'left',
  B: 'back',
};
const colorNames: Record<string, PieceColors> = {
  U: 'yellow',
  R: 'green',
  F: 'red',
  D: 'white',
  L: 'blue',
  B: 'orange',
};
export function restoreVisual(cube: RubiksCube3x3, facelets: string) {
  for (const piece of cube.getPieces()) {
    for (const key of [
      'frontClass',
      'backClass',
      'leftClass',
      'rightClass',
      'topClass',
      'bottomClass',
    ] as PieceClassKeys[])
      piece.setClass(key, 'none');
    const positions = faceletPositions(piece);
    for (const { key, index } of positions) piece.setClass(key, faceNames[facelets[index]]);
    piece.setAllData({
      ...piece.getAllData(),
      colors: positions.map(({ index }) => colorNames[facelets[index]]),
    });
  }
}
export function applyAppearance(cube: RubiksCube3x3, appearance: Appearance) {
  const { frontColor, backColor, leftColor, rightColor, topColor, bottomColor } = appearance;
  cube.setAllColor({ frontColor, backColor, leftColor, rightColor, topColor, bottomColor });
  cube.setStyle('pieceRadius', (appearance.pieceRadiusPx * 240) / appearance.widthPx);
  cube.setAnimationMs(appearance.transitionMs);
  cube.setStyle('transition', appearance.transitionMs / 1000);
}

export class CubeSession {
  logical: LogicalCube;
  initialState: CubeState;
  moves: Move[] = [];
  appearance: Appearance;
  preset: string | null;
  documentId?: string;
  name = '';
  attemptRecorded = false;
  finished = false;
  devSolved = false;
  private celebrationPending = false;
  private freeMoves: string[] = [];
  private undoableMoves: string[] = [];
  private scramble: string[] | null = null;
  private startedAt: number | null = null;
  private pausedAt: number | null = null;
  private elapsedBase = 0;
  constructor(
    appearance: Appearance = DEFAULT_APPEARANCE,
    preset: string | null = null,
    readonly cubeType: CubeType = '3x3',
    readonly freeMode = false
  ) {
    this.appearance = { ...appearance };
    this.preset = preset;
    this.logical = logicalCube(cubeType);
    this.initialState = state(this.logical, cubeType);
  }

  static scrambled(appearance: Appearance, preset: string | null, cubeType: CubeType = '3x3') {
    const session = new CubeSession(appearance, preset, cubeType);

    do {
      session.scramble = makeScramble(Number(cubeType[0]), minimumScrambleMoves);
      session.logical = logicalCube(cubeType).move(session.scramble.join(' '));
    } while (session.logical.isSolved() || isTrivial(cubeType, session.logical.asString()));

    session.initialState = state(session.logical, cubeType);

    return session;
  }

  get usedAutoSolve() {
    return this.lastAutoSolve !== undefined;
  }

  get canUndo() {
    return !this.paused && (this.freeMode || !this.finished) && this.undoableMoves.length > 0;
  }

  get undoMove() {
    const previous = this.undoableMoves[this.undoableMoves.length - 1];
    return this.canUndo && previous ? inverseMove(previous) : undefined;
  }

  get scrambleMoves() {
    return this.scramble ? [...this.scramble] : [];
  }

  solutionMoves() {
    const history = this.freeMode ? this.freeMoves : this.moves.map(entry => entry.move);
    const reset = history.lastIndexOf(AUTO_SOLVE);
    const origin = reset < 0 ? this.scrambleMoves : [];
    return [...origin, ...history.slice(reset + 1)].reverse().map(inverseMove);
  }

  get hasRankedStart() {
    return (
      !this.freeMode &&
      (this.scramble?.length ?? 0) >= minimumScrambleMoves &&
      !isTrivial(this.cubeType, this.initialState.facelets)
    );
  }

  get lastAutoSolve() {
    for (let index = this.moves.length - 1; index >= 0; index -= 1) {
      const entry = this.moves[index];
      if (entry.move === AUTO_SOLVE) return entry;
    }

    return undefined;
  }

  get paused() {
    return this.pausedAt !== null;
  }

  get running() {
    return this.startedAt !== null && !this.paused;
  }

  togglePause() {
    if (this.freeMode || this.finished) return;

    const now = performance.now();
    if (this.pausedAt === null) {
      this.pausedAt = now;
      return;
    }

    if (this.startedAt !== null) this.startedAt += now - this.pausedAt;
    this.pausedAt = null;
  }

  elapsed() {
    return Math.min(
      2147483647,
      Math.floor(
        this.elapsedBase +
          (this.startedAt === null ? 0 : (this.pausedAt ?? performance.now()) - this.startedAt)
      )
    );
  }
  private recordAction(move: string) {
    if (this.moves.length >= 10000)
      throw new Error('Limite de movimentos atingido. / Move limit reached.');

    if (move === AUTO_SOLVE) this.pausedAt = performance.now();
    else this.startedAt ??= performance.now();
    this.moves.push({ move, atMs: this.elapsed() });
    this.attemptRecorded = false;
  }

  move(move: string, undo = false) {
    if (this.paused || (!this.freeMode && this.logical.isSolved())) return false;

    if (this.freeMode) {
      this.finished = false;
      this.logical.move(move);
      this.freeMoves.push(move);
      if (undo) this.undoableMoves.pop();
      else this.undoableMoves.push(move);
      if (this.logical.isSolved()) this.finish(0);
      return true;
    }

    this.recordAction(move);
    this.logical.move(move);
    if (undo) this.undoableMoves.pop();
    else this.undoableMoves.push(move);
    if (this.logical.isSolved() && !this.usedAutoSolve)
      this.finish(this.moves[this.moves.length - 1].atMs);
    return true;
  }

  private finish(elapsedMs = this.elapsed()) {
    this.elapsedBase = elapsedMs;
    this.startedAt = null;
    this.finished = true;
    this.celebrationPending = true;
  }

  takeCelebration() {
    const pending = this.celebrationPending;
    this.celebrationPending = false;
    return pending;
  }

  solveForTesting() {
    const scramble = this.scramble;
    if (
      !scramble ||
      !this.hasRankedStart ||
      this.paused ||
      this.logical.isSolved() ||
      this.usedAutoSolve
    )
      return false;

    const history = [...scramble, ...this.moves.map(entry => entry.move)];
    if (this.moves.length + history.length > 10000) {
      throw new Error('Limite de movimentos atingido. / Move limit reached.');
    }

    const elapsedMs = Math.max(1, this.elapsed());
    const inverse = history.reverse().map(inverseMove);
    this.moves.push(...inverse.map(move => ({ move, atMs: elapsedMs })));
    this.devSolved = true;
    this.logical = logicalCube(this.cubeType);
    this.finish(elapsedMs);
    return true;
  }

  autoSolve() {
    if (this.paused || this.logical.isSolved()) return;

    if (!this.freeMode) this.recordAction(AUTO_SOLVE);
    this.logical = logicalCube(this.cubeType);
    this.freeMoves = [];
    this.undoableMoves = [];
  }

  payload(cube: RubiksCube3x3, name: string): GamePayload {
    return {
      name,
      cubeType: this.cubeType,
      engineVersion: this.cubeType === '3x3' ? 'cubejs-1.3.2' : engineVersion,
      initialState: this.initialState,
      cubeState: state(this.logical, this.cubeType),
      scramble: this.scramble ? [...this.scramble] : null,
      moves: this.moves.map(entry => ({ ...entry })),
      elapsedMs: this.elapsed(),
      appearanceSnapshot: { ...this.appearance },
      preset: this.preset,
      viewRotationX: cube.getStyle('rotateX'),
      viewRotationY: cube.getStyle('rotateY'),
      viewRotationZ: cube.getStyle('rotateZ'),
      savedAt: new Date().toISOString(),
    };
  }
  static load(game: SavedGame) {
    const version = game.cubeType === '3x3' ? 'cubejs-1.3.2' : engineVersion;
    if (game.engineVersion !== version || game.initialState.version !== 1)
      throw new Error('Versão da partida incompatível. / Unsupported game version.');
    const session = new CubeSession(
      game.appearanceSnapshot,
      game.preset?.documentId ?? null,
      game.cubeType
    );
    const history = game.moves.map(entry => entry.move);
    const lastAutoSolve = history.lastIndexOf(AUTO_SOLVE);
    const replayStart = logicalCube(
      game.cubeType,
      lastAutoSolve < 0 ? game.initialState.facelets : undefined
    );
    session.logical = replayStart.move(history.slice(lastAutoSolve + 1).join(' '));
    if (session.logical.asString() !== game.cubeState.facelets)
      throw new Error('Partida inconsistente. / Inconsistent game.');
    session.initialState = game.initialState;
    session.scramble = game.scramble ? [...game.scramble] : null;
    session.moves = game.moves.map(entry => ({ ...entry }));
    session.undoableMoves = history.slice(lastAutoSolve + 1);
    session.elapsedBase = game.elapsedMs;
    session.finished = session.logical.isSolved() && !session.usedAutoSolve && history.length > 0;
    session.documentId = game.documentId;
    session.name = game.name;
    return session;
  }
}
