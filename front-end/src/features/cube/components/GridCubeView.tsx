import { useLayoutEffect, useRef } from 'react';
import { faceLayout, geometry, parseTurn } from '@rubiks/cube-engine';
import type { Face, Vector } from '@rubiks/cube-engine';
import type { Appearance } from '../model/cubeTypes';

export const appearanceKeys = {
  U: 'topColor',
  R: 'rightColor',
  F: 'frontColor',
  D: 'bottomColor',
  L: 'leftColor',
  B: 'backColor',
} as const;

const orientations: Record<Face, string> = {
  U: 'rotateX(90deg)',
  R: 'rotateY(90deg)',
  F: '',
  D: 'rotateX(-90deg)',
  L: 'rotateY(-90deg)',
  B: 'rotateY(180deg)',
};

interface Cubelet {
  position: Vector;
  stickers: Partial<Record<Face, Face>>;
}

function cubelets(size: number, facelets: string) {
  const pieces = new Map<string, Cubelet>();
  geometry(size).stickers.forEach(({ position, face }, index) => {
    const key = position.join(',');
    const piece = pieces.get(key) ?? { position, stickers: {} };
    piece.stickers[face] = facelets[index] as Face;
    pieces.set(key, piece);
  });
  return Array.from(pieces.values());
}

export default function GridCubeView({
  size,
  facelets,
  appearance,
  preview,
}: {
  size: number;
  facelets: string;
  appearance: Appearance;
  preview?: { facelets: string; move: string; durationMs?: number; step?: number };
}) {
  const turning = useRef<HTMLDivElement>(null);
  const turn = preview && parseTurn(size, preview.move);
  const axis = turn?.axis;
  const angle = turn?.angle;
  useLayoutEffect(() => {
    if (axis === undefined || angle === undefined || !turning.current?.animate) return;

    const animation = turning.current.animate(
      [{ transform: 'none' }, { transform: `rotate${'XYZ'[axis]}(${angle}deg)` }],
      {
        duration: preview?.durationMs ?? appearance.transitionMs,
        fill: 'forwards',
        easing: 'ease-in-out',
      }
    );
    return () => animation.cancel();
  }, [axis, angle, preview, appearance.transitionMs]);

  const pieces = cubelets(size, preview?.facelets ?? facelets);
  const isTurning = (piece: Cubelet) => turn && piece.position[turn.axis] === turn.slice;
  const width = 240 / size;
  const offset = (240 - width) / 2;
  const radius = Math.min(
    width / 3,
    (appearance.pieceRadiusPx * 720) / (appearance.widthPx * size)
  );

  function renderCubelet({ position, stickers }: Cubelet) {
    const [x, y, z] = position.map(value => (value * width) / 2);
    return (
      <div
        key={position.join(',')}
        className="pieceContainer absolute left-0 top-0 [transform-style:preserve-3d]"
        style={{
          width,
          height: width,
          transform: `translate3d(${offset + x}px,${offset + y}px,${z}px)`,
        }}
        data-cube-position={position.join(',')}
        data-firstcolor={Object.values(stickers)[0] ?? ''}
        data-secondcolor={Object.values(stickers)[1] ?? ''}
        data-thirdcolor={Object.values(stickers)[2] ?? ''}
      >
        {(Object.keys(faceLayout) as Face[]).map(face => {
          const sticker = stickers[face];
          return (
            <div
              key={face}
              className={`pieceFace absolute inset-0 box-border border border-solid border-black bg-black ${sticker ? { F: 'front', B: 'back', L: 'left', R: 'right', U: 'top', D: 'bottom' }[sticker] : 'none'}`}
              data-sticker={sticker}
              data-cube-face={sticker ? face : undefined}
              style={{
                backgroundColor: sticker && appearance[appearanceKeys[sticker]],
                borderRadius: radius,
                transform: `${orientations[face]} translateZ(${width / 2}px)`,
              }}
            />
          );
        })}
      </div>
    );
  }

  return (
    <>
      {pieces.filter(piece => !isTurning(piece)).map(renderCubelet)}
      {turn && (
        <div ref={turning} className="absolute inset-0 [transform-style:preserve-3d]">
          {pieces.filter(isTurning).map(renderCubelet)}
        </div>
      )}
    </>
  );
}
