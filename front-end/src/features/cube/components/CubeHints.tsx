import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Lightbulb, RotateCw } from 'lucide-react';
import { faceLayout } from '@rubiks/cube-engine';
import type { Face, Vector } from '@rubiks/cube-engine';
import { actionLabel, displayKey } from '../../preferences/preferences';
import type { KeyboardAction, KeyboardBindings } from '../../preferences/preferences';
import type { CubeSession } from '../model/CubeSession';
import { compactButtonClass } from '../../../shared/ui/controlStyles';
import { cubeRotation, projectVector } from '../model/cubeProjection';
import type { Appearance } from '../model/cubeTypes';

export const faceActions = {
  F: 'front',
  L: 'left',
  B: 'back',
  R: 'right',
  U: 'top',
  D: 'bottom',
} as const satisfies Record<Face, KeyboardAction>;

const standardSteps = [
  ['Cruz branca', 'White cross'],
  ['Primeira camada', 'First layer'],
  ['Segunda camada', 'Second layer'],
  ['Cruz amarela', 'Yellow cross'],
  ['Face amarela', 'Yellow face'],
  ['Quinas', 'Corners'],
  ['Meios', 'Edges'],
];
const reductionSteps = [
  ['Montar os centros', 'Build the centers'],
  ['Agrupar as arestas', 'Pair the edges'],
  ['Resolver o cubo reduzido', 'Solve the reduced cube'],
  ...standardSteps.slice(3),
];

function getStep(facelets: string) {
  const faces = 'URFDLB';
  const sides = Array.from('RFLB');
  const color = (face: string, index: number) => facelets[faces.indexOf(face) * 9 + index];
  const matches = (face: string, indexes: number[]) =>
    indexes.every(index => color(face, index) === face);
  const sideMatches = (indexes: number[]) => sides.every(face => matches(face, indexes));

  if (!matches('D', [1, 3, 5, 7]) || !sideMatches([7])) return 0;
  if (!matches('D', [0, 2, 6, 8]) || !sideMatches([6, 8])) return 1;
  if (!sideMatches([3, 5])) return 2;
  if (!matches('U', [1, 3, 5, 7])) return 3;
  if (!matches('U', [0, 2, 6, 8])) return 4;
  return sideMatches([0, 2]) ? 6 : 5;
}

function reductionStep(size: number, facelets: string) {
  const area = size * size;
  const planes = Array.from({ length: 6 }, (_, face) =>
    facelets.slice(face * area, (face + 1) * area)
  );
  const inner = Array.from({ length: size - 2 }, (_, index) => index + 1);
  const uniform = (values: string[]) => values.every(value => value === values[0]);
  if (
    planes.some(plane => !uniform(inner.flatMap(row => inner.map(col => plane[row * size + col]))))
  ) {
    return 0;
  }
  if (
    planes.some(plane =>
      [
        inner.map(col => plane[col]),
        inner.map(col => plane[(size - 1) * size + col]),
        inner.map(row => plane[row * size]),
        inner.map(row => plane[row * size + size - 1]),
      ].some(edge => !uniform(edge))
    )
  ) {
    return 1;
  }
  if (planes.every(plane => uniform(plane.split('')))) return 2;

  // After reduction, each center block and paired edge can be represented by
  // a single sticker. The first three layer steps share page 3; the remaining
  // tutorial pages correspond to the same stage numbers as the 3x3 guide.
  const indexes = [0, 1, size - 1];
  const reduced = planes
    .map(plane =>
      indexes.flatMap(row => indexes.map(column => plane[row * size + column])).join('')
    )
    .join('');
  return Math.max(2, getStep(reduced));
}

function hintPositions(appearance: Appearance, view: Vector, width: number) {
  const matrix = cubeRotation(appearance, view);
  const halfWidth = width / 2;
  const corners = [-1, 1].flatMap(x =>
    [-1, 1].flatMap(y =>
      [-1, 1].map(z => projectVector(matrix, [x * halfWidth, y * halfWidth, z * halfWidth]))
    )
  );

  return (Object.keys(faceActions) as Face[]).map((face, index) => {
    const normal = projectVector(matrix, faceLayout[face].normal);
    const projectedY = Math.abs(normal.x) > 0.2 ? -Math.abs(normal.y) : normal.y;
    const length = Math.hypot(normal.x, projectedY);
    const directionX = length > 0.12 ? normal.x / length : Math.cos((index * Math.PI) / 3);
    const directionY = length > 0.12 ? projectedY / length : Math.sin((index * Math.PI) / 3);
    const distance =
      Math.max(...corners.map(point => point.x * directionX + point.y * directionY)) + 25;
    // Ease a marker outside the silhouette as its face turns away from the viewer.
    const hiddenAmount = Math.max(0, Math.min(1, (0.2 - normal.z) / 0.4));
    const x = normal.x * halfWidth;
    const y = normal.y * halfWidth;
    return {
      face,
      hidden: normal.z <= 0.12,
      x: x + (directionX * distance - x) * hiddenAmount,
      y: y + (directionY * distance - y) * hiddenAmount,
    };
  });
}

