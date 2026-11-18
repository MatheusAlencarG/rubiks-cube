const faces = "URFDLB";
const cubeTypes = ["3x3", "4x4", "5x5"];
const variants = ["", "'", "2"];
const engineVersion = "grid-cube-1";

// Axes follow CSS 3D coordinates (right, down, toward the viewer).
const faceLayout = {
  U: { normal: [0, -1, 0], row: [0, 0, 1], column: [1, 0, 0] },
  R: { normal: [1, 0, 0], row: [0, 1, 0], column: [0, 0, -1] },
  F: { normal: [0, 0, 1], row: [0, 1, 0], column: [1, 0, 0] },
  D: { normal: [0, 1, 0], row: [0, 0, -1], column: [1, 0, 0] },
  L: { normal: [-1, 0, 0], row: [0, 1, 0], column: [0, 0, 1] },
  B: { normal: [0, 0, -1], row: [0, 1, 0], column: [-1, 0, 0] },
};
const geometryCache = new Map();
const turnsCache = new Map();

function layers(size) {
  return size === 3 ? 1 : Math.ceil(size / 2);
}

function availableTurns(size) {
  return Array.from({ length: layers(size) }, (_, depth) =>
    [...faces].map((face) => (depth ? depth + 1 : "") + face),
  ).flat();
}

function inverseMove(move) {
  return move.endsWith("2")
    ? move
    : move.endsWith("'")
      ? move.slice(0, -1)
      : move + "'";
}

function parseTurn(size, move) {
  const match = /^([23])?([URFDLB])(['2])?$/.exec(move);
  if (!match || Number(match[1] || 1) > layers(size))
    throw new Error("Invalid cube move.");

  const [, depth = "1", face, suffix] = match;
  const normal = faceLayout[face].normal;
  const axis = normal.findIndex(Boolean);
  const direction = normal[axis];

  return {
    axis,
    slice: direction * (size - 1 - 2 * (Number(depth) - 1)),
    angle: direction * (suffix === "'" ? -90 : suffix === "2" ? 180 : 90),
  };
}

function geometry(size) {
  if (geometryCache.has(size)) return geometryCache.get(size);

  const edge = size - 1;
  const stickers = [...faces].flatMap((face) => {
    const { normal, row, column } = faceLayout[face];
    return Array.from({ length: size * size }, (_, index) => {
      const y = 2 * Math.floor(index / size) - edge;
      const x = 2 * (index % size) - edge;
      const position = normal.map(
        (value, axis) => value * edge + row[axis] * y + column[axis] * x,
      );
      return { face, normal, position };
    });
  });
  const indexes = new Map(
    stickers.map(({ position, normal }, index) => [
      key(position, normal),
      index,
    ]),
  );
  const result = { stickers, indexes };
  geometryCache.set(size, result);
  return result;
}

function key(position, normal) {
  return position.join(",") + ":" + normal.join(",");
}

function rotate(vector, axis, angle) {
  const [x, y, z] = vector;
  const sign = Math.sign(angle);
  if (Math.abs(angle) === 180)
    return vector.map((value, index) => (index === axis ? value : -value));
  if (axis === 0) return [x, -sign * z, sign * y];
  if (axis === 1) return [sign * z, y, -sign * x];
  return [-sign * y, sign * x, z];
}

function permutation(size, move) {
  const cacheKey = size + ":" + move;
  if (turnsCache.has(cacheKey)) return turnsCache.get(cacheKey);

  const { axis, slice, angle } = parseTurn(size, move);
  const { stickers, indexes } = geometry(size);
  const result = stickers.map(({ position, normal }, index) =>
    position[axis] === slice
      ? indexes.get(
          key(rotate(position, axis, angle), rotate(normal, axis, angle)),
        )
      : index,
  );
  turnsCache.set(cacheKey, result);
  return result;
}

function solvedFacelets(size) {
  return [...faces].map((face) => face.repeat(size * size)).join("");
}

class GridCube {
  constructor(size, facelets = solvedFacelets(size)) {
    if (![3, 4, 5].includes(size) || facelets.length !== 6 * size * size) {
      throw new Error("Invalid cube state.");
    }
    this.size = size;
    this.facelets = facelets;
  }

  asString() {
    return this.facelets;
  }

  isSolved() {
    const area = this.size * this.size;
    return [...faces].every((_, face) => {
      const start = face * area;
      return (
        this.facelets.slice(start, start + area) ===
        this.facelets[start].repeat(area)
      );
    });
  }

  move(sequence) {
    for (const move of sequence.trim().split(/\s+/).filter(Boolean)) {
      const previous = this.facelets;
      const next = new Array(previous.length);
      permutation(this.size, move).forEach((destination, index) => {
        next[destination] = previous[index];
      });
      this.facelets = next.join("");
    }
    return this;
  }
}

function trivialStarts(size) {
  return [
    solvedFacelets(size),
    ...availableTurns(size).flatMap((face) =>
      variants.map((turn) => new GridCube(size).move(face + turn).asString()),
    ),
  ];
}

function makeScramble(size, length = 20, random = Math.random) {
  const turns = availableTurns(size);
  let previousFace = "";
  return Array.from({ length }, () => {
    const choices = turns.filter((turn) => turn.slice(-1) !== previousFace);
    const turn = choices[Math.floor(random() * choices.length)];
    previousFace = turn.slice(-1);
    return turn + variants[Math.floor(random() * variants.length)];
  });
}

module.exports = {
  GridCube,
  cubeTypes,
  engineVersion,
  faceLayout,
  geometry,
  inverseMove,
  makeScramble,
  parseTurn,
  solvedFacelets,
  trivialStarts,
  layers,
};
