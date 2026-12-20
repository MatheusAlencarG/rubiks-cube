const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { before, after, describe, it } = require('node:test');
const path = require('node:path');

if (!process.env.DATABASE_NAME?.endsWith('_test')) {
  throw new Error(
    'Configure um MySQL exclusivo para testes: DATABASE_NAME deve terminar em _test.'
  );
}
process.env.NODE_ENV = 'test';
process.env.HOST = '127.0.0.1';
process.env.PORT = process.env.TEST_API_PORT || '1340';
process.env.PUBLIC_URL = `http://127.0.0.1:${process.env.PORT}`;
process.env.STRAPI_TELEMETRY_DISABLED = 'true';
for (const key of [
  'APP_KEYS',
  'API_TOKEN_SALT',
  'ADMIN_JWT_SECRET',
  'TRANSFER_TOKEN_SALT',
  'ENCRYPTION_KEY',
  'JWT_SECRET',
]) {
  process.env[key] ||= randomBytes(32).toString('hex');
}

const { compileStrapi, createStrapi } = require('@strapi/strapi');
const Cube = require('cubejs');
const base = process.env.PUBLIC_URL;
const state = facelets => ({ version: 1, cubeType: '3x3', facelets });
const initialState = state(new Cube().move('R').asString());
const solvedState = state(new Cube().asString());
const rankedScramble = Array.from({ length: 20 }, (_, index) => (index % 2 ? 'U' : 'R'));
const rankedStart = state(new Cube().move(rankedScramble.join(' ')).asString());
const rankedMoves = [...rankedScramble]
  .reverse()
  .map((move, index) => ({ move: `${move}'`, atMs: index * 30 }));
let app;
let alice;
let bob;
let preset;
let settings;
let attempt;
let game;

async function request(route, { method = 'GET', token, data, raw = false, headers } = {}) {
  const response = await fetch(base + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: data === undefined ? undefined : JSON.stringify(raw ? data : { data }),
  });
  const text = await response.text();
  const body = response.headers.get('content-type')?.includes('application/json')
    ? JSON.parse(text)
    : { error: { message: text } };
  return { status: response.status, body };
}

function success(result, status = 200) {
  assert.equal(
    result.status,
    status,
    JSON.stringify(result.body.error || { status: result.status })
  );
  return result.body.data;
}

