const { test, expect, chromium } = require('@playwright/test');
const path = require('node:path');

const extensionPath = path.resolve(__dirname, '../extension');
const fixture = `<!doctype html><html><body>
  <ytd-masthead><button id="avatar-btn"></button></ytd-masthead>
  <ytd-watch-flexy video-id="video000001">
    <div id="movie_player"><video class="html5-main-video"></video></div>
    <ytd-watch-metadata><segmented-like-dislike-button-view-model>
      <like-button-view-model><button aria-pressed="false">Curtir</button></like-button-view-model>
      <dislike-button-view-model><button aria-pressed="false">Não curtir</button></dislike-button-view-model>
    </segmented-like-dislike-button-view-model></ytd-watch-metadata>
  </ytd-watch-flexy>
  <script>
    const player = document.querySelector('#movie_player'), video = player.querySelector('video');
    window.videoId = 'video000001'; window.position = 0; window.playing = true; window.clicks = 0;
    player.getVideoData = () => ({video_id: window.videoId});
    for (const [key, get] of Object.entries({duration: () => 100, currentTime: () => window.position, paused: () => !window.playing, seeking: () => false, readyState: () => 4}))
      Object.defineProperty(video, key, {get, configurable: true});
    const like = document.querySelector('like-button-view-model button');
    like.addEventListener('click', () => { window.clicks++; like.setAttribute('aria-pressed', 'true'); });
    window.tick = n => { window.position = n; video.dispatchEvent(new Event('timeupdate')); };
  </script></body></html>`;
let context, worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`] });
  [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent('serviceworker');
  await context.route('https://www.youtube.com/**', route => route.fulfill({ contentType: 'text/html', body: fixture }));
});
test.afterAll(async () => { await context?.close(); });
test.beforeEach(async () => { await worker.evaluate(() => chrome.storage.local.remove('autoLike')); });

async function open() {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=video000001');
  await page.waitForTimeout(250);
  return page;
}

test('ativa por padrão ao chegar à metade e preserva mudança manual', async () => {
  const page = await open();
  await page.evaluate(() => window.tick(49));
  expect(await page.evaluate(() => window.clicks)).toBe(0);
  await page.evaluate(() => window.tick(50));
  await expect.poll(() => page.evaluate(() => window.clicks)).toBe(1);
  await page.evaluate(() => { document.querySelector('like-button-view-model button').setAttribute('aria-pressed', 'false'); window.tick(80); });
  expect(await page.evaluate(() => window.clicks)).toBe(1);
  await page.close();
});

test('respeita like ou dislike existente e não reage a anúncio ou vídeo divergente', async () => {
  for (const kind of ['like', 'dislike', 'ad', 'identity']) {
    const page = await open();
    await page.evaluate(kind => {
      if (kind === 'like' || kind === 'dislike') document.querySelector(kind + '-button-view-model button').setAttribute('aria-pressed', 'true');
      if (kind === 'ad') document.querySelector('#movie_player').classList.add('ad-showing');
      if (kind === 'identity') window.videoId = 'other000001';
      window.tick(60);
    }, kind);
    expect(await page.evaluate(() => window.clicks)).toBe(0);
    await page.close();
  }
});

test('espera a navegação terminar e acompanha o próximo vídeo', async () => {
  const page = await open();
  await page.evaluate(() => {
    document.dispatchEvent(new Event('yt-navigate-start'));
    history.pushState({}, '', '/watch?v=video000002');
    window.videoId = 'video000002';
    document.querySelector('ytd-watch-flexy').setAttribute('video-id', window.videoId);
    window.tick(60);
  });
  expect(await page.evaluate(() => window.clicks)).toBe(0);
  await page.evaluate(() => { document.dispatchEvent(new Event('yt-navigate-finish')); window.tick(61); });
  await expect.poll(() => page.evaluate(() => window.clicks)).toBe(1);
  await page.close();
});

test('aguarda reprodução e reação reconhecível', async () => {
  const page = await open();
  await page.evaluate(() => { window.playing = false; window.tick(60); });
  expect(await page.evaluate(() => window.clicks)).toBe(0);
  await page.evaluate(() => { window.playing = true; document.querySelector('dislike-button-view-model button').removeAttribute('aria-pressed'); window.tick(61); });
  expect(await page.evaluate(() => window.clicks)).toBe(0);
  await page.evaluate(() => { document.querySelector('dislike-button-view-model button').setAttribute('aria-pressed', 'false'); window.tick(62); });
  await expect.poll(() => page.evaluate(() => window.clicks)).toBe(1);
  await page.close();
});

test('preferência no painel persiste e mudanças afetam a aba aberta', async () => {
  const page = await open();
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${worker.url().split('/')[2]}/popup.html`);
  const option = popup.locator('#auto-like');
  await expect(option).toBeEnabled();
  await expect(option).toBeChecked();
  await option.uncheck();
  await expect.poll(() => worker.evaluate(async () => (await chrome.storage.local.get('autoLike')).autoLike)).toBe(false);
  await page.waitForTimeout(100);
  await page.evaluate(() => window.tick(60));
  expect(await page.evaluate(() => window.clicks)).toBe(0);
  await popup.reload();
  await expect(option).not.toBeChecked();
  await option.check();
  await expect.poll(() => worker.evaluate(async () => (await chrome.storage.local.get('autoLike')).autoLike)).toBe(true);
  await page.waitForTimeout(100);
  await page.evaluate(() => window.tick(61));
  await expect.poll(() => page.evaluate(() => window.clicks)).toBe(1);
  await popup.close(); await page.close();
});
