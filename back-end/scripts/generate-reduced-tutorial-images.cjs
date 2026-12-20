const path = require('node:path');
const sharp = require('sharp');
const { GridCube, inverseMove } = require('@rubiks/cube-engine');

const imageDirectory = path.resolve(__dirname, '../../front-end/public/images');

const colors = {
  X: '#bcbcbc',
  W: '#ffffff',
  Y: '#eaf900',
  R: '#f72b2b',
  G: '#16be39',
  B: '#246cf1',
  O: '#ff9b24',
};

// Each pattern describes the visible groups of the reduced cube. The middle
// row and column expand into two (4x4) or three (5x5) actual stickers.
const patterns = {
  'white-cross-yellow-center': { U: ['XWX', 'WYW', 'XWX'] },
  'white-cross-center-alignment': {
    U: ['XWX', 'WYW', 'XWX'],
    F: ['XRX', 'XRX', 'XXX'],
    R: ['XGX', 'XGX', 'XXX'],
  },
  'white-cross-final': {
    D: ['XWX', 'WWW', 'XWX'],
    F: ['XXX', 'XRX', 'XRX'],
    R: ['XXX', 'XGX', 'XGX'],
  },
  'align-white-corner-one': { U: ['XXX', 'XXX', 'XXW'] },
  'align-white-corner-two': { F: ['XXX', 'XXX', 'XXW'] },
  'align-white-corner-three': {
    D: ['WWX', 'WWW', 'XWX'],
    F: ['XXX', 'XRX', 'XRG'],
    R: ['XXX', 'XGX', 'OGX'],
  },
  'align-white-corner-on-face': {
    U: ['XXX', 'XXX', 'XXG'],
    F: ['XXR', 'XRX', 'XRX'],
    R: ['WXX', 'XGX', 'XGX'],
  },
  'first-layer-finished': {
    D: ['WWW', 'WWW', 'WWW'],
    F: ['XXX', 'XRX', 'RRR'],
    R: ['XXX', 'XGX', 'GGG'],
  },
  'place-middle-without-yellow': {
    U: ['XYX', 'YXX', 'XXX'],
    F: ['XYX', 'XRG', 'RRR'],
    R: ['XYX', 'RGX', 'GGG'],
  },
  'place-middle-without-yellow-center': {
    U: ['XXX', 'XXX', 'XGX'],
    F: ['XRX', 'XRX', 'RRR'],
    R: ['XXX', 'XGX', 'GGG'],
  },
  'place-middle-without-yellow-correct-place': {
    F: ['XXX', 'XRR', 'RRR'],
    R: ['XXX', 'GGX', 'GGG'],
  },
  'second-layer-finished': { F: ['XXX', 'RRR', 'RRR'], R: ['XXX', 'GGG', 'GGG'] },
  'only-yellow-center': { U: ['XXX', 'XYX', 'XXX'] },
  'reverse-yellow-l': { U: ['XYX', 'YYX', 'XXX'] },
  'yellow-line': { U: ['XXX', 'YYY', 'XXX'] },
  'yellow-cross-finished': { U: ['XYX', 'YYY', 'XYX'] },
  'yellow-face-situation-1': {
    U: ['YYX', 'YYY', 'XYY'],
    F: ['YXX', 'RRR', 'RRR'],
    R: ['XXY', 'GGG', 'GGG'],
  },
  'yellow-face-situation-2': {
    U: ['XYY', 'YYY', 'XYY'],
    F: ['YXX', 'RRR', 'RRR'],
    R: ['XXX', 'GGG', 'GGG'],
    hiddenCorners: [[-1, 0]],
  },
  'yellow-face-situation-3': {
    U: ['YYY', 'YYY', 'XYX'],
    F: ['YXY', 'RRR', 'RRR'],
    R: ['XXX', 'GGG', 'GGG'],
  },
  'yellow-face-situation-4': {
    U: ['XYX', 'YYY', 'XYX'],
    F: ['XXX', 'RRR', 'RRR'],
    R: ['YXY', 'GGG', 'GGG'],
    hiddenCorners: [
      [0, -1],
      [2, -1],
    ],
  },
  'yellow-face-situation-5': {
    U: ['XYX', 'YYY', 'XYX'],
    F: ['XXY', 'RRR', 'RRR'],
    R: ['XXX', 'GGG', 'GGG'],
    hiddenCorners: [
      [-1, 2],
      [0, -1],
      [2, -1],
    ],
  },
  'yellow-face-situation-6': {
    U: ['XYX', 'YYY', 'YYX'],
    F: ['XXX', 'RRR', 'RRR'],
    R: ['YXX', 'GGG', 'GGG'],
    hiddenCorners: [
      [-1, 2],
      [0, -1],
    ],
  },
  'yellow-face-situation-7': {
    U: ['XYX', 'YYY', 'YYX'],
    F: ['XXY', 'RRR', 'RRR'],
    R: ['XXY', 'GGG', 'GGG'],
    hiddenCorners: [[-1, 0]],
  },
  'yellow-face-finished': { U: ['YYY', 'YYY', 'YYY'] },
  'corners-situation-1': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['OXG', 'RRR', 'RRR'],
    R: ['RXO', 'GGG', 'GGG'],
  },
  'corners-situation-2': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['OXO', 'RRR', 'RRR'],
    R: ['XXX', 'GGG', 'GGG'],
  },
  'corners-finished': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['RXR', 'RRR', 'RRR'],
    R: ['GXG', 'GGG', 'GGG'],
  },
  'middles-situation-2': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['RXR', 'RRR', 'RRR'],
    R: ['GGG', 'GGG', 'GGG'],
  },
  'middles-situation-3': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['RGR', 'RRR', 'RRR'],
    R: ['GBG', 'GGG', 'GGG'],
  },
  'middles-situation-4': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['ROR', 'RRR', 'RRR'],
    R: ['GRG', 'GGG', 'GGG'],
  },
  'middles-finished': {
    U: ['YYY', 'YYY', 'YYY'],
    F: ['RRR', 'RRR', 'RRR'],
    R: ['GGG', 'GGG', 'GGG'],
  },
};