describe('Strapi + MySQL integration', { timeout: 180000 }, () => {
  before(async () => {
    app = createStrapi({ ...(await compileStrapi()), serveAdminPanel: false });
    await app.start();
    const suffix = `${Date.now()}`;
    async function register(name) {
      const result = await request('/api/auth/local/register', {
        method: 'POST',
        raw: true,
        data: {
          username: `${name}${suffix}`,
          email: `${name}${suffix}@example.test`,
          password: randomBytes(24).toString('base64'),
          firstName: name,
        },
      });
      assert.equal(result.status, 200, JSON.stringify(result.body.error));
      return { token: result.body.jwt, id: result.body.user.id };
    }
    alice = await register('alice');
    bob = await register('bob');
    preset = success(
      await request('/api/cube-presets', {
        method: 'POST',
        token: alice.token,
        data: { name: 'Padrão', appearance: {} },
      }),
      201
    );
  });

  after(async () => {
    if (app) await app.destroy();
  });

  it('updates only the authenticated profile and saves an uploaded avatar', async () => {
    const route = '/api/account/profile';
    assert.ok([401, 403].includes((await request(route)).status));
    const original = (await request(route, { token: alice.token })).body;
    const other = (await request(route, { token: bob.token })).body;
    assert.equal(original.id, alice.id);
    assert.equal(original.password, undefined);

    const update = data => request(route, { method: 'PUT', token: alice.token, raw: true, data });
    assert.equal((await update({ username: other.username })).status, 409);
    assert.equal((await update({ username: other.email })).status, 409);
    assert.equal((await update({ id: bob.id, username: 'Outra conta' })).status, 400);

    const username = `profile-${Date.now()}`;
    const form = new FormData();
    const png = readFileSync(
      path.resolve(__dirname, '../../front-end/public/images/cube-center.png')
    );
    form.set('username', username);
    form.set('files', new Blob([png], { type: 'image/png' }), 'profile.png');
    const response = await fetch(base + route, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${alice.token}` },
      body: form,
    });
    const updated = await response.json();

    try {
      assert.equal(response.status, 200, JSON.stringify(updated));
      assert.equal(updated.id, alice.id);
      assert.equal(updated.username, username);
      assert.match(updated.avatar.url, /^\/uploads\//);
      assert.deepEqual((await request(route, { token: alice.token })).body, updated);
      assert.deepEqual((await request(route, { token: bob.token })).body, other);
      assert.equal((await fetch(base + updated.avatar.url)).status, 200);

      const renamed = await update({ username: `${username}-next` });
      assert.equal(renamed.status, 200);
      assert.equal(renamed.body.username, `${username}-next`);
      assert.deepEqual(renamed.body.avatar, updated.avatar);
    } finally {
      if (updated.avatar?.url) {
        const file = await app.db
          .query('plugin::upload.file')
          .findOne({ where: { url: updated.avatar.url } });
        if (file) await app.plugin('upload').service('upload').remove(file);
      }
    }
  });

  it('resets a local account password without email and rejects non-local origins', async () => {
    const route = '/api/local-password-reset';
    const username = `reset${Date.now()}`;
    const email = `${username}@example.test`;
    const oldPassword = randomBytes(24).toString('hex');
    const password = randomBytes(24).toString('hex');

    const registration = await request('/api/auth/local/register', {
      method: 'POST',
      raw: true,
      data: { username, email, password: oldPassword },
    });
    assert.equal(registration.status, 200);
    assert.deepEqual((await request(route)).body, { enabled: true });

    const payload = { email, password, passwordConfirmation: password };
    const forwardedReset = await fetch(base + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.1' },
      body: JSON.stringify(payload),
    });
    assert.equal(forwardedReset.status, 404);

    const remoteOriginReset = await fetch(base + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://example.test' },
      body: JSON.stringify(payload),
    });
    assert.equal(remoteOriginReset.status, 404);

    const environment = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const productionReset = await request(route, { method: 'POST', raw: true, data: payload });
      assert.equal(productionReset.status, 404);
    } finally {
      process.env.NODE_ENV = environment;
    }

    const mismatch = await request(route, {
      method: 'POST',
      raw: true,
      data: { ...payload, passwordConfirmation: oldPassword },
    });
    assert.equal(mismatch.status, 400);

    const reset = await request(route, { method: 'POST', raw: true, data: payload });
    assert.equal(reset.status, 204);

    const login = password =>
      request('/api/auth/local', {
        method: 'POST',
        raw: true,
        data: { identifier: email, password },
      });
    assert.equal((await login(oldPassword)).status, 400);
    const signedIn = await login(password);
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.body.user.id, registration.body.user.id);
  });

  it('requires authentication and derives ownership from the authenticated user', async () => {
    assert.ok([401, 403].includes((await request('/api/cube-presets')).status));
    const list = success(await request('/api/cube-presets', { token: bob.token }));
    assert.deepEqual(list, []);
    assert.equal(
      (await request(`/api/cube-presets/${preset.documentId}`, { token: bob.token })).status,
      404
    );
    assert.equal(
      (
        await request('/api/cube-presets', {
          method: 'POST',
          token: bob.token,
          data: { name: 'Inválido', appearance: {}, user: alice.id },
        })
      ).status,
      400
    );
    assert.ok([401, 403].includes((await request('/api/users', { token: alice.token })).status));
  });

  it('prevents reading, updating, deleting and linking another user’s presets', async () => {
    for (const method of ['PUT', 'DELETE']) {
      assert.equal(
        (
          await request(`/api/cube-presets/${preset.documentId}`, {
            method,
            token: bob.token,
            ...(method === 'PUT' ? { data: { name: 'Outra pessoa' } } : {}),
          })
        ).status,
        404
      );
    }
    assert.equal(
      (
        await request('/api/user-settings', {
          method: 'POST',
          token: bob.token,
          data: { activePreset: preset.documentId },
        })
      ).status,
      400
    );
  });

  it('keeps one settings record per user and hides the internal uniqueness key', async () => {
    settings = success(
      await request('/api/user-settings', {
        method: 'POST',
        token: alice.token,
        data: { language: 'pt-BR', activePreset: preset.documentId },
      }),
      201
    );
    assert.equal(settings.ownerKey, undefined);
    assert.equal(settings.activePreset.documentId, preset.documentId);
    assert.equal(
      (await request('/api/user-settings', { method: 'POST', token: alice.token, data: {} }))
        .status,
      400
    );
    assert.equal(success(await request('/api/user-settings', { token: alice.token })).length, 1);
    assert.equal(
      (
        await request(`/api/user-settings/${settings.documentId}`, {
          method: 'PUT',
          token: alice.token,
          data: { themePrimaryColor: 'invalid' },
        })
      ).status,
      400
    );
  });

  it('stores theme, keyboard and hints preferences without losing them on partial updates', async () => {
    const keyboardBindings = {
      front: 'x',
      left: 'a',
      back: 's',
      right: 'd',
      top: 'q',
      bottom: 'e',
      viewLeft: 'ArrowLeft',
      viewRight: 'ArrowRight',
      viewUp: 'ArrowUp',
      viewDown: 'ArrowDown',
      pause: 'p',
    };
    const saved = success(
      await request(`/api/user-settings/${settings.documentId}`, {
        method: 'PUT',
        token: alice.token,
        data: {
          themeMode: 'custom',
          themePrimaryColor: '#123456',
          themeSurfaceColor: '#234567',
          themeSecondaryColor: '#ffffff',
          themeAccentColor: '#abcdef',
          keyboardBindings,
          hintsEnabled: true,
        },
      })
    );
    assert.equal(saved.hintsEnabled, true);
    assert.deepEqual(saved.keyboardBindings, keyboardBindings);
    const partial = success(
      await request(`/api/user-settings/${settings.documentId}`, {
        method: 'PUT',
        token: alice.token,
        data: { language: 'en-US' },
      })
    );
    assert.equal(partial.themeMode, 'custom');
    assert.equal(partial.themeSurfaceColor, '#234567');
    assert.equal(partial.themeAccentColor, '#abcdef');
    assert.equal(partial.hintsEnabled, true);
    assert.deepEqual(partial.keyboardBindings, keyboardBindings);
    assert.equal(
      (
        await request(`/api/user-settings/${settings.documentId}`, {
          method: 'PUT',
          token: alice.token,
          data: { keyboardBindings: { ...keyboardBindings, front: 'a' } },
        })
      ).status,
      400
    );
    assert.equal(
      (await request(`/api/user-settings/${settings.documentId}`, { token: bob.token })).status,
      404
    );
  });

  it('copies immutable attempt snapshots from the preset and checks the replay', async () => {
    const data = {
      preset: preset.documentId,
      durationMs: 1000,
      completedAt: new Date().toISOString(),
      engineVersion: 'cubejs-1.3.2',
      initialState: rankedStart,
      scramble: rankedScramble,
      moves: rankedMoves,
    };
    attempt = success(
      await request('/api/solve-attempts', { method: 'POST', token: alice.token, data }),
      201
    );
    assert.notEqual(attempt.appearanceSnapshot.id, preset.appearance.id);
    assert.equal(attempt.appearanceSnapshot.frontColor, '#ff0000');
    success(
      await request(`/api/cube-presets/${preset.documentId}`, {
        method: 'PUT',
        token: alice.token,
        data: { appearance: { frontColor: '#112233' } },
      })
    );
    const saved = success(
      await request(`/api/solve-attempts/${attempt.documentId}`, { token: alice.token })
    );
    assert.equal(saved.appearanceSnapshot.frontColor, '#ff0000');
    assert.ok(
      [404, 405].includes(
        (
          await request(`/api/solve-attempts/${attempt.documentId}`, {
            method: 'PUT',
            token: alice.token,
            data: { durationMs: 2 },
          })
        ).status
      )
    );
    await assert.rejects(() =>
      app.documents('api::solve-attempt.solve-attempt').update({
        documentId: attempt.documentId,
        data: { durationMs: 2 },
      })
    );
    for (const invalid of [
      { ...data, moves: [] },
      { ...data, durationMs: -1 },
      { ...data, moves: [{ move: "R'", atMs: 1001 }] },
    ]) {
      assert.equal(
        (
          await request('/api/solve-attempts', {
            method: 'POST',
            token: alice.token,
            data: invalid,
          })
        ).status,
        400
      );
    }
  });

  it('separates the public ranking from local dev and legacy attempts', async () => {
    const publicRequest = { headers: { 'x-forwarded-for': '192.0.2.1' } };
    const data = {
      completedAt: new Date().toISOString(),
      engineVersion: 'cubejs-1.3.2',
      initialState: rankedStart,
      scramble: rankedScramble,
      moves: rankedMoves,
      appearanceSnapshot: {},
    };

    async function record(token, durationMs, route = '/api/solve-attempts', moves = rankedMoves) {
      return success(
        await request(route, { method: 'POST', token, data: { ...data, durationMs, moves } }),
        201
      );
    }

    const legacy = await record(alice.token, 3000);
    const manual = await record(bob.token, 850);
    await app.db.query('api::solve-attempt.solve-attempt').update({
      where: { documentId: legacy.documentId },
      data: { durationMs: 1, scramble: ['R'], initialState, moves: [{ move: "R'", atMs: 1 }] },
    });
    const devRoute = '/api/solve-attempts/dev';
    assert.equal(
      (
        await request(devRoute, {
          ...publicRequest,
          method: 'POST',
          token: bob.token,
          data: { ...data, durationMs: 600 },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await request('/api/solve-attempts', {
          method: 'POST',
          token: bob.token,
          data: { ...data, durationMs: 600, devOnly: true },
        })
      ).status,
      400
    );
    const devMoves = [{ move: 'F', atMs: 0 }, { move: "F'", atMs: 0 }, ...rankedMoves];
    const dev = await record(bob.token, 600, devRoute, devMoves);
    const aliceName = (await request('/api/account/profile', { token: alice.token })).body.username;
    const bobName = (await request('/api/account/profile', { token: bob.token })).body.username;
    const ranking = success(await request('/api/ranking?populate=*', publicRequest));

    const aliceEntries = ranking.filter(entry => entry.username === aliceName);
    const bobEntries = ranking.filter(entry => entry.username === bobName);
    assert.equal(aliceEntries.length, 1);
    assert.equal(bobEntries.length, 1);
    assert.equal(aliceEntries[0].durationMs, attempt.durationMs);
    assert.equal(aliceEntries[0].moveCount, rankedMoves.length);
    assert.equal(bobEntries[0].durationMs, 850);
    assert.equal(bobEntries[0].moveCount, rankedMoves.length);
    assert.ok(bobEntries[0].position < aliceEntries[0].position);
    for (const entry of ranking) {
      assert.deepEqual(Object.keys(entry).sort(), [
        'durationMs',
        'moveCount',
        'position',
        'username',
      ]);
    }
    const localRanking = success(await request('/api/ranking'));
    const localAlice = localRanking.find(entry => entry.username === aliceName);
    const localBob = localRanking.find(entry => entry.username === bobName);
    assert.equal(localAlice.durationMs, 1);
    assert.equal(localAlice.moveCount, 1);
    assert.equal(localBob.durationMs, 600);
    assert.equal(localBob.moveCount, devMoves.length);

    for (const [token, documentId] of [
      [alice.token, legacy.documentId],
      [bob.token, manual.documentId],
      [bob.token, dev.documentId],
    ]) {
      success(await request(`/api/solve-attempts/${documentId}`, { method: 'DELETE', token }));
    }

    const updated = success(await request('/api/ranking'));
    assert.ok(!updated.some(entry => entry.username === bobName));
  });

  it('validates saved games, monotonic progress and user isolation', async () => {
    game = success(
      await request('/api/saved-games', {
        method: 'POST',
        token: alice.token,
        data: {
          name: 'Partida',
          preset: preset.documentId,
          engineVersion: 'cubejs-1.3.2',
          initialState,
          cubeState: initialState,
          scramble: ['R'],
          moves: [],
          elapsedMs: 0,
          savedAt: new Date().toISOString(),
        },
      }),
      201
    );
    assert.equal(
      (await request(`/api/saved-games/${game.documentId}`, { token: bob.token })).status,
      404
    );
    const completed = success(
      await request(`/api/saved-games/${game.documentId}`, {
        method: 'PUT',
        token: alice.token,
        data: {
          cubeState: solvedState,
          moves: [{ move: "R'", atMs: 400 }],
          elapsedMs: 500,
          savedAt: new Date().toISOString(),
        },
      })
    );
    assert.equal(completed.cubeState.facelets, solvedState.facelets);
    const resumed = success(
      await request(`/api/saved-games/${game.documentId}`, {
        method: 'PUT',
        token: alice.token,
        data: { name: 'Partida retomada', elapsedMs: 600, savedAt: new Date().toISOString() },
      })
    );
    // MySQL may reorder JSON object keys; unchanged move histories must still be accepted.
    assert.equal(resumed.moves.length, 1);
    assert.equal(resumed.name, 'Partida retomada');

    const gameRoute = `/api/saved-games/${game.documentId}`;
    const renamed = success(
      await request(gameRoute, {
        method: 'PUT',
        token: alice.token,
        data: { name: '  Partida de treino  ' },
      })
    );
    assert.equal(renamed.name, 'Partida de treino');
    assert.equal(renamed.savedAt, resumed.savedAt);
    assert.equal(renamed.elapsedMs, resumed.elapsedMs);
    assert.deepEqual(renamed.moves, resumed.moves);
    assert.deepEqual(renamed.appearanceSnapshot, resumed.appearanceSnapshot);

    const progress = success(
      await request(gameRoute, { method: 'PUT', token: alice.token, data: { elapsedMs: 700 } })
    );
    assert.equal(progress.name, renamed.name);
    assert.equal(
      (await request(gameRoute, { method: 'PUT', token: bob.token, data: { name: 'Inválido' } }))
        .status,
      404
    );

    assert.equal(
      (
        await request(`/api/saved-games/${game.documentId}`, {
          method: 'PUT',
          token: alice.token,
          data: { elapsedMs: 0, moves: [], cubeState: initialState },
        })
      ).status,
      400
    );
  });

  it('preserves an automatic solve in saved games and rejects it as a manual attempt', async () => {
    const moves = [{ move: 'AUTO_SOLVE', atMs: 100 }];
    const common = {
      engineVersion: 'cubejs-1.3.2',
      initialState,
      scramble: ['R'],
      moves,
      appearanceSnapshot: {},
    };

    const saved = success(
      await request('/api/saved-games', {
        method: 'POST',
        token: alice.token,
        data: {
          ...common,
          name: 'Prática',
          cubeState: solvedState,
          elapsedMs: 100,
          savedAt: new Date().toISOString(),
        },
      }),
      201
    );
    const route = `/api/saved-games/${saved.documentId}`;
    assert.deepEqual(success(await request(route, { token: alice.token })).moves, moves);

    const rewritten = await request(route, {
      method: 'PUT',
      token: alice.token,
      data: { moves: [{ move: "R'", atMs: 100 }] },
    });
    assert.equal(rewritten.status, 400);

    const attempt = await request('/api/solve-attempts', {
      method: 'POST',
      token: alice.token,
      data: { ...common, durationMs: 100, completedAt: new Date().toISOString() },
    });
    assert.equal(attempt.status, 400);
  });

  it('detaches deleted presets without losing historical snapshots', async () => {
    success(
      await request(`/api/cube-presets/${preset.documentId}`, {
        method: 'DELETE',
        token: alice.token,
      })
    );
    const savedSettings = success(
      await request(`/api/user-settings/${settings.documentId}`, { token: alice.token })
    );
    const savedAttempt = success(
      await request(`/api/solve-attempts/${attempt.documentId}`, { token: alice.token })
    );
    assert.equal(savedSettings.activePreset, null);
    assert.equal(savedAttempt.preset, null);
    assert.equal(savedAttempt.appearanceSnapshot.frontColor, '#ff0000');
  });

  it('exposes only published tutorial content, even when drafts are requested', async () => {
    const tutorial = await app.documents('api::tutorial.tutorial').create({
      locale: 'pt-BR',
      data: {
        title: 'Teste de publicação',
        slug: `test-${Date.now()}`,
        description: 'Descrição',
        kind: 'step',
        stepNumber: 1,
      },
    });
    const hidden = success(await request('/api/tutorials?locale=pt-BR&status=draft'));
    assert.ok(!hidden.some(entry => entry.documentId === tutorial.documentId));
    await app
      .documents('api::tutorial.tutorial')
      .publish({ documentId: tutorial.documentId, locale: 'pt-BR' });
    const published = success(await request(`/api/tutorials/${tutorial.documentId}?locale=pt-BR`));
    assert.equal(published.title, 'Teste de publicação');
    await assert.rejects(() =>
      app.documents('api::tutorial.tutorial').create({
        locale: 'pt-BR',
        data: { title: 'Inválido', slug: 'invalid', description: 'Descrição', kind: 'step' },
      })
    );
  });

  it('imports existing tutorials, native media and translations idempotently', async () => {
    const { seedTutorials } = require('../dist/src/lib/seed-tutorials.js');
    const first = await seedTutorials(app, path.resolve(__dirname, '../..'));
    const second = await seedTutorials(app, path.resolve(__dirname, '../..'));
    assert.ok(first.created >= 0);
    assert.equal(second.created, 0);
    assert.equal(second.refreshed, 0);
    const portuguese = success(
      await request('/api/tutorials?locale=pt-BR&filters[slug][$eq]=step-1-pt-br')
    )[0];
    const english = success(
      await request('/api/tutorials?locale=en-US&filters[slug][$eq]=step-1-en-us')
    )[0];
    assert.equal(portuguese.documentId, english.documentId);
    assert.ok(portuguese.parts[0].image.url.startsWith('/uploads/'));
    assert.equal(portuguese.videos.length, 2);

    for (const cubeType of ['4x4', '5x5']) {
      const localized = await Promise.all(
        ['pt-BR', 'en-US'].map(async locale =>
          success(
            await request(`/api/tutorials?locale=${locale}&filters[cubeType][$eq]=${cubeType}`)
          )
        )
      );
      assert.equal(localized[0].length, 9);
      assert.equal(localized[1].length, 9);
      assert.deepEqual(
        localized[0].map(entry => entry.documentId),
        localized[1].map(entry => entry.documentId)
      );
      for (const entries of localized) {
        for (const entry of entries) {
          assert.ok(
            entry.parts.every(part => part.image.name.startsWith(`rubiks-seed-${cubeType}-`))
          );
        }
      }
      const edgeStep = localized[0].find(entry => entry.stepNumber === 2);
      assert.ok(edgeStep.parts.every(part => part.image.url.startsWith('/uploads/')));
      assert.ok(edgeStep.videos.length >= 3);
    }
  });

  it('replaces old 3x3 images in both versions of a larger tutorial without publishing draft edits', async () => {
    const { seedTutorials } = require('../dist/src/lib/seed-tutorials.js');
    const documents = app.documents('api::tutorial.tutorial');
    const populate = { parts: { populate: { image: true } } };
    const original = await documents.findFirst({
      locale: 'pt-BR',
      filters: { slug: 'step-1-pt-br' },
      populate,
    });
    const tutorial = await documents.findFirst({
      locale: 'pt-BR',
      filters: { slug: '4x4-step-3-pt-br' },
      populate,
    });
    const { documentId } = tutorial;
    const locale = 'pt-BR';

    await documents.update({ documentId, locale, data: { description: 'Edição pendente no CMS' } });
    const draft = await documents.findOne({ documentId, locale, status: 'draft', populate });
    const published = await documents.findOne({
      documentId,
      locale,
      status: 'published',
      populate,
    });
    for (const entry of [draft, published]) {
      await app.db
        .query('tutorial.part')
        .update({ where: { id: entry.parts[0].id }, data: { image: original.parts[0].image.id } });
    }
    await app.db.query('api::tutorial.tutorial').update({
      where: { id: published.id },
      data: {
        description:
          'A partir daqui, selecione a camada Externa. As figuras do 3x3 representam o cubo reduzido: cada centro é um bloco de 2×2 e cada meio representa 2 peças que se movem juntas. A primeira camada é a inferior, e a terceira é a superior nesse modelo. Monte a cruz branca, encaixe as quinas brancas e depois os meios da segunda camada.',
      },
    });

    assert.equal((await seedTutorials(app, path.resolve(__dirname, '../..'))).refreshed, 2);
    const updatedDraft = await documents.findOne({ documentId, locale, status: 'draft', populate });
    const updatedPublished = await documents.findOne({
      documentId,
      locale,
      status: 'published',
      populate,
    });
    assert.equal(updatedDraft.description, 'Edição pendente no CMS');
    assert.equal(updatedPublished.description, published.description);
    for (const entry of [updatedDraft, updatedPublished]) {
      assert.equal(entry.parts[0].image.name, 'rubiks-seed-4x4-white-cross-yellow-center.png');
    }
    assert.equal((await seedTutorials(app, path.resolve(__dirname, '../..'))).refreshed, 0);
    await documents.update({ documentId, locale, data: { description: published.description } });
  });

  it('updates only unchanged legacy control descriptions and preserves CMS edits', async () => {
    const { seedTutorials } = require('../dist/src/lib/seed-tutorials.js');
    const documents = app.documents('api::tutorial.tutorial');
    const overview = await documents.findFirst({
      locale: 'pt-BR',
      filters: { slug: 'overview-pt-br' },
    });
    const legacy =
      'Use W, A, S, D, Q e E para mover as faces do cubo. Segure Shift para os movimentos inversos. Use as setas para girar a visualização do cubo.';
    await documents.update({
      documentId: overview.documentId,
      locale: 'pt-BR',
      status: 'published',
      data: { description: legacy },
    });
    const migrated = await seedTutorials(app, path.resolve(__dirname, '../..'));
    assert.equal(migrated.updated, 1);
    const published = await documents.findOne({
      documentId: overview.documentId,
      locale: 'pt-BR',
      status: 'published',
    });
    assert.ok(published.description.includes('comandos atuais'));
    await documents.update({
      documentId: overview.documentId,
      locale: 'pt-BR',
      status: 'published',
      data: { description: 'Conteúdo editado no CMS' },
    });
    assert.equal((await seedTutorials(app, path.resolve(__dirname, '../..'))).updated, 0);
    await documents.update({
      documentId: overview.documentId,
      locale: 'pt-BR',
      status: 'published',
      data: { description: published.description },
    });
  });
});
