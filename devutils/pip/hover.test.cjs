// Run with Node and Playwright's headed Chromium from the Helium repo root.
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');

const player = `<style>body {margin:0} video {width:480px;height:270px}
  #controls {position:absolute;inset:0;width:480px;height:270px}</style>
  <div><video autoplay muted></video><div id="controls"></div></div>
  <script>
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const context = canvas.getContext('2d');
    setInterval(() => context.fillRect(0,0,480,270), 60);
    document.querySelector('video').srcObject = canvas.captureStream(10);
  </script>`;

(async () => {
  const dir = path.resolve('chromium/chrome/browser/resources/helium_pip');
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(req.url === '/embed' ? '<iframe width="500" height="300" src="/"></iframe>' : player);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const bundled = process.env.HELIUM_BUNDLED === '1';
  let browser;
  try {
    browser = await chromium.launchPersistentContext('', {
      headless: false,
      executablePath: process.env.HELIUM_BINARY,
      ignoreDefaultArgs: ['--disable-extensions', '--disable-component-extensions-with-background-pages'],
      args: bundled ? [] : ['--disable-extensions-except=' + dir, '--load-extension=' + dir],
    });
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    const afterPaint = () => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (const route of ['/', '/embed', '/shadow', '/no-hit']) {
      await page.goto(url + route);
      const frame = page.frames().at(-1);
      await frame.waitForFunction(() => document.querySelector('video').videoWidth);
      if (route === '/no-hit') {
        await frame.locator('video').evaluate(el => el.style.pointerEvents = 'none');
      }
      if (route === '/shadow') {
        await frame.evaluate(() => {
          const host = document.createElement('div');
          document.body.append(host);
          host.attachShadow({mode: 'open'}).append(
              document.querySelector('style').cloneNode(true),
              document.querySelector('video'), document.querySelector('#controls'));
        });
      }
      const overlay = frame.locator('#controls');
      const control = frame.locator('[popover]:popover-open');
      const video = frame.locator('video');
      if (route === '/') {
        for (const shadow of [false, true]) {
          await frame.evaluate(shadow => {
            const host = document.createElement('div');
            const dialog = document.createElement('div');
            dialog.role = 'dialog';
            dialog.style.cssText = 'position:fixed;inset:0;background:white';
            document.body.append(host);
            (shadow ? host.attachShadow({mode: 'open'}) : host).append(dialog);
          }, shadow);
          await page.mouse.move(700, 500);
          await page.mouse.move(150, 150);
          await frame.evaluate(afterPaint);
          assert.equal(await control.count(), 0);
          await frame.getByRole('dialog').evaluate(el => el.remove());
        }
        await overlay.hover();
        await control.waitFor();
        await page.bringToFront();
        await page.keyboard.press('Tab');
        await page.waitForTimeout(2700);
        assert.equal(await frame.evaluate(() => document.activeElement.matches(':popover-open')), true);
        await page.keyboard.press('Enter');
        await frame.waitForFunction(() => !!document.pictureInPictureElement);
        await frame.evaluate(() => document.exitPictureInPicture());
      }
      for (const disabled of [false, true]) {
        await video.evaluate((el, value) => el.disablePictureInPicture = value, disabled);
        await page.mouse.move(700, 500);
        await overlay.hover();
        await control.waitFor();
        assert.equal(await video.evaluate(el => el.disablePictureInPicture), disabled);
        await control.click();
        await frame.waitForFunction(() => !!document.pictureInPictureElement);
        assert.equal(await control.count(), 0);
        await page.mouse.move(700, 500);
        await frame.evaluate(() => document.exitPictureInPicture());
        await frame.evaluate(afterPaint);
        assert.equal(await video.evaluate(el => el.disablePictureInPicture), disabled);
      }
      await video.evaluate(el => {
        el.disablePictureInPicture = false;
        el.style.cssText = 'width:100px;height:60px';
      });
      await page.mouse.move(700, 500);
      await overlay.hover({position: {x: 40, y: 30}});
      await frame.evaluate(afterPaint);
      assert.equal(await control.count(), 0);
      console.log('PASS', route, 'custom overlay, PiP entry, disabled player, small preview');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