patterns['white-cross-movements'] = {
  ...patterns['white-cross-center-alignment'],
  doubleTurn: true,
};

const blank = ['XXX', 'XXX', 'XXX'];
const withSolvedLowerLayers = new Set([
  'only-yellow-center',
  'reverse-yellow-l',
  'yellow-line',
  'yellow-cross-finished',
  'yellow-face-finished',
]);

const topView = {
  U: [
    [398, 6],
    [374, 160],
    [-374, 160],
  ],
  F: [
    [24, 166],
    [374, 160],
    [0, 420],
  ],
  R: [
    [398, 326],
    [374, -160],
    [0, 420],
  ],
};

const bottomView = {
  F: [
    [24, 185],
    [374, -160],
    [0, 420],
  ],
  R: [
    [398, 25],
    [374, 160],
    [0, 420],
  ],
  D: [
    [398, 445],
    [374, 160],
    [-374, 160],
  ],
};

function reducedIndex(index, size) {
  return index === 0 ? 0 : index === size - 1 ? 2 : 1;
}

function sticker(size, plane, row, column, color) {
  const [origin, horizontal, vertical] = plane;
  const vertex = (x, y) =>
    `${origin[0] + (horizontal[0] * x + vertical[0] * y) / size},${origin[1] + (horizontal[1] * x + vertical[1] * y) / size}`;
  const points = [
    vertex(column, row),
    vertex(column + 1, row),
    vertex(column + 1, row + 1),
    vertex(column, row + 1),
  ];
  return `<polygon points="${points.join(' ')}" fill="${colors[color]}" stroke="#171717" stroke-width="4" stroke-linejoin="round"/>`;
}

