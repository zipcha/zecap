// 결산 화면을 별도 프로필의 헤드리스 크롬으로 열어 카드마다 상태와 PNG를 뽑는다 (화면 확인용).
// 먼저 서버를 띄운다: node tools/serve.mjs dist 4173
// 사용: node tools/check-recap.mjs <chrome.exe 경로> "http://127.0.0.1:4173/recap.html?demo=1" <결과 폴더>
// 결과 폴더는 저장소 밖에 둔다 (크롬 프로필과 PNG가 생긴다).
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// 네 번째 값으로 .js 파일을 주면 페이지보다 먼저 실행한다 (가짜 chrome.storage를 넣어 실제 기록처럼 볼 때).
const [chromePath, url, outdir, initScript] = process.argv.slice(2);
const port = 9333;
await mkdir(outdir, { recursive: true });

const chrome = spawn(chromePath, [
  '--headless=new',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${join(outdir, 'profile')}`,
  '--window-size=1400,900',
  '--no-first-run',
  'about:blank',
]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
  }
  if (!target) throw new Error('chrome did not start');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let seq = 0;
  const waiting = new Map();
  const problems = [];
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      problems.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const key = async (name) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name });
    await sleep(350);
  };
  const state = () =>
    evaluate(`(() => ({
      bars: [...document.querySelectorAll('#progress span')].map((b) => (b.classList.contains('on') ? 1 : 0)).join(''),
      label: document.getElementById('card').getAttribute('aria-label'),
      prevDisabled: document.getElementById('prev').disabled,
      nextDisabled: document.getElementById('next').disabled,
      links: [...document.querySelectorAll('#links a, #picks a')].map((a) => (a.getAttribute('aria-label') ?? a.textContent) + ' -> ' + a.href + ' [' + a.target + ',' + a.rel + ']'),
      side: !document.getElementById('side').hidden,
      offCenter: (() => { const r = document.getElementById('stage').getBoundingClientRect(); return Math.round(r.left + r.width / 2 - document.documentElement.clientWidth / 2); })(),
      shown: ['demo', 'mine', 'again', 'no-covers'].filter((id) => !document.getElementById(id).hidden).join(),
    }))()`);

  await send('Runtime.enable');
  await send('Page.enable');
  if (initScript) await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(initScript, 'utf8') });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Page.navigate', { url });
  await sleep(initScript ? 4000 : 1200); // 실제 표지를 받을 시간

  const count = await evaluate(`document.querySelectorAll('#progress span').length`);
  console.log('cards:', count, '| intro:', await evaluate(`document.getElementById('card').getAttribute('aria-label')`));
  await key('ArrowRight'); // 시작 화면 → 1번 카드

  for (let i = 0; i < count; i++) {
    if (/뒷면|질문/.test((await state()).label)) {
      console.log(`card ${i + 1}: ${(await state()).label}, 옆 버튼 숨김 ${await evaluate(`document.getElementById('side').hidden`)}`);
      await key('ArrowRight');
    }
    console.log(`card ${i + 1}:`, JSON.stringify(await state()));
    // 고르기 카드에서는 세 번째를 골라 본다
    const picked = await evaluate(`(() => { const b = document.querySelectorAll('#picks button'); b[2]?.click(); return b.length && [...document.querySelectorAll('#picks button')].map((x) => x.getAttribute('aria-pressed')).join(); })()`);
    if (picked) console.log('  고르기:', picked);
    const dataUrl = await evaluate(`document.getElementById('card').toDataURL('image/png')`);
    await writeFile(join(outdir, `card-${i + 1}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
    if (i === 1) {
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      await writeFile(join(outdir, 'page.png'), Buffer.from(shot.data, 'base64'));
    }
    if (i < count - 1) await key('ArrowRight');
  }

  await key('ArrowRight'); // 마지막 장에서 더 넘겨도 그대로여야 한다
  console.log('past end:', (await state()).label);
  await key('ArrowLeft');
  console.log('after ArrowLeft:', (await state()).label);
  await evaluate(`document.getElementById('prev').click()`);
  console.log('after prev click:', (await state()).label);
  await evaluate(`document.getElementById('next').click()`);
  console.log('after next click:', (await state()).label);
  await evaluate(`document.getElementById('stage').dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }))`);
  console.log('after wheel up:', (await state()).label);

  // 옆 버튼은 요약 카드에만 있으므로 거기로 가서 본다
  for (let i = 0; i < count && !(await state()).side; i++) await key('ArrowRight');
  console.log('share from:', (await state()).label);

  // 저장: 실제로 내려받지 않고, 만들어진 링크의 파일 이름과 종류만 본다
  const saved = await evaluate(`new Promise((resolve) => {
    HTMLAnchorElement.prototype.click = function () {
      fetch(this.href).then((r) => r.blob()).then((b) => resolve({ name: this.download, type: b.type, bytes: b.size }));
    };
    document.getElementById('save').click();
    setTimeout(() => resolve('no download link'), 3000);
  })`);
  console.log('save:', JSON.stringify(saved));
  // 공유: X 창은 열지 않고 주소만 받고, 복사된 이미지는 클립보드에서 다시 읽어 본다
  await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
  await send('Page.bringToFront');
  const shared = await evaluate(`(async () => {
    const opened = [];
    window.open = (url) => void opened.push(url);
    const wait = async (id) => {
      document.getElementById('shared').textContent = '';
      document.getElementById(id).click();
      for (let i = 0; i < 40 && !document.getElementById('shared').textContent; i++) await new Promise((r) => setTimeout(r, 100));
      return document.getElementById('shared').textContent;
    };
    const x = await wait('to-x');
    const story = await wait('to-story');
    const types = await navigator.clipboard.read().then(async ([item]) => {
      const bitmap = await createImageBitmap(await item.getType('image/png'));
      return bitmap.width + 'x' + bitmap.height;
    }, (e) => 'clipboard: ' + e.message);
    return { x, text: opened.map((u) => new URL(u).origin + new URL(u).pathname + ' | ' + new URL(u).searchParams.get('text')), clipboard: types, story, toApp: !document.getElementById('to-app').hidden };
  })()`);
  console.log('share:', JSON.stringify(shared));
  const shareShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(outdir, 'share.png'), Buffer.from(shareShot.data, 'base64'));

  // 시작 화면은 확장 안에서만 뜨므로, 생김새만 보려고 억지로 꺼내 찍는다
  await evaluate(`(() => {
    for (const id of ['viewer', 'side']) document.getElementById(id).hidden = true;
    document.getElementById('start').hidden = false;
    document.getElementById('meter').hidden = false;
    document.getElementById('meter').max = 100;
    document.getElementById('meter').value = 40;
    document.getElementById('status').textContent = '턴 수를 세는 중… 430 / 1,074';
  })()`);
  const startShot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(outdir, 'start.png'), Buffer.from(startShot.data, 'base64'));

  console.log('problems:', JSON.stringify(problems));
  ws.close();
} finally {
  chrome.kill();
}