export default function CubeHints({
  session,
  view,
  bindings,
  en,
  displayWidth,
  insetTop,
  insetBottom,
}: {
  session: CubeSession;
  view: Vector;
  bindings: KeyboardBindings;
  en: boolean;
  displayWidth: number;
  insetTop: number;
  insetBottom: number;
}) {
  const { appearance, cubeType } = session;
  const markers = useRef<HTMLDivElement>(null);
  const previousView = useRef(view);
  const animations = useRef<Animation[]>([]);
  const [viewX, viewY, viewZ] = view;

  useLayoutEffect(() => {
    const previous = previousView.current;
    const next: Vector = [viewX, viewY, viewZ];
    previousView.current = next;
    const changed = next.some((value, index) => value !== previous[index]);
    if (!changed || !markers.current) return;

    const elements = Array.from(markers.current.querySelectorAll<HTMLElement>('[data-hint-face]'));
    const starts = elements.map((element, index) =>
      animations.current[index]?.playState === 'running'
        ? { left: getComputedStyle(element).left, top: getComputedStyle(element).top }
        : null
    );
    animations.current.forEach(animation => animation.cancel());
    animations.current = [];
    if (!appearance.transitionMs || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      return;

    const frames = Array.from({ length: 31 }, (_, index) => {
      const progress = index / 30;
      const rotation = next.map(
        (value, axis) => previous[axis] + (value - previous[axis]) * progress
      ) as unknown as Vector;
      return hintPositions(appearance, rotation, displayWidth);
    });
    animations.current = elements.map((element, index) =>
      element.animate(
        frames.map((frame, step) =>
          step === 0 && starts[index]
            ? starts[index]!
            : {
                left: `calc(50% + ${frame[index].x}px)`,
                top: `calc(50% + ${(insetTop - insetBottom) / 2 + frame[index].y}px)`,
              }
        ),
        { duration: appearance.transitionMs, easing: 'ease-in-out' }
      )
    );
  }, [viewX, viewY, viewZ, appearance, displayWidth, insetTop, insetBottom]);

  useLayoutEffect(() => () => animations.current.forEach(animation => animation.cancel()), []);
  const size = Number(cubeType[0]);
  const facelets = session.logical.asString();
  const solved = session.logical.isSolved();
  const step = size === 3 ? getStep(facelets) : reductionStep(size, facelets);
  const stepName = solved
    ? en
      ? 'Cube solved'
      : 'Cubo resolvido'
    : (size === 3 ? standardSteps : reductionSteps)[step][en ? 1 : 0];
  const tutorial = `/tutorial/step/${step + 1}${size === 3 ? '' : `?cube=${cubeType}`}`;
  const markerSize = Math.max(16, Math.min(32, displayWidth / 4));

  return (
    <>
      <div ref={markers} className="pointer-events-none absolute inset-0 z-[1]" aria-hidden="true">
        {hintPositions(appearance, view, displayWidth).map(
          ({ face, hidden, x: markerX, y: markerY }) => {
            const action = faceActions[face];

            return (
              <span
                key={face}
                className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-solid bg-canvas font-bold text-on-canvas ${hidden ? 'border-dashed border-detail' : 'border-accent'}`}
                title={actionLabel(action, en)}
                data-hint-face={face}
                data-hidden-face={hidden}
                style={{
                  left: `calc(50% + ${markerX}px)`,
                  top: `calc(50% + ${(insetTop - insetBottom) / 2 + markerY}px)`,
                  width: markerSize,
                  height: markerSize,
                  fontSize: Math.max(9, markerSize * 0.375),
                }}
              >
                <RotateCw className="absolute h-[90%] w-[90%] text-accent opacity-60 motion-safe:animate-[spin_5s_linear_infinite]" />
                <kbd className="relative">{displayKey(bindings[action])}</kbd>
              </span>
            );
          }
        )}
      </div>
      <aside
        aria-label={en ? 'Cube hint' : 'Dica do cubo'}
        className="absolute right-2 top-12 z-[2] box-border flex max-w-[calc(100%-1rem)] flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-lg border border-solid border-detail bg-canvas p-2 text-xs text-on-canvas sm:right-4 sm:top-2"
      >
        <p className="m-0 flex items-center gap-1 font-semibold text-accent">
          <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" />
          {en ? `Step ${step + 1}` : `Passo ${step + 1}`}
        </p>
        <p className="m-0" aria-live="polite">
          {stepName}
        </p>
        <Link className={`${compactButtonClass} inline-block no-underline`} to={tutorial}>
          {en ? 'Open tutorial' : 'Abrir tutorial'}
        </Link>
      </aside>
    </>
  );
}