function render(size, name, pattern) {
  const view = pattern.D ? bottomView : topView;
  const shapes = [];

  // Flatten only the hidden corner sticker into the top plane, as in the
  // original illustrations, to show which of the hidden faces is yellow.
  for (const [row, column] of pattern.hiddenCorners ?? []) {
    const coordinate = value => (value === 2 ? size - 1 : value);
    shapes.push(sticker(size, topView.U, coordinate(row), coordinate(column), 'Y'));
  }

  for (const [face, plane] of Object.entries(view)) {
    const defaultPattern = withSolvedLowerLayers.has(name)
      ? { F: ['XXX', 'RRR', 'RRR'], R: ['XXX', 'GGG', 'GGG'] }[face]
      : undefined;
    const groups = pattern[face] ?? defaultPattern ?? blank;
    for (let row = 0; row < size; row++) {
      for (let column = 0; column < size; column++) {
        const color = groups[reducedIndex(row, size)][reducedIndex(column, size)];
        shapes.push(sticker(size, plane, row, column, color));
      }
    }
  }

  if (pattern.doubleTurn) {
    const arrow = 'M 810 57 Q 910 84 892 176 M 868 149 L 892 176 L 915 149';
    shapes.push(
      `<path d="${arrow}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`
    );
    shapes.push(
      `<path d="${arrow}" fill="none" stroke="#171717" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
    );
    shapes.push(
      '<text x="865" y="47" font-family="Arial,sans-serif" font-size="40" font-weight="bold" fill="#fff" stroke="#171717" stroke-width="5" paint-order="stroke">2×</text>'
    );
  }

  // Leave room only when a diagram includes a hidden corner or a turn arrow.
  const viewBox = pattern.doubleTurn
    ? '0 -18 950 800'
    : pattern.hiddenCorners
      ? '-100 -65 996 835'
      : '0 0 796 767';
  const [, , width, height] = viewBox.split(' ');
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${shapes.join('')}</svg>`
  );
}

const centerColors = { U: 'Y', R: 'G', F: 'R', D: 'W', L: 'B', B: 'O' };
const faceOrder = 'URFDLB';

function centerFace(size, face, state, left, top, width) {
  const cell = width / size;
  const start = faceOrder.indexOf(face) * size * size;
  let result = `<text x="${left + width / 2}" y="${top - 6}" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="bold" fill="#fff" stroke="#343434" stroke-width="2" paint-order="stroke">${face}</text>`;
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const color =
        row > 0 && column > 0 && row < size - 1 && column < size - 1
          ? (centerColors[state[start + row * size + column]] ?? 'X')
          : 'X';
      result += `<rect x="${left + column * cell}" y="${top + row * cell}" width="${cell}" height="${cell}" fill="${colors[color]}" stroke="#171717" stroke-width="1.5"/>`;
    }
  }
  return result;
}

async function renderCenterDiagrams(size) {
  const solved = new GridCube(size).asString();
  const net = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  const fourCenters = [...solved]
    .map((color, index) => {
      const face = faceOrder[Math.floor(index / (size * size))];
      return face === 'U' || face === 'F' ? 'X' : color;
    })
    .join('');
  const netSvg = Object.entries(net)
    .map(([face, [x, y]]) => centerFace(size, face, fourCenters, 14 + x * 96, 22 + y * 96, 78))
    .join('');
  await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="310">${netSvg}</svg>`)
  )
    .png()
    .toFile(path.join(imageDirectory, `${size}x${size}-four-centers-adjacent.png`));

  const cases = ["2R U 2L' U' 2R' U 2L U'"];
  if (size === 5) cases.push("2F 2R 2F' 2B U' 2B' 2F 2R' 2F' 2B U 2B'");
  const caseSvg = cases
    .map((formula, index) => {
      const inverse = formula.split(' ').reverse().map(inverseMove).join(' ');
      const state = new GridCube(size).move(inverse).asString();
      const y = 26 + index * 180;
      return (
        `<text x="22" y="${y + 80}" font-family="Arial,sans-serif" font-size="24" font-weight="bold" fill="#fff" stroke="#343434" stroke-width="2" paint-order="stroke">${String.fromCharCode(65 + index)}</text>` +
        centerFace(size, 'U', state, 55, y, 140) +
        centerFace(size, 'F', state, 215, y, 140)
      );
    })
    .join('');
  await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="${180 * cases.length}">${caseSvg}</svg>`
    )
  )
    .png()
    .toFile(path.join(imageDirectory, `${size}x${size}-last-centers-corrected.png`));

  if (size === 5) {
    const shapes = [];
    for (const [face, plane] of Object.entries(topView)) {
      for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
          shapes.push(
            sticker(
              size,
              plane,
              row,
              column,
              face === 'U' && row > 0 && row < size - 1 && column === 2 ? 'Y' : 'X'
            )
          );
        }
      }
    }
    await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="796" height="767">${shapes.join('')}</svg>`
      )
    )
      .png()
      .toFile(path.join(imageDirectory, '5x5-center-bar-corrected.png'));
  }
}

async function main() {
  await sharp(render(3, 'yellow-face-situation-6', patterns['yellow-face-situation-6']))
    .png()
    .toFile(path.join(imageDirectory, '3x3-yellow-face-situation-6-corrected.png'));

  for (const size of [4, 5]) {
    for (const [name, pattern] of Object.entries(patterns)) {
      const filename = name === 'yellow-face-situation-6' ? `${name}-corrected` : name;
      await sharp(render(size, name, pattern))
        .png()
        .toFile(path.join(imageDirectory, `${size}x${size}-${filename}.png`));
    }

    await renderCenterDiagrams(size);
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
