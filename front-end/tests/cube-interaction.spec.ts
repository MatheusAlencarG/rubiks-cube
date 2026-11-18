import { expect, test } from '@playwright/test';
import { mockStrapi } from './fixtures/strapi';

test('animates scrambling and solving, undoes moves, and supports face dragging', async ({
  page,
}) => {
  test.setTimeout(45000);
  await mockStrapi(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/rubicksCube');
  const stage = page.locator('[data-cube-stage]');
  const newGame = page.getByRole('button', { name: 'Nova partida', exact: true });
  const timer = page.getByRole('timer');
  await newGame.click();
  await expect(stage).toHaveAttribute('data-turn-preview', /.+/);
  await expect(newGame).toBeDisabled();
  await expect(timer).toHaveText('00:00,0');
  await expect(newGame).toBeEnabled({ timeout: 12000 });
  const read = () =>
    stage
      .locator('[data-sticker]')
      .evaluateAll(items => items.map(item => item.getAttribute('data-sticker')));
  const scrambled = await read();

  const menu = page.getByRole('region', { name: 'Movimentos do cubo', exact: true });
  await menu.getByRole('button', { name: 'Frente F', exact: true }).click();
  await expect(newGame).toBeEnabled();
  await expect.poll(read).not.toEqual(scrambled);
  await menu.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(newGame).toBeEnabled();
  await expect.poll(read).toEqual(scrambled);
  await menu.getByRole('button', { name: 'Ocultar movimentos', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'Frente F', exact: true })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Mostrar movimentos', exact: true }).click();

  await stage.scrollIntoViewIfNeeded();
  const target = await stage.locator('[data-cube-face="F"]').evaluateAll(stickers => {
    for (const sticker of stickers) {
      const bounds = sticker.getBoundingClientRect();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      if (y > 30 && y < window.innerHeight - 30 && document.elementFromPoint(x, y) === sticker)
        return { x, y };
    }
    return null;
  });
  expect(target).not.toBeNull();
  await page.mouse.move(target!.x, target!.y);
  await page.mouse.down();
  await page.mouse.move(target!.x + 65, target!.y, { steps: 10 });
  await page.mouse.up();
  await expect(newGame).toBeEnabled();
  await expect.poll(read).not.toEqual(scrambled);
  await menu.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(newGame).toBeEnabled();
  await expect.poll(read).toEqual(scrambled);

  await page.getByRole('button', { name: 'Resolver cubo', exact: true }).click();
  await expect(stage).toHaveAttribute('data-turn-preview', /.+/);
  await expect(newGame).toBeEnabled({ timeout: 14000 });
  expect(
    await stage
      .locator('[data-sticker]')
      .evaluateAll(items =>
        items.every(
          item => item.getAttribute('data-sticker') === item.getAttribute('data-cube-face')
        )
      )
  ).toBe(true);
  await expect(page.getByText(/Resolução automática usada/)).toBeVisible();
});

test('keeps a large cube uniformly scaled and places hidden-face hints outside it', async ({
  page,
}, info) => {
  await mockStrapi(page);
  await page.addInitScript(() => sessionStorage.setItem('rubiks.session.v1', 'test-jwt'));
  await page.route('**/api/account/profile', route =>
    route.fulfill({ json: { id: 1, username: 'large', email: 'large@example.test' } })
  );
  await page.route('**/api/user-settings**', route =>
    route.fulfill({
      json: {
        data: [
          {
            hintsEnabled: true,
            language: 'pt-BR',
            activePreset: {
              documentId: 'wide',
              cubeType: '3x3',
              name: 'Wide',
              appearance: {
                widthPx: 500,
                pieceRadiusPx: 42,
                transitionMs: 100,
                initialRotationX: -45,
                initialRotationY: -45,
                initialRotationZ: 0,
                frontColor: '#ff0000',
                backColor: '#ffa500',
                leftColor: '#0000ff',
                rightColor: '#008000',
                topColor: '#ffff00',
                bottomColor: '#ffffff',
              },
            },
          },
        ],
        meta: { pagination: { page: 1, pageCount: 1, total: 1 } },
      },
    })
  );
  await page.goto('/rubicksCube');
  const cube = page.locator('.cube');
  await expect(page.locator('[data-hidden-face="true"]')).toHaveCount(3);
  const scales = await cube.evaluate(element => {
    const matrix = new DOMMatrix(getComputedStyle(element.parentElement!).transform).multiply(
      new DOMMatrix(getComputedStyle(element).transform)
    );
    return [
      Math.hypot(matrix.m11, matrix.m12, matrix.m13),
      Math.hypot(matrix.m21, matrix.m22, matrix.m23),
      Math.hypot(matrix.m31, matrix.m32, matrix.m33),
    ];
  });
  expect(scales[0]).toBeCloseTo(scales[1], 4);
  expect(scales[1]).toBeCloseTo(scales[2], 4);
  await expect.poll(() => cube.evaluate(element => element.getAnimations().length)).toBe(0);
  const hint = await page.getByRole('complementary', { name: 'Dica do cubo' }).boundingBox();
  expect(hint).not.toBeNull();
  for (const marker of await page.locator('[data-hidden-face="true"]').all()) {
    const bounds = await marker.boundingBox();
    expect(bounds).not.toBeNull();
    const overlaps =
      bounds!.x < hint!.x + hint!.width &&
      bounds!.x + bounds!.width > hint!.x &&
      bounds!.y < hint!.y + hint!.height &&
      bounds!.y + bounds!.height > hint!.y;
    expect(overlaps).toBe(false);
  }
  const stage = page.locator('[data-cube-stage]');
  const menu = page.getByRole('region', { name: 'Movimentos do cubo', exact: true });
  await expect(menu).toBeInViewport({ ratio: 1 });
  for (const selector of ['html', '.pageContainer', '[data-cube-gameplay]']) {
    expect(
      await page.locator(selector).evaluate(element => element.scrollHeight - element.clientHeight)
    ).toBeLessThanOrEqual(1);
  }
  const stageBounds = (await stage.boundingBox())!;
  const cubeBounds = (await cube.boundingBox())!;
  expect(cubeBounds.y).toBeGreaterThanOrEqual(stageBounds.y);
  expect(cubeBounds.y + cubeBounds.height).toBeLessThanOrEqual(stageBounds.y + stageBounds.height);
  const panel = page.locator('.pageContainer');
  const panelBounds = await panel.boundingBox();
  const menuBounds = (await menu.boundingBox())!;
  expect(menuBounds.width).toBeLessThanOrEqual(448);
  const cubeBottom = await stage
    .locator('[data-sticker], [data-hint-face]')
    .evaluateAll(elements =>
      Math.max(...elements.map(element => element.getBoundingClientRect().bottom))
    );
  expect(cubeBottom).toBeLessThan(menuBounds.y - 4);

  await menu.getByRole('button', { name: 'Ocultar movimentos', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'Frente F', exact: true })).toHaveCount(0);
  expect(await panel.boundingBox()).toEqual(panelBounds);
  expect(await stage.boundingBox()).toEqual(stageBounds);
  await menu.getByRole('button', { name: 'Mostrar movimentos', exact: true }).click();
  await expect(menu.getByRole('button', { name: 'Frente F', exact: true })).toBeVisible();
  expect(await panel.boundingBox()).toEqual(panelBounds);
  expect(await stage.boundingBox()).toEqual(stageBounds);
  const expandedTop = (await menu.boundingBox())!.y;
  expect(
    await stage
      .locator('[data-sticker], [data-hint-face]')
      .evaluateAll(elements =>
        Math.max(...elements.map(element => element.getBoundingClientRect().bottom))
      )
  ).toBeLessThan(expandedTop - 4);
  await expect.poll(() => cube.evaluate(element => element.getAnimations().length)).toBe(0);
  await page.screenshot({ path: info.outputPath('cube-layout.png'), fullPage: true });
});

