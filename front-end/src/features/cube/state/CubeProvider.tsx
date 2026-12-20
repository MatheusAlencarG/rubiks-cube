import React, {
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CubeContext, CubeFunctions } from './CubeContext';
import { createRubiksCube3x3 } from '../model/createRubiksCube3x3';
import {
  CubeSession,
  applyAppearance,
  DEFAULT_APPEARANCE,
  restoreVisual,
  SOLVED,
} from '../model/CubeSession';
import { CubeSessionContext, isLocalCubeTest, NewGameOptions } from './CubeSessionContext';
import { PreferencesContext } from '../../preferences/PreferencesContext';
import { useAuth } from '../../account/AuthProvider';
import type { SavedGame } from '../model/cubeTypes';
import type { CubeType, Face } from '@rubiks/cube-engine';
import { GridCube, solvedFacelets } from '@rubiks/cube-engine';

function bundle(session = new CubeSession()) {
  const cube = createRubiksCube3x3();
  applyAppearance(cube, session.appearance);
  if (session.cubeType === '3x3') restoreVisual(cube, session.logical.asString());
  return { cube, session };
}
export default function CubeProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState(bundle);
  const latest = useRef(current);
  const [, render] = useState(0);
  const busy = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [error, setError] = useState<{ message: string }>();
  const [pauseBlockCount, setPauseBlockCount] = useState(0);
  const [turnPreview, setTurnPreview] = useState<{
    facelets: string;
    move: string;
    durationMs?: number;
    step?: number;
  }>();
  const previousGame = useRef<{ game: ReturnType<typeof bundle>; resume: boolean }>();
  const { user } = useAuth();
  const { settings } = useContext(PreferencesContext).preferences;
  const activePreset = settings?.activePreset;
  const refresh = useCallback(() => render(value => value + 1), []);
  const activate = useCallback((next: ReturnType<typeof bundle>) => {
    latest.current = next;
    busy.current = false;
    setIsBusy(false);
    clearTimeout(timer.current);
    setError(undefined);
    setPauseBlockCount(0);
    setTurnPreview(undefined);
    setCurrent(next);
  }, []);
  const replace = useCallback((session: CubeSession) => activate(bundle(session)), [activate]);

  function animateSequence(start: string, moves: string[], session: CubeSession) {
    const size = Number(session.cubeType[0]);
    const logical = new GridCube(size, start);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const durationMs = reducedMotion ? 0 : Math.min(250, session.appearance.transitionMs);
    if (!moves.length || !durationMs) return;

    busy.current = true;
    setIsBusy(true);
    let step = 0;
    function next() {
      if (latest.current.session !== session) return;

      const move = moves[step];
      if (!move) {
        setTurnPreview(undefined);
        busy.current = false;
        setIsBusy(false);
        refresh();
        return;
      }

      setTurnPreview({ facelets: logical.asString(), move, durationMs, step });
      logical.move(move);
      step++;
      timer.current = setTimeout(next, durationMs);
    }

    next();
  }

  const matchingPreset = activePreset?.cubeType === current.session.cubeType ? activePreset : null;
  function newGame({
    appearance = matchingPreset?.appearance ?? DEFAULT_APPEARANCE,
    preset = matchingPreset?.documentId ?? null,
    scramble = false,
  }: NewGameOptions = {}) {
    const session = latest.current.session;
    if (busy.current || session.freeMode || (!scramble && session.paused)) return;

    const next = scramble
      ? CubeSession.scrambled(appearance, preset, session.cubeType)
      : new CubeSession(appearance, preset, session.cubeType);
    replace(next);
    if (scramble) {
      animateSequence(solvedFacelets(Number(next.cubeType[0])), next.scrambleMoves, next);
    }
  }

  function selectCubeType(type: CubeType, { interruptAnimation = false } = {}) {
    const { session } = latest.current;
    if ((!interruptAnimation && busy.current) || session.cubeType === type) return;

    const preset = activePreset?.cubeType === type ? activePreset : null;
    replace(
      new CubeSession(preset?.appearance, preset?.documentId ?? null, type, session.freeMode)
    );
  }

  function toggleFreeMode() {
    if (busy.current) return;

    const game = latest.current;
    const { session } = game;
    if (session.freeMode && previousGame.current) {
      const { game: previous, resume } = previousGame.current;
      previousGame.current = undefined;
      if (resume) previous.session.togglePause();
      activate(previous);
      return;
    }

    previousGame.current = { game, resume: session.running };
    if (session.running) session.togglePause();
    replace(new CubeSession(session.appearance, null, session.cubeType, true));
  }

  const blockedByPause = useCallback(() => {
    if (!latest.current.session.paused) return false;

    setPauseBlockCount(count => count + 1);
    return true;
  }, []);

  async function solveCube() {
    if (busy.current || blockedByPause()) return;

    const { cube, session } = latest.current;
    if (session.logical.isSolved()) return;

    try {
      const start = session.logical.asString();
      let moves = session.solutionMoves();
      const replay = new GridCube(Number(session.cubeType[0]), start).move(moves.join(' '));
      if (!replay.isSolved()) {
        if (session.cubeType !== '3x3') throw new Error('Histórico da partida inconsistente.');

        busy.current = true;
        setIsBusy(true);
        const { default: Solver } = await import('cubejs');
        if (latest.current.session !== session) return;
        Solver.initSolver();
        moves = Solver.fromString(start).solve().split(/\s+/).filter(Boolean);
        busy.current = false;
        setIsBusy(false);
      }
      session.autoSolve();
      if (session.cubeType === '3x3') restoreVisual(cube, session.logical.asString());
      setError(undefined);
      refresh();
      animateSequence(start, moves, session);
    } catch (failure) {
      if (latest.current.session !== session) return;
      busy.current = false;
      setIsBusy(false);
      setError({ message: (failure as Error).message });
    }
  }

  function solveCubeForTesting() {
    if (!isLocalCubeTest() || busy.current) return false;

    const { cube, session } = latest.current;
    try {
      if (!session.solveForTesting()) return false;
      if (session.cubeType === '3x3') restoreVisual(cube, session.logical.asString());
      setError(undefined);
      refresh();
      return true;
    } catch (failure) {
      setError({ message: (failure as Error).message });
      return false;
    }
  }

  const togglePause = useCallback(() => {
    if (busy.current) return;

    latest.current.session.togglePause();
    setPauseBlockCount(0);
    refresh();
  }, [refresh]);

  function loadGame(game: SavedGame) {
    if (busy.current || latest.current.session.paused || latest.current.session.freeMode) return;
    replace(CubeSession.load(game));
    latest.current.cube.setStyle('rotateX', game.viewRotationX);
    latest.current.cube.setStyle('rotateY', game.viewRotationY);
    latest.current.cube.setStyle('rotateZ', game.viewRotationZ);
  }
  // Switching accounts starts a separate session; never carry another user's game forward.
  useEffect(() => {
    previousGame.current = undefined;
    replace(new CubeSession());
  }, [user?.id, replace]);
  useEffect(() => {
    if (
      !busy.current &&
      !latest.current.session.freeMode &&
      latest.current.session.cubeType === '3x3' &&
      !latest.current.session.paused &&
      latest.current.session.initialState.facelets === SOLVED &&
      latest.current.session.moves.length === 0 &&
      !latest.current.session.documentId
    ) {
      const preset = activePreset?.cubeType === '3x3' ? activePreset : null;
      const appearance = preset?.appearance ?? DEFAULT_APPEARANCE;
      const session = latest.current.session;
      const sameAppearance = (
        Object.keys(DEFAULT_APPEARANCE) as (keyof typeof DEFAULT_APPEARANCE)[]
      ).every(key => appearance[key] === session.appearance[key]);
      if (session.preset !== (preset?.documentId ?? null) || !sameAppearance)
        replace(new CubeSession(appearance, preset?.documentId ?? null));
    }
  }, [activePreset, replace]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const turn = useCallback(
    (command: string, undo = false) => {
      if (busy.current || blockedByPause()) return;
      const { cube, session } = latest.current;
      const facelets = session.logical.asString();
      try {
        if (!session.move(command, undo)) return;
      } catch (failure) {
        setError({ message: (failure as Error).message });
        return;
      }
      busy.current = true;
      setIsBusy(true);
      if (session.cubeType === '3x3') restoreVisual(cube, session.logical.asString());
      if (
        session.appearance.transitionMs &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        setTurnPreview({ facelets, move: command });
      refresh();
      timer.current = setTimeout(() => {
        busy.current = false;
        setIsBusy(false);
        setTurnPreview(undefined);
        refresh();
      }, session.appearance.transitionMs);
    },
    [blockedByPause, refresh]
  );
  const turnLayer = useCallback(
    (face: Face, depth: number, inverse: boolean) => {
      turn((depth > 1 ? String(depth) : '') + face + (inverse ? "'" : ''));
    },
    [turn]
  );
  const undoMove = useCallback(() => {
    const move = latest.current.session.undoMove;
    if (move) turn(move, true);
  }, [turn]);

  const functions = useMemo<CubeFunctions>(
    () => ({
      horizontalCubeMovement: direction => {
        if (busy.current || blockedByPause()) return;
        latest.current.cube.horizontalCubeMovement(direction);
        refresh();
      },
      verticalCubeMovement: direction => {
        if (busy.current || blockedByPause()) return;
        latest.current.cube.verticalCubeMovement(direction);
        refresh();
      },
      frontPiecesMovement: direction => turn('F' + (direction ? "'" : '')),
      backPiecesMovement: direction => turn('B' + (direction ? "'" : '')),
      leftPiecesMovement: direction => turn('L' + (direction ? "'" : '')),
      rightPiecesMovement: direction => turn('R' + (direction ? "'" : '')),
      topPiecesMovement: direction => turn('U' + (direction ? "'" : '')),
      bottomPiecesMovement: direction => turn('D' + (direction ? "'" : '')),
    }),
    [blockedByPause, turn, refresh]
  );
  return (
    <CubeSessionContext.Provider
      value={{
        session: current.session,
        busy: isBusy,
        error,
        pauseBlockCount,
        newGame,
        solveCube,
        solveCubeForTesting,
        togglePause,
        loadGame,
        refresh,
        selectCubeType,
        toggleFreeMode,
        turnLayer,
        turnPreview,
        undoMove,
      }}
    >
      <CubeContext.Provider
        value={{
          rubiksCube3x3: {
            cube: current.cube,
            functions,
          },
        }}
      >
        {children}
      </CubeContext.Provider>
    </CubeSessionContext.Provider>
  );
}
