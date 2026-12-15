// 카드가 공개되는 과정을 시간마다 찍어 본다 (화면 확인용). 먼저 서버를 띄운다: node tools/serve.mjs dist 4173
// 사용: node tools/check-motion.mjs <chrome.exe 경로> <주소> <결과 폴더> [먼저 실행할 .js]
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [chromePath, url, outdir, initScript] = process.argv.slice(2);
const port = 9335;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await mkdir(outdir, { recursive: true });
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(outdir, 'profile')}`, '--window-size=1400,900', '--no-first-run', 'about:blank']);

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
    } catch {}
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0;
  const waiting = new Map();
  const problems = [];
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) waiting.get(msg.id)?.(msg);
    else if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description);
  };
  const send = (method, params = {}) => new Promise((r) => (waiting.set(++seq, (m) => r(m.result)), ws.send(JSON.stringify({ id: seq, method, params }))));
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  if (initScript) await send('Page.addScriptToEvaluateOnNewDocument', { source: await readFile(initScript, 'utf8') });
  await send('Page.navigate', { url });
  await sleep(initScript ? 3000 : 1000);

  // 페이지 안에서 시간을 재며 작은 사진을 모은다. 밖에서 찍으면 찍는 시간만큼 늦어진다
  const sheet = await evaluate(`(async () => {
    const card = document.getElementById('card');
    const [W, H] = [216, 384];
    const rows = [];
    const label = () => card.getAttribute('aria-label');
    const shoot = async (times) => {
      const start = performance.now();
      const row = [];
      for (const at of times) {
        while (performance.now() - start < at) await new Promise(requestAnimationFrame);
        const c = document.createElement('canvas');
        [c.width, c.height] = [W, H];
        c.getContext('2d').drawImage(card, 0, 0, W, H);
        row.push([c, at, label()]);
      }
      rows.push(row);
    };
    const go = () => document.getElementById('next').click();
    await shoot([0, 400, 800]);
    const log = [];
    for (let guard = 0; guard < 20; guard++) {
      if (document.getElementById('next').disabled) break;
      const before = label();
      go();
      await new Promise((r) => setTimeout(r, 300));
      log.push(before + ' → ' + label());
      document.querySelectorAll('#picks button')[1]?.click();
      await shoot(/뒷면|질문/.test(label()) ? [0, 300] : [0, 400, 900, 1400, 2000, 2600, 3700]);
    }
    // 건너뛰기: 1번 카드로 돌아가면 이미 본 카드라 바로 다 보인다
    const out = document.createElement('canvas');
    out.width = 7 * (W + 6);
    out.height = rows.length * (H + 6);
    const x = out.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, out.width, out.height);
    rows.forEach((row, r) => row.forEach(([c, at], i) => (x.drawImage(c, i * (W + 6), r * (H + 6)), (x.fillStyle = '#0f0'), (x.font = '14px sans-serif'), x.fillText(at + 'ms', i * (W + 6) + 4, r * (H + 6) + 14))));
    return { image: out.toDataURL('image/jpeg', 0.88), log };
  })()`);
  await writeFile(join(outdir, 'motion.jpg'), Buffer.from(sheet.image.split(',')[1], 'base64'));
  console.log(sheet.log.join('\n'));

  // 새로 열어서: 공개 중에 한 번 더 누르면 바로 끝나고, 그림 그리는 데 드는 시간도 잰다
  await send('Page.navigate', { url });
  await sleep(1500);
  const skip = await evaluate(`(async () => {
    const next = document.getElementById('next');
    const label = () => document.getElementById('card').getAttribute('aria-label');
    const links = () => document.querySelectorAll('#picks a').length;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const steps = [];
    next.click(); await wait(100); next.click(); await wait(50); next.click(); await wait(50); next.click(); await wait(300);
    next.click(); await wait(50);
    const frames = [];
    next.click();
    for (let last = performance.now(), i = 0; i < 90; i++) { await new Promise(requestAnimationFrame); const now = performance.now(); frames.push(now - last); last = now; }
    frames.sort((a, b) => a - b);
    steps.push(['3번 공개 중 화면 간격(ms)', '중간 ' + frames[45].toFixed(1), '느린 5% ' + frames[85].toFixed(1)]);
    // 마지막 카드의 링크는 다 공개된 뒤에 나온다
    for (let i = 0; i < 30 && !label().endsWith('7 / 7'); i++) { next.click(); await wait(100); }
    steps.push(['마지막 카드 공개 중', label(), '링크 ' + links()]);
    next.click(); await wait(50);
    steps.push(['한 번 더', label(), '링크 ' + links()]);
    return steps;
  })()`);
  for (const step of skip) console.log(step.join(' | '));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(outdir, 'page.png'), Buffer.from(shot.data, 'base64'));
  console.log('problems:', JSON.stringify(problems));
  ws.close();
} finally {
  chrome.kill();
}
