import assert from 'node:assert/strict';
import { test } from 'node:test';
import Cube from 'cubejs';
import { GridCube, engineVersion, inverseMove } from '@rubiks/cube-engine';
import three from '../seed-data/tutorials/steps.json';
import four from '../seed-data/tutorials/4x4.json';
import five from '../seed-data/tutorials/5x5.json';
import {
  appearanceSchema,
  settingsSchema,
  tutorialSchema,
  ENGINE_VERSION,
  SOLVED_FACELETS,
  parseCubeState,
  replay,
  validateAttempt,
  validateSavedGame,
  isAllowedEmbed,
  DEFAULT_KEYBOARD_BINDINGS,
} from '../src/lib/contracts';

const state = (facelets = SOLVED_FACELETS) => ({
  version: 1 as const,
  cubeType: '3x3' as const,
  facelets,
});
const initial = state(new Cube().move('R U').asString());
const moves = [
  { move: "U'", atMs: 300 },
  { move: "R'", atMs: 700 },
];
const rankedScramble = Array.from({ length: 20 }, (_, index) => (index % 2 ? 'U' : 'R'));
const rankedStart = state(new Cube().move(rankedScramble.join(' ')).asString());
const attempt = () => ({
  cubeType: '3x3',
  engineVersion: ENGINE_VERSION,
  initialState: rankedStart,
  scramble: rankedScramble,
  moves: [...rankedScramble]
    .reverse()
    .map((move, index) => ({ move: `${move}'`, atMs: index * 50 })),
  durationMs: 1000,
  completedAt: new Date().toISOString(),
  appearanceSnapshot: {},
});

test('published layer formulas solve the matching cases without breaking earlier layers', () => {
  const commands: Record<string, string> = { W: 'F', A: 'L', S: 'B', D: 'R', Q: 'U', E: 'D' };
  const readFormulas = (description: string) =>
    Array.from(description.matchAll(/(?:'?[WASDQE])(?:,\s*'?[WASDQE])+/g), ([sequence]) =>
      sequence
        .split(',')
        .map(token => {
          const move = token.trim();
          return commands[move.replace("'", '')] + (move.startsWith("'") ? "'" : '');
        })
        .join(' ')
    );
  const inverse = (sequence: string) => sequence.split(' ').reverse().map(inverseMove).join(' ');
  const cases = [
    {
      image: 'place-middle-without-yellow-correct-place.png',
      formulaIndex: 1,
      solution: "U' L' U L U F U' F'",
    },
    { image: 'corners-situation-2.png', formulaIndex: 0, solution: "R B' R F2 R' B R F2 R2" },
    { image: 'middles-situation-3.png', formulaIndex: 0, solution: "F2 U' L R' F2 L' R U' F2" },
    { image: 'middles-situation-4.png', formulaIndex: 0, solution: "F2 U L R' F2 L' R U F2" },
  ];

  for (const [size, steps] of [
    [3, three.content],
    [4, four.steps],
    [5, five.steps],
  ] as const) {
    for (const locale of ['pt-br', 'en-us'] as const) {
      const parts = steps[locale].flatMap(step => step.parts);
      for (const example of cases) {
        const card = parts.find(part => part.image.endsWith(example.image));
        assert.ok(card, `missing ${size}x${size} ${locale} ${example.image}`);
        const formula = readFormulas(card.description)[example.formulaIndex];
        assert.ok(formula);
        const cube = new GridCube(size).move(inverse(example.solution));
        assert.ok(!cube.isSolved());
        cube.move(formula);
        assert.ok(cube.isSolved(), `${size}x${size} ${locale} ${example.image}`);
      }
      assert.ok(
        parts.some(part =>
          part.image.endsWith(`${size}x${size}-yellow-face-situation-6-corrected.png`)
        )
      );
    }
  }
});

test('preserves appearance defaults and rejects invalid dimensions and colors', () => {
  const appearance = appearanceSchema.parse({});
  assert.equal(appearance.widthPx, 240);
  assert.equal(appearance.frontColor, '#ff0000');
  for (const data of [
    { widthPx: 0 },
    { pieceRadiusPx: -1 },
    { transitionMs: 1.5 },
    { topColor: 'yellow' },
  ]) {
    assert.equal(appearanceSchema.safeParse(data).success, false);
  }
});

test('accepts only the supported locales and hexadecimal themes', () => {
  assert.equal(settingsSchema.parse({}).language, 'pt-BR');
  assert.equal(settingsSchema.safeParse({ language: 'pt-br' }).success, false);
  assert.equal(settingsSchema.safeParse({ themePrimaryColor: '#xyzxyz' }).success, false);
});

test('validates themes, stored hints preference and unique keyboard controls', () => {
  const data = settingsSchema.parse({
    themeMode: 'custom',
    themeSurfaceColor: '#123456',
    hintsEnabled: true,
    keyboardBindings: { ...DEFAULT_KEYBOARD_BINDINGS, front: 'x' },
  });
  assert.equal(data.hintsEnabled, true);
  assert.equal(data.keyboardBindings.front, 'x');
  assert.deepEqual(
    settingsSchema.parse({ keyboardBindings: null }).keyboardBindings,
    DEFAULT_KEYBOARD_BINDINGS
  );
  const { pause: _pause, ...legacy } = { ...DEFAULT_KEYBOARD_BINDINGS, front: 'p' };
  const upgraded = settingsSchema.parse({ keyboardBindings: legacy }).keyboardBindings;
  assert.deepEqual(upgraded, { ...legacy, pause: 'a' });
  for (const invalid of [
    { themeMode: 'system' },
    { themeSurfaceColor: 'blue' },
    { themeAccentColor: '#zzz000' },
    { hintsEnabled: 'true' },
    { keyboardBindings: { ...DEFAULT_KEYBOARD_BINDINGS, front: 'l' } },
    { keyboardBindings: { ...DEFAULT_KEYBOARD_BINDINGS, front: 'Escape' } },
    { keyboardBindings: { front: 'x' } },
  ])
    assert.equal(settingsSchema.safeParse(invalid).success, false);
});

