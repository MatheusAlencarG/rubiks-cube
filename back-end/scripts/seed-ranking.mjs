import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

process.env.NODE_ENV ||= 'development';
if (!['development', 'test'].includes(process.env.NODE_ENV)) {
  throw new Error('Os perfis de demonstração exigem o ambiente local de desenvolvimento ou teste.');
}

const require = createRequire(import.meta.url);
const { compileStrapi, createStrapi } = require('@strapi/strapi');
const {
  GridCube,
  cubeTypes,
  engineVersion,
  inverseMove,
  makeScramble,
  trivialStarts,
} = require('@rubiks/cube-engine');
const Cube = require('cubejs');
const app = createStrapi({ ...(await compileStrapi()), serveAdminPanel: false });

const userUid = 'plugin::users-permissions.user';
const attemptUid = 'api::solve-attempt.solve-attempt';
const completedAt = '2025-01-01T00:00:00.000Z';
const hosts = ['127.0.0.1', 'localhost', '::1', '[::1]'];

function demonstration(index, type) {
  const size = Number(type[0]);
  let seed = index * 53 + size * 17;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const excluded = trivialStarts(size);
  let scramble;
  let start;
  do {
    scramble = makeScramble(size, 20, random);
    start = (size === 3 ? new Cube() : new GridCube(size)).move(scramble.join(' '));
  } while (start.isSolved() || excluded.includes(start.asString()));

  const durationMs = 12000 + index * 1739 + (size - 3) * 25000;
  const detours = Array.from({ length: (index * 7 + size) % 16 }, () => ['F', "F'"]).flat();
  const solution = [...detours, ...[...scramble].reverse().map(inverseMove)];
  return {
    cubeType: type,
    initialState: { version: 1, cubeType: type, facelets: start.asString() },
    engineVersion: size === 3 ? 'cubejs-1.3.2' : engineVersion,
    scramble,
    moves: solution.map((move, step) => ({
      move,
      atMs: Math.round((step * durationMs) / (solution.length - 1)),
    })),
    durationMs,
    completedAt,
    appearanceSnapshot: {},
    devOnly: true,
  };
}

try {
  const host = app.config.get('database.connection.connection.host');
  if (!hosts.includes(host)) throw new Error('O seed aceita apenas um banco MySQL local.');

  await app.load();
  const users = app.db.query(userUid);
  const accounts = app.plugin('users-permissions').service('user');
  const role = await app.db.query('plugin::users-permissions.role').findOne({
    where: { type: 'authenticated' },
  });
  const attempts = app.documents(attemptUid);
  let createdUsers = 0;
  let createdAttempts = 0;

  for (let index = 1; index <= 20; index++) {
    const username = `ranking-demo-${String(index).padStart(2, '0')}`;
    const email = `${username}@ranking-demo.test`;
    let user = await users.findOne({ where: { email } });
    if (user && user.username !== username) {
      throw new Error(`O perfil de demonstração ${email} tem outro nome de usuário.`);
    }
    if (!user) {
      user = await accounts.add({
        username,
        email,
        password: randomBytes(24).toString('base64'),
        provider: 'local',
        role: role.id,
        confirmed: true,
      });
      createdUsers++;
    }

    for (const cubeType of cubeTypes) {
      const filters = { user: { id: user.id }, cubeType, devOnly: true, completedAt };
      if (await attempts.findFirst({ filters })) continue;

      await attempts.create({ data: { ...demonstration(index, cubeType), user: user.id } });
      createdAttempts++;
    }
  }

  console.log(`Ranking local: ${createdUsers} novos perfis e ${createdAttempts} novas tentativas.`);
} finally {
  await app.destroy();
}
