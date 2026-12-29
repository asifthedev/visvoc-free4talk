/* Plays the app in the test room with real windows and takes pictures.
 *   node scripts/test-browser.mjs <playwright-core folder> <pictures folder> */
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const [, , pw, dir] = process.argv;
const { chromium } = createRequire(path.join(path.resolve(pw), 'package.json'))(path.resolve(pw));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1700, height: 720 } });
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n, p = page) => p.screenshot({ path: path.join(dir, `f4t-${n}.png`) });
try {
  await page.goto('http://localhost:3456/?people=3');
  const p = Object.fromEntries(['p1', 'p2', 'p3'].map((id) => [id, page.frame({ name: id })]));
  for (const f of Object.values(p))
    await f.locator('#count', { hasText: '3 here' }).waitFor({ timeout: 15000 });

  await p.p2.locator('#search').fill('suitcase');
  await p.p2.locator('.row', { hasText: 'suitcase' }).first().click();
  await p.p2.getByRole('button', { name: 'Show to everyone' }).click();
  for (const id of ['p1', 'p3']) await p[id].locator('#card h2', { hasText: 'suitcase' }).waitFor();
  await p.p3.locator('#card .shared iframe').waitFor();
  await page.waitForTimeout(400);
  await shot('1-shown');

  await p.p3.locator('#tab-game').click();
  await p.p3.getByRole('button', { name: 'Start the game' }).click();
  await p.p1.locator('#hint').waitFor();
  const word = await p.p3.locator('.secret h2').textContent();
  assert(!(await p.p1.locator('body').innerText()).includes(`\n${word}\n`));
  assert(
    !(await page.evaluate(
      (w) =>
        log.some((m) => m.to !== 'p3' && m.data.type === 'STATE' && m.data.state.game?.word === w),
      word,
    )),
    'word leaked',
  );
  await p.p1.locator('#guess').fill('banana split');
  await p.p1.locator('#guess').press('Enter');
  await p.p1.locator('#wrong', { hasText: 'is not it' }).waitFor();
  await page.waitForTimeout(400);
  await shot('2-play');
  await p.p2.locator('#guess').fill(word.toUpperCase());
  await p.p2.locator('#guess').press('Enter');
  await p.p1.locator('.lead', { hasText: 'got it!' }).waitFor();
  await page.waitForTimeout(400);
  await shot('3-reveal');

  await p.p3.getByRole('button', { name: 'Next round' }).click();
  await p.p1.locator('.who button').first().waitFor();
  await p.p1.locator('.who button').first().click(); // the name frame must not swallow the click
  await p.p2.locator('.lead', { hasText: 'got it!' }).waitFor();
  await page.locator('.seat', { hasText: 'p2 GUEST' }).getByText('Minimize').click();
  await p.p2.locator('#mini strong').waitFor();
  await shot('4-mini');

  await page.locator('.seat', { hasText: 'p3 GUEST' }).getByText('Leave').click();
  await p.p1.locator('#count', { hasText: '2 here' }).waitFor();
  await p.p1.getByRole('button', { name: 'End the game' }).click();
  await p.p1.locator('h2', { hasText: 'Final scores' }).waitFor();
  await page.waitForTimeout(300);
  await shot('5-scores');
  await page.evaluate(() => room.add('p4', 'GUEST'));
  await page.locator('iframe[name=p4]').waitFor();
  await page.waitForTimeout(300);
  const p4 = page.frame({ name: 'p4' });
  await p4.locator('#count', { hasText: '3 here' }).waitFor();
  await page.locator('.seat', { hasText: 'p1 OWNER' }).getByText('Leave').click();
  await p4.locator('#notice', { hasText: 'has left' }).waitFor();
  await p4.getByRole('button', { name: 'Another word' }).click();

  // On its own, at several sizes.
  for (const [w, hgt] of [
    [1100, 700],
    [390, 780],
    [320, 560],
  ]) {
    const solo = await browser.newPage({ viewport: { width: w, height: hgt } });
    solo.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await solo.goto('http://localhost:3456/visvoc-words/');
    await solo.locator('#card img').first().waitFor();
    await solo.waitForTimeout(400);
    assert(
      await solo.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `sideways scroll at ${w}`,
    );
    const clear = () =>
      solo.evaluate(
        () =>
          document.querySelector('footer').getBoundingClientRect().top >=
            document.querySelector('main').getBoundingClientRect().bottom - 1 &&
          document.querySelector('main').scrollHeight -
            document.querySelector('main').clientHeight <=
            (innerWidth < 760 ? 1 : 1e4),
      );
    assert(await clear(), `credits cover the page at ${w}`);
    await shot(`6-solo-${w}`, solo);
    await solo.locator('#tab-game').click();
    await shot(`7-lobby-${w}`, solo);
    await solo.close();
  }
  assert.deepEqual(errors, []);
  console.log('Browser checks passed; secret word was:', word);
} catch (e) {
  await shot('fail').catch(() => {});
  console.log('errors:', errors);
  throw e;
} finally {
  await browser.close();
}
