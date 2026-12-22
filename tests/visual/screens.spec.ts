import { expect, test } from '@playwright/test';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { fixture } from './fixture';

async function capture(page: Page, testInfo: TestInfo, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready);
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, fullPage, animations: 'disabled', caret: 'hide', scale: 'css' });
  await testInfo.attach(name, { path, contentType: 'image/png' });
  const dimensions = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    contentWidth: document.documentElement.scrollWidth,
  }));
  expect.soft(dimensions.contentWidth, `${name}: horizontal overflow`).toBeLessThanOrEqual(dimensions.width + 1);
}

async function expectScreenGutter(locator: Locator) {
  const edges = await locator.evaluate((element) => {
    const screen = element.closest('.screen')!.getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return { left: bounds.left - screen.left, right: screen.right - bounds.right };
  });
  expect(edges.left).toBeGreaterThanOrEqual(15);
  expect(edges.right).toBeGreaterThanOrEqual(15);
}

async function swipeBack(page: Page) {
  await page.evaluate(() => {
    const target = document.elementFromPoint(10, 200)!;
    const dispatch = (type: string, x: number, y: number) => {
      const event = new Event(type, { bubbles: true });
      const touch = { clientX: x, clientY: y };
      Object.defineProperties(event, {
        touches: { value: type === 'touchend' ? [] : [touch] },
        changedTouches: { value: [touch] },
      });
      target.dispatchEvent(event);
    };
    dispatch('touchstart', 10, 200);
    dispatch('touchmove', 60, 202);
    dispatch('touchend', 125, 204);
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`screens · ${theme}`, async ({ page }, testInfo) => {
    await page.addInitScript(() => { Math.random = () => 0.3; });
    await page.clock.setFixedTime(new Date('2026-12-22T12:00:00+03:00'));
    await page.goto('./#/settings');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('tab', { name: 'Тёмная' })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: theme === 'light' ? 'Светлая' : 'Тёмная' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await page.locator('input[type=file]').first().setInputFiles({
      name: 'visual-test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await capture(page, testInfo, '01-import');
    await dialog.getByRole('button', { name: 'Добавить новое' }).click();
    await expect(dialog).toBeHidden();
    await capture(page, testInfo, '02-settings');

    await page.getByRole('button', { name: /Статистика/ }).click();
    await expect(page.getByText('Борщ', { exact: true }).first()).toBeVisible();
    await capture(page, testInfo, '03-statistics', true);
    for (const date of await page.locator('.top-row__date').all()) {
      expect((await date.boundingBox())!.width).toBeGreaterThan(100);
    }
    expect(await page.locator('.bar-row .bar__fill').first().evaluate((bar) => bar.getBoundingClientRect().width)).toBe(0);

    await page.goto('./#/ideas');
    await page.getByRole('tab', { name: 'Основное' }).click();
    await expect(page.getByRole('button', { name: 'Принято!' })).toBeVisible();
    await expectScreenGutter(page.getByRole('button', { name: /Быстро/ }));
    await expectScreenGutter(page.getByRole('button', { name: /Новенькое/ }));
    await capture(page, testInfo, '04-ideas');
    const acceptButton = await page.getByRole('button', { name: 'Принято!' }).boundingBox();
    const nav = await page.locator('.bottom-nav').boundingBox();
    expect(acceptButton!.y + acceptButton!.height).toBeLessThanOrEqual(nav!.y);
    const suggestion = page.locator('.idea-card__dish');
    const cardHeight = (await page.locator('.idea-card').boundingBox())!.height;
    const names = new Set<string>();
    for (let i = 0; i < 8; i++) {
      names.add((await suggestion.locator('span').first().textContent())!);
      await page.getByRole('button', { name: 'Другая идея' }).click();
      expect((await page.locator('.idea-card').boundingBox())!.height).toBeCloseTo(cardHeight, 0);
    }
    expect(names.size).toBe(8);
    const suggestedName = (await suggestion.locator('span').first().textContent())!;
    await suggestion.click();
    await expect(page.getByLabel('Название')).toHaveValue(suggestedName);
    await swipeBack(page);
    await expect(page).toHaveURL(/#\/ideas$/);
    await expect(suggestion).toContainText(suggestedName);
    await page.getByRole('button', { name: /Показать ещё/ }).click();
    await capture(page, testInfo, '05-expanded-ideas', true);
    await page.getByRole('button', { name: 'Запечённая рыба с овощами и картофелем', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Запечённая рыба с овощами и картофелем' })).toBeVisible();
    await capture(page, testInfo, '05b-long-name');
    await page.getByRole('button', { name: 'Принято!' }).click();
    const decided = page.getByRole('button', { name: 'Отменить выбор' });
    await expect(page.getByRole('status')).toHaveText('Решено ✓');
    expect((await page.locator('.idea-card').boundingBox())!.height).toBeCloseTo(cardHeight, 0);
    await expect(decided).toBeVisible();
    await expect(decided).toBeInViewport();
    await capture(page, testInfo, '06-decision');
    await page.getByRole('tab', { name: 'Супы' }).click();
    await expect(page.getByRole('heading', { name: 'Гороховый суп' })).toBeVisible();
    await capture(page, testInfo, '06b-soups');
    await page.locator('.idea-card__dish').click();
    await expect(page.getByLabel('Название')).toHaveValue('Гороховый суп');
    await expect(page.getByRole('button', { name: 'Супы' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Основное' })).toHaveAttribute('aria-pressed', 'false');
    await swipeBack(page);
    await page.getByRole('tab', { name: 'Салаты' }).click();
    await expect(page.getByRole('heading', { name: 'Овощной салат' })).toBeVisible();
    await capture(page, testInfo, '07-salads');
    await page.getByRole('button', { name: /Новенькое/ }).click();
    await expect(page.getByText('Нет подходящих блюд')).toBeVisible();
    await capture(page, testInfo, '08-empty-filter');

    await page.getByRole('link', { name: /К чаю/ }).click();
    await expect(page.getByRole('button', { name: /Сырники/ }).first()).toBeVisible();
    const search = page.getByRole('searchbox', { name: 'Найти блюдо' });
    await expectScreenGutter(search);
    await expectScreenGutter(page.getByRole('button', { name: 'Десерты' }));
    expect((await page.locator('.search').boundingBox())!.height).toBeLessThanOrEqual(48);
    const add = page.getByRole('button', { name: 'Добавить блюдо' });
    const addBounds = (await add.boundingBox())!;
    const bottomNav = (await page.locator('.bottom-nav').boundingBox())!;
    expect(addBounds.width).toBe(addBounds.height);
    expect(bottomNav.y - addBounds.y - addBounds.height).toBeCloseTo(12, 0);
    expect(addBounds.x + addBounds.width).toBeCloseTo(bottomNav.x + bottomNav.width, 0);
    await capture(page, testInfo, '09-collection');
    await swipeBack(page);
    await expect(page).toHaveURL(/#\/ideas$/);
    await expect(page.getByText('Нет подходящих блюд')).toBeVisible();
    await page.getByRole('link', { name: /К чаю/ }).click();
    await expect(page.getByRole('button', { name: 'Десерты' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Десерты' }).click();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const lastRow = (await page.locator('.collection-row').last().boundingBox())!;
    expect(lastRow.y + lastRow.height).toBeLessThanOrEqual((await add.boundingBox())!.y);
    await capture(page, testInfo, '09b-collection-end');
    await page.getByRole('button', { name: 'Десерты' }).click();
    await page.getByRole('button', { name: /Сырники/ }).first().click();
    await expect(page.getByLabel('Название')).toHaveValue('Сырники');
    await capture(page, testInfo, '10-dish-form', true);
    await page.getByLabel('Заметка').scrollIntoViewIfNeeded();
    await capture(page, testInfo, '10b-dish-form-end');
    await page.getByRole('button', { name: 'Изменить обложку' }).click();
    await expect(page.getByText('Обложка блюда')).toBeVisible();
    await capture(page, testInfo, '11-cover-picker', true);
    await page.getByRole('button', { name: 'Мороженое' }).scrollIntoViewIfNeeded();
    await capture(page, testInfo, '11b-cover-picker-end');
    await page.getByRole('button', { name: 'Готово' }).click();
    await page.getByRole('button', { name: 'Назад' }).click();
    await page.getByRole('button', { name: 'Добавить блюдо' }).click();
    await expect(page.getByLabel('Название')).toBeVisible();
    await capture(page, testInfo, '12-new-dish', true);
  });
}

test('Подача блюда и отмена выбора', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./#/settings');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'serving.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Добавить новое' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('./#/ideas');
  await page.getByRole('tab', { name: 'Основное' }).click();
  const dish = page.locator('.idea-card__dish');
  const first = await dish.innerText();
  const accept = page.getByRole('button', { name: 'Принято!' });
  await page.getByRole('button', { name: 'Другая идея' }).click();
  await expect(page.locator('.serving-lid')).toBeVisible();
  await expect(accept).toBeDisabled();
  await expect(accept).toBeEnabled();
  await expect(dish).not.toHaveText(first);
  await expect(page.locator('.serving-lid')).toHaveCount(0);
  await expect(page.locator('.serving-dish [class]').first()).not.toHaveCSS('animation-name', 'none');
  await accept.click();
  await expect(page.locator('.decision-stamp')).toHaveCSS('animation-name', 'stamp');
  await page.getByRole('button', { name: 'Отменить выбор' }).click();
  await expect(accept).toBeEnabled();
  await expect(page.locator('.decision-stamp')).toHaveCount(0);
});

test('Отдельный список «Хочу попробовать»', async ({ page }, testInfo) => {
  await page.goto('./#/settings');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'wishlist.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole('dialog').getByRole('button', { name: 'Добавить новое' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.goto('./#/ideas');
  const nav = page.getByRole('navigation');
  const wishlist = nav.getByRole('link', { name: 'Хочу попробовать' });
  const mine = nav.getByRole('link', { name: 'Мои блюда' });
  await expect(nav.getByRole('link')).toHaveCount(3);
  await page.getByRole('link', { name: /Что-то новое/ }).click();
  await expect(wishlist).toHaveAttribute('aria-current', 'page');
  const rows = page.locator('.dish-row__name');
  const soup = 'Тыквенный суп с имбирём';
  await expect(rows).toHaveText([soup]);
  const iconTops = await nav.locator('svg').evaluateAll((icons) => icons.map((icon) => icon.getBoundingClientRect().top));
  expect(Math.max(...iconTops) - Math.min(...iconTops)).toBeLessThan(1);
  await capture(page, testInfo, '13-wishlist');
  await mine.click();
  await expect(rows.filter({ hasText: 'Сырники' })).toBeVisible();
  await expect(rows.filter({ hasText: soup })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Хочу попробовать' })).toHaveCount(0);
  await wishlist.click();
  await page.getByRole('searchbox').fill('тыкв');
  await expect(page).toHaveURL(/#\/try\?q=/);
  await expect(rows).toHaveText([soup]);
  await page.getByRole('searchbox').clear();
  await page.getByRole('button', { name: 'В мои блюда: ' + soup }).click();
  await expect(page.getByText(/Здесь пока пусто/)).toBeVisible();
  await mine.click();
  await expect(rows.filter({ hasText: soup })).toBeVisible();
  await page.getByText('Отменить последнее изменение').click();
  await expect(rows.filter({ hasText: soup })).toHaveCount(0);
  await page.goto('./#/dishes?try=1');
  await expect(rows).toHaveText([soup]);
  await page.getByRole('button', { name: 'Десерты' }).click();
  await expect(page).toHaveURL(/#\/try\?category=desserts$/);
  await page.getByRole('button', { name: 'Добавить блюдо' }).click();
  await expect(page.getByRole('button', { name: 'Хочу попробовать' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Название').fill('Манговый мусс');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(rows).toHaveText(['Манговый мусс']);
  await expect(wishlist).toHaveAttribute('aria-current', 'page');
});
