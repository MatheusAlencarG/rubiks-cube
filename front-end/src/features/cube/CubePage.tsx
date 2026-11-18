import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { layers } from '@rubiks/cube-engine';
import type { Face, Vector } from '@rubiks/cube-engine';
import { useCube } from './state/CubeContext';
import { useAuth } from '../account/AuthProvider';
import { useCubeSession } from './state/CubeSessionContext';
import { PreferencesContext } from '../preferences/PreferencesContext';
import { ACTIONS, KeyboardAction, normalizeKey } from '../preferences/preferences';
import CubeControls from './components/CubeControls';
import CubeCelebration from './components/CubeCelebration';
import CubeHints, { faceActions } from './components/CubeHints';
import GridCubeView from './components/GridCubeView';
import CubeMoveMenu from './components/CubeMoveMenu';
import CubeSizeSelector from '../../shared/ui/CubeSizeSelector';
import { countManualMoves } from './model/CubeSession';
import { cubeRotation } from './model/cubeProjection';
import { dragMove } from './model/dragMove';

interface CubeDrag {
  id: number;
  x: number;
  y: number;
  face: Face;
  position: Vector;
}

export default function CubePage() {
  const { user } = useAuth();
  const { language, preferences } = useContext(PreferencesContext);
  const { keyboardBindings, hintsEnabled } = preferences.ui;
  const en = language.currentLanguage === 'en-us';
  const { session, busy, togglePause, selectCubeType, turnLayer, turnPreview, undoMove } =
    useCubeSession();
  const {
    rubiksCube3x3: { cube, functions },
  } = useCube();
  const stage = useRef<HTMLDivElement>(null);
  const moveMenu = useRef<HTMLDivElement>(null);
  const drag = useRef<CubeDrag>();
  const [layer, setLayer] = useState(1);
  const [menuVisible, setMenuVisible] = useState(true);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [menuHeight, setMenuHeight] = useState(0);
  const size = Number(session.cubeType[0]);
  const depth = Math.min(layer, layers(size));
  const hintInset = hintsEnabled && stageSize.width < 660 ? 64 : 0;
  const menuInset = menuHeight + 16;
  const displayWidth = Math.max(
    24,
    Math.min(
      session.appearance.widthPx,
      (stageSize.width - 100) / Math.sqrt(3),
      (stageSize.height - hintInset - menuInset - 88) / Math.sqrt(3)
    )
  );
  const view: Vector = [
    cube.getStyle('rotateX'),
    cube.getStyle('rotateY'),
    cube.getStyle('rotateZ'),
  ];

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setStageSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = moveMenu.current;
    if (!element) return;

    setMenuHeight(element.getBoundingClientRect().height);
    const observer = new ResizeObserver(([entry]) => setMenuHeight(entry.contentRect.height));
    observer.observe(element);
    return () => observer.disconnect();
  }, [menuVisible, size]);

  useEffect(() => {
    const handlers: Partial<Record<KeyboardAction, () => void>> = {
      viewLeft: () => functions.horizontalCubeMovement('left'),
      viewRight: () => functions.horizontalCubeMovement('right'),
      viewUp: () => functions.verticalCubeMovement('top'),
      viewDown: () => functions.verticalCubeMovement('bottom'),
      pause: togglePause,
    };
    function handleShortcut(event: KeyboardEvent) {
      if (shouldIgnoreShortcut(event)) return;
      const action = ACTIONS.find(item => keyboardBindings[item] === normalizeKey(event.key));
      if (!action) return;
      event.preventDefault();
      const face = (Object.keys(faceActions) as Face[]).find(face => faceActions[face] === action);
      if (face) turnLayer(face, depth, event.shiftKey);
      else handlers[action]?.();
    }
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [keyboardBindings, depth, functions, togglePause, turnLayer]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || busy) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, select, aside')) return;
    const face = target.closest<HTMLElement>('[data-cube-face]')?.dataset.cubeFace as
      Face | undefined;
    const coordinates = target.closest<HTMLElement>('[data-cube-position]')?.dataset.cubePosition;
    if (!face || !coordinates) return;

    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      face,
      position: coordinates.split(',').map(Number) as unknown as Vector,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.hypot(dx, dy) < 24) return;

    const move = dragMove(
      size,
      gesture.face,
      gesture.position,
      dx,
      dy,
      cubeRotation(session.appearance, view)
    );
    turnLayer(move.face, move.depth, move.inverse);
    drag.current = undefined;
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    drag.current = undefined;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const base = session.appearance;
  const scale = displayWidth / 240;
  const transform = [
    'translate(-50%, -50%)',
    `rotateX(${base.initialRotationX}deg) rotateY(${base.initialRotationY}deg) rotateZ(${base.initialRotationZ}deg)`,
    `rotateX(${view[0]}deg) rotateY(${view[1]}deg) rotateZ(${view[2]}deg)`,
  ].join(' ');

  return (
    <div className="box-border flex min-h-0 w-full flex-1 flex-col pb-2" data-cube-gameplay>
      <div className="shrink-0">
        <CubeControls key={`${user?.id ?? 'guest'}-${session.cubeType}`} />
      </div>
      <div
        ref={stage}
        data-cube-stage
        aria-busy={busy}
        data-turn-preview={turnPreview?.move}
        className="relative isolate min-h-0 w-full flex-1 select-none"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={() => {
          drag.current = undefined;
        }}
      >
        <div
          className="rubicksCubeContainer absolute inset-0 z-0 touch-none [transform-style:preserve-3d]"
          style={{
            top: hintInset,
            bottom: menuInset,
            transform: `scale3d(${scale}, ${scale}, ${scale})`,
          }}
        >
          <div
            className="cube absolute left-1/2 top-1/2 h-[240px] w-[240px] transition-transform ease-in-out [transform-style:preserve-3d] motion-reduce:transition-none"
            style={{ transform, transitionDuration: `${base.transitionMs}ms` }}
          >
            <GridCubeView
              size={size}
              facelets={session.logical.asString()}
              appearance={base}
              preview={turnPreview}
            />
          </div>
        </div>
        {hintsEnabled && (
          <CubeHints
            session={session}
            bindings={keyboardBindings}
            view={view}
            displayWidth={displayWidth}
            insetTop={hintInset}
            insetBottom={menuInset}
            en={en}
          />
        )}
        {!session.freeMode && (
          <p
            aria-hidden="true"
            data-move-counter
            className="absolute left-2 z-[2] m-0 flex items-baseline gap-1.5 rounded-lg border border-solid border-detail bg-canvas px-2 py-1 text-xs text-on-canvas sm:left-4 sm:px-3"
            style={{ bottom: menuInset + 8 }}
          >
            <strong className="text-xl tabular-nums text-accent">
              {countManualMoves(session.moves)}
            </strong>
            {en ? 'moves' : 'movimentos'}
          </p>
        )}
        <div
          className="absolute right-2 z-[2] sm:right-4"
          style={{ bottom: menuInset + 8 }}
          data-cube-controls
        >
          <CubeSizeSelector
            value={session.cubeType}
            label={en ? 'Cube size' : 'Tamanho do cubo'}
            disabled={busy}
            onChange={type => {
              selectCubeType(type);
              setLayer(1);
            }}
          />
        </div>
        <div
          className="pointer-events-none absolute inset-x-2 bottom-2 z-[3] flex justify-center"
          data-cube-controls
        >
          <div ref={moveMenu} className="pointer-events-auto w-full max-w-md">
            <CubeMoveMenu
              session={session}
              depth={depth}
              setDepth={setLayer}
              onTurn={turnLayer}
              onUndo={undoMove}
              busy={busy}
              visible={menuVisible}
              onToggle={() => setMenuVisible(value => !value)}
              bindings={keyboardBindings}
              en={en}
            />
          </div>
        </div>
      </div>
      <CubeCelebration stage={stage} session={session} busy={busy} />
    </div>
  );
}

function shouldIgnoreShortcut(event: KeyboardEvent) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return true;
  if (document.querySelector('[data-app-modal-open]')) return true;
  const { target } = event;
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('[data-cube-layer]')) return event.key.startsWith('Arrow');
  if (target.isContentEditable || target.closest('input, textarea, select, summary')) return true;
  return Boolean(target.closest('button') && !target.closest('[data-cube-controls]'));
}
