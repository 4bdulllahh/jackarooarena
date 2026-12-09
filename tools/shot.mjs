// Browser check: drives the installed Edge with playwright-core and saves screenshots.
// Usage: node tools/shot.mjs <url> <out-dir> [steps...]
// Steps: eval:<js>, log:<js> (prints its value), wait:<ms>, click:<x>,<y> and move:<x>,<y> (fractions of the window), key:<Key>, shot:<name> or shot:<name>.jpg
import { chromium } from 'playwright-core';

const [url, out, ...steps] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'msedge',
  ignoreDefaultArgs: ['--hide-scrollbars'], // show them, so they can be checked
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
for (const step of steps) {
  const [kind, arg] = step.split(/:(.*)/);
  if (kind === 'wait') await page.waitForTimeout(Number(arg));
  if (kind === 'key') await page.keyboard.press(arg);
  if (kind === 'click') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.click(x * 1280, y * 720);
  }
  if (kind === 'move') {
    const [x, y] = arg.split(',').map(Number);
    await page.mouse.move(x * 1280, y * 720, { steps: 5 });
  }
  if (kind === 'eval') await page.evaluate(arg);
  if (kind === 'log') console.log(arg, '=>', JSON.stringify(await page.evaluate(arg)));
  // shot:name saves a PNG; shot:name.jpg saves a JPEG (for the README).
  if (kind === 'shot')
    await page.screenshot(
      arg.endsWith('.jpg') ? { path: `${out}/${arg}`, quality: 85 } : { path: `${out}/${arg}.png` },
    );
  if (kind === 'text')
    console.log(
      arg,
      '=>',
      await page
        .locator(arg)
        .innerText()
        .catch(() => '(none)'),
    );
}
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
