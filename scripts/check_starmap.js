#!/usr/bin/env node
// Run against a Jekyll preview or the deployed homepage. Playwright is test-only.
const assert = require('node:assert/strict');
const { chromium, firefox, webkit, devices } = require('playwright');
const corpus = require('../_data/research_theme_scores.json');
const url = process.argv[2] || 'http://127.0.0.1:4000/';
const themes = corpus.concepts.filter(c => c.kind === 'theme').map(c => ({
  title: c.label,
  ids: corpus.sources.filter(p => c.paper_scores[p.id] >= .12)
    .sort((a, b) => c.paper_scores[b.id] - c.paper_scores[a.id] || b.year - a.year || a.id.localeCompare(b.id))
    .map(p => p.id)
})).sort((a, b) => b.ids.length - a.ids.length);

async function check(engine, profile, options) {
  const browser = await engine.launch(engine === chromium ? {channel: process.env.CHROME_CHANNEL} : {});
  try {
    const page = await browser.newPage({...options, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(10000);
    const map = page.locator('#vos-keyword-map');
    const select = page.locator('#vos-term-select');
    const panel = page.locator('#topic-papers');
    const list = panel.locator('.topic-papers__list');
    const heading = panel.locator('h2');
    const visibleIds = () => list.locator('article:visible').evaluateAll(cards => cards.map(c => c.dataset.paperId));
    const centerMap = () => map.evaluate(el => el.scrollIntoView({block: 'center', behavior: 'instant'}));
    await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 30000});
    await centerMap();
    const nodes = map.locator('path.vos-node');
    await nodes.first().waitFor();
    assert.equal(await nodes.count(), themes.length);
    for (const {title, ids} of themes) {
      await select.selectOption({label: title});
      assert.equal(await heading.innerText(), title);
      assert.deepEqual(await visibleIds(), ids);
      assert.equal(await list.evaluate(el => el.scrollTop), 0);
      await list.evaluate(el => el.scrollTop = 125);
    }
    await select.selectOption('');
    await panel.waitFor({state: 'hidden'});
    await centerMap();
    const star = map.getByRole('button', {name: themes[0].title + ','});
    await star.focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await visibleIds(), themes[0].ids);
    await page.keyboard.press('Escape');
    assert.ok(await star.evaluate(node => node === document.activeElement));

    if (!options.isMobile) {
      await centerMap();
      const pos = await star.boundingBox();
      await page.mouse.move(pos.x + pos.width / 2, pos.y + pos.height / 2);
      await panel.waitFor({state: 'visible'});
      await star.click();
      const start = await page.evaluate(() => scrollY);
      await page.mouse.wheel(0, 210);
      await page.waitForFunction(() => document.querySelector('.topic-papers__list').scrollTop > 0);
      await list.evaluate(el => el.scrollTop = el.scrollHeight);
      await list.hover();
      await page.mouse.wheel(0, 220);
      await page.keyboard.press('PageDown');
      await page.keyboard.press('Space');
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => scrollY), start);
      assert.equal(await heading.innerText(), themes[0].title);
      await page.mouse.click(3, 115);
      await panel.waitFor({state: 'hidden'});
    }

    // Closing a PDF by its backdrop must dismiss only the top layer.
    await select.selectOption({label: themes[0].title});
    const paper = list.locator('article:visible').filter({has: page.locator('[data-pdf-reader-open]')}).first();
    const activate = control => options.isMobile ? control.tap() : control.click();
    await activate(paper.locator('.publication-abstract-toggle'));
    await activate(paper.locator('[data-pdf-reader-open]'));
    const reader = page.locator('[data-pdf-reader]');
    await reader.locator('canvas').first().waitFor({timeout: 30000});
    if (options.isMobile) await page.touchscreen.tap(2, 4);
    else await page.mouse.click(2, 4);
    await reader.waitFor({state: 'hidden'});
    assert.ok(await panel.isVisible());
    assert.equal(await heading.innerText(), themes[0].title);

    // The dropdown must also work when the chart library is unavailable.
    await page.route('**/d3@*/dist/d3.min.js', route => route.abort());
    await page.reload({waitUntil: 'domcontentloaded'});
    await centerMap();
    await page.locator('#research-keyword-previews .map-shell').waitFor({state: 'hidden'});
    await select.selectOption({label: themes[0].title});
    assert.deepEqual(await visibleIds(), themes[0].ids);
    assert.deepEqual(errors, []);
    console.log(profile, 'passed');
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const engine of [chromium, firefox, webkit]) {
    await check(engine, engine.name(), {viewport: {width: 1280, height: 800}});
  }
  await check(webkit, 'iPhone emulation', devices['iPhone 13']);
  await check(chromium, 'Android emulation', devices['Pixel 7']);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
