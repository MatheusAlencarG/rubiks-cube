import { faceLayout, layers, parseTurn } from '@rubiks/cube-engine';
import type { Face, Vector } from '@rubiks/cube-engine';
import { projectVector } from './cubeProjection';

export function dragMove(
  size: number,
  face: Face,
  position: Vector,
  dx: number,
  dy: number,
  matrix: DOMMatrix
) {
  const normal = faceLayout[face].normal;
  let best: { face: Face; depth: number; inverse: boolean; score: number } | undefined;
  for (const candidate of Object.keys(faceLayout) as Face[]) {
    const vector = faceLayout[candidate].normal;
    const axis = vector.findIndex(Boolean);
    if (normal[axis]) continue;
    const distance = Math.abs(position[axis]);
    const depth = (size - 1 - distance) / 2 + 1;
    if (vector[axis] * position[axis] < 0 || depth > layers(size)) continue;
    const turn = parseTurn(size, (depth > 1 ? String(depth) : '') + candidate);
    const [x, y, z] = position;
    const tangent: Vector = axis === 0 ? [0, -z, y] : axis === 1 ? [z, 0, -x] : [-y, x, 0];
    const projected = projectVector(matrix, tangent);
    const length = Math.hypot(projected.x, projected.y);
    if (!length) continue;
    const dot = (projected.x * dx + projected.y * dy) / length;
    const score = Math.abs(dot);
    if (!best || score > best.score) {
      best = { face: candidate, depth, inverse: dot * turn.angle < 0, score };
    }
  }

  return best ?? { face, depth: 1, inverse: dx + dy < 0 };
}