test('recognizes solved and scrambled physical cubes', () => {
  assert.equal(parseCubeState(state()).isSolved(), true);
  assert.equal(parseCubeState(initial).isSolved(), false);
});

test('rejects malformed and unsupported cube-state representations', () => {
  for (const input of [
    state('U'.repeat(54)),
    { ...state(), version: 2 },
    { ...state(), cubeType: '4x4' },
    { ...state(), cssClass: 'front' },
  ]) {
    assert.throws(() => parseCubeState(input));
  }
});

test('rejects an impossible single flipped edge', () => {
  const facelets = [...SOLVED_FACELETS];
  [facelets[5], facelets[10]] = [facelets[10], facelets[5]];
  assert.throws(() => parseCubeState(state(facelets.join(''))));
});

test('replays canonical inverse moves to solve the cube', () => {
  assert.equal(replay(initial, moves, 1000, ['R', 'U']).isSolved(), true);
  assert.equal(validateAttempt(attempt()).durationMs, 1000);
});

test('rejects non-monotonic, negative and out-of-duration move times', () => {
  for (const invalid of [
    [
      { move: 'R', atMs: 500 },
      { move: 'U', atMs: 400 },
    ],
    [{ move: 'R', atMs: -1 }],
    [{ move: 'R', atMs: 1001 }],
  ]) {
    assert.throws(() => replay(initial, invalid, 1000));
  }
});

test('rejects keyboard commands and a scramble inconsistent with the state', () => {
  assert.throws(() => replay(initial, [{ move: 'W', atMs: 10 }], 1000));
  assert.throws(() => replay(initial, moves, 1000, ['F']));
});

test('replays ranked 4x4 and 5x5 turns, including internal layers', () => {
  for (const cubeType of ['4x4', '5x5'] as const) {
    const size = Number(cubeType[0]);
    const scramble = Array.from({ length: 20 }, (_, index) =>
      index % 2 ? (size === 4 ? '2U' : '3U') : 'F'
    );
    const initialState = {
      version: 1 as const,
      cubeType,
      facelets: new GridCube(size).move(scramble.join(' ')).asString(),
    };
    const moves = [...scramble]
      .reverse()
      .map((command, index) => ({ move: inverseMove(command), atMs: 50 * index }));
    const data = { ...attempt(), cubeType, engineVersion, initialState, scramble, moves };
    assert.equal(validateAttempt(data).moves.length, 20);
    assert.throws(() => validateAttempt({ ...data, cubeType: '3x3' }));
    if (size === 4) {
      assert.throws(() => validateAttempt({ ...data, moves: [{ move: '3F', atMs: 0 }] }));
    }
  }
});

test('does not accept unfinished attempts or non-positive durations', () => {
  assert.throws(() => validateAttempt({ ...attempt(), moves: [] }));
  assert.throws(() => validateAttempt({ ...attempt(), durationMs: 0 }));
});

test('rejects ranked attempts starting solved, one turn away, or without a full scramble', () => {
  assert.throws(() => validateAttempt({ ...attempt(), scramble: null }), /embaralhado/);
  assert.throws(() => validateAttempt({ ...attempt(), initialState: state() }), /embaralhado/);
  assert.throws(
    () =>
      validateAttempt({
        ...attempt(),
        initialState: state(new Cube().move('R').asString()),
        moves: [{ move: "R'", atMs: 0 }],
      }),
    /embaralhado/
  );
});

test('a saved state must match the replay, including a game with no moves', () => {
  const saved = {
    ...attempt(),
    name: 'Partida',
    elapsedMs: 1000,
    cubeState: state(),
    savedAt: new Date().toISOString(),
  };
  assert.equal(validateSavedGame(saved).cubeState.facelets, SOLVED_FACELETS);
  assert.throws(() => validateSavedGame({ ...saved, cubeState: rankedStart }));
  assert.equal(
    validateSavedGame({ ...saved, moves: [], elapsedMs: 0, cubeState: rankedStart }).elapsedMs,
    0
  );
});

test('tutorial categories determine whether a step number is required', () => {
  const tutorial = { title: 'Tutorial', slug: 'tutorial', description: 'Descrição', kind: 'step' };
  assert.equal(tutorialSchema.safeParse(tutorial).success, false);
  assert.equal(tutorialSchema.safeParse({ ...tutorial, stepNumber: 1 }).success, true);
  assert.equal(
    tutorialSchema.safeParse({ ...tutorial, kind: 'parts', stepNumber: 1 }).success,
    false
  );
});

test('video embeds accept only supported HTTPS providers and paths', () => {
  assert.equal(isAllowedEmbed('https://www.youtube.com/embed/CNHOWsQes7w'), true);
  assert.equal(isAllowedEmbed('https://player.vimeo.com/video/123'), true);
  for (const url of [
    'javascript:alert(1)',
    'http://www.youtube.com/embed/abc',
    'https://evil.example/embed/abc',
    'https://www.youtube.com.evil.example/embed/abc',
    'https://www.youtube.com/watch?v=abc',
  ]) {
    assert.equal(isAllowedEmbed(url), false);
  }
});
