import type { Vector } from '@rubiks/cube-engine';
import type { Appearance } from './cubeTypes';

export function cubeRotation(appearance: Appearance, view: Vector) {
  return new DOMMatrix()
    .rotate(appearance.initialRotationX, 0, 0)
    .rotate(0, appearance.initialRotationY, 0)
    .rotate(0, 0, appearance.initialRotationZ)
    .rotate(view[0], 0, 0)
    .rotate(0, view[1], 0)
    .rotate(0, 0, view[2]);
}

export function projectVector(matrix: DOMMatrix, [x, y, z]: Vector) {
  return matrix.transformPoint(new DOMPoint(x, y, z, 0));
}