test('drags only pieces and animates view rotation with arrow keys', async ({ page }) => {
  await mockStrapi(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/rubicksCube');
  await page.getByRole('button', { name: 'Jogo livre', exact: true }).click();
  const cube = page.locator('.cube');
  await expect.poll(() => cube.evaluate(element => element.getAnimations().length)).toBe(0);
  const initial = await cube.getAttribute('style');
  const stage = page.locator('[data-cube-stage]');
  const bounds = (await stage.boundingBox())!;
  await page.mouse.move(bounds.x + 15, bounds.y + 30);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 80, bounds.y + 50, { steps: 10 });
  await page.mouse.up();
  await expect(cube).toHaveAttribute('style', initial!);

  await page.keyboard.press('ArrowRight');
  await expect(cube).not.toHaveAttribute('style', initial!);
  expect(
    await cube.evaluate(element =>
      element.getAnimations().some(animation => animation.playState === 'running')
    )
  ).toBe(true);
  await expect.poll(() => cube.evaluate(element => element.getAnimations().length)).toBe(0);

  const rotated = await cube.getAttribute('style');
  const sticker = await stage
    .locator('[data-cube-position="0,0,2"] [data-cube-face="F"]')
    .evaluateAll(stickers => {
      for (const element of stickers) {
        const rect = element.getBoundingClientRect();
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        if (document.elementFromPoint(x, y) === element) return { x, y };
      }
      return null;
    });
  expect(sticker).not.toBeNull();
  const read = () =>
    stage
      .locator('[data-sticker]')
      .evaluateAll(items => items.map(item => item.getAttribute('data-sticker')));
  const before = await read();
  await page.keyboard.down('Shift');
  await page.mouse.move(sticker!.x, sticker!.y);
  await page.mouse.down();
  await page.mouse.move(sticker!.x + 60, sticker!.y, { steps: 10 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(read).not.toEqual(before);
  await expect(cube).toHaveAttribute('style', rotated!);
});

test('hint keys travel with the cube rotation and respect reduced motion', async ({ page }) => {
  await mockStrapi(page);
  await page.addInitScript(() =>
    localStorage.setItem('rubiks.ui.v1', JSON.stringify({ hintsEnabled: true }))
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/rubicksCube');
  const marker = page.locator('[data-hint-face="F"]');
  await expect(marker.locator('kbd')).toHaveText('F');
  await expect
    .poll(() => page.locator('.cube').evaluate(element => element.getAnimations().length))
    .toBe(0);
  const initial = await marker.boundingBox();
  await page.keyboard.press('ArrowRight');
  const path = await marker.evaluate(element => {
    const animation = element.getAnimations()[0];
    if (!animation) return null;
    animation.pause();
    const duration = animation.effect!.getTiming().duration as number;
    const samples = [0, 0.5, 1].map(progress => {
      animation.currentTime = duration * progress;
      const { left, top } = getComputedStyle(element);
      return { left, top };
    });
    animation.finish();
    return { duration, samples };
  });
  expect(path).not.toBeNull();
  expect(path!.duration).toBe(500);
  expect(path!.samples[0]).not.toEqual(path!.samples[1]);
  expect(path!.samples[1]).not.toEqual(path!.samples[2]);
  await expect.poll(() => marker.boundingBox()).not.toEqual(initial);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('ArrowLeft');
  expect(await marker.evaluate(element => element.getAnimations().length)).toBe(0);
  await expect(page.locator('.cube')).toHaveCSS('transition-property', 'none');
});
