#!/usr/bin/env node
// Repeatable emulator demo (spec User Story 5). Sends the synthetic Banque Misr set as real SMS through
// the emulator console, so the app's SMS_RECEIVED receiver, sealing, background worker, standalone
// Hermes parser and SQLCipher ledger all run exactly as for a real message.
//
//   node tools/emulator-demo.mjs                 setup → lock → send set → replay → review cases → screenshot
//   node tools/emulator-demo.mjs --pin 1111      same, with a real PIN lock during delivery (removed after)
//   node tools/emulator-demo.mjs --empty         clear app data → open → screenshot the real empty state
//
// Requires: a running emulator with the development build installed (pnpm --filter @instashot/mobile android)
// and Metro running for the dev client UI (pnpm --filter @instashot/mobile start).
// This is emulator SMS injection, not a real bank SMS on a physical phone.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const PACKAGE = 'app.instashot';
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const corpus = JSON.parse(readFileSync(join(root, 'packages', 'bank-rules', 'fixtures', 'banque-misr.synthetic.json'), 'utf8'));
const demo = corpus.fixtures.filter((f) => f.demoSet !== undefined).sort((a, b) => a.demoSet - b.demoSet);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adbPath() {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? join(homedir(), 'AppData', 'Local', 'Android', 'Sdk');
  const candidate = join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
  return existsSync(candidate) ? candidate : 'adb';
}
const ADB = adbPath();

function adb(serial, ...cmd) {
  const r = spawnSync(ADB, ['-s', serial, ...cmd], { encoding: 'utf8' });
  if (r.error) throw new Error(`adb not found (${ADB}). Install Android Studio platform-tools or set ANDROID_HOME.`);
  return (r.stdout ?? '') + (r.stderr ?? '');
}

function pickEmulator() {
  const r = spawnSync(ADB, ['devices'], { encoding: 'utf8' });
  if (r.error) throw new Error(`adb not found (${ADB}). Install Android Studio platform-tools or set ANDROID_HOME.`);
  const wanted = option('--serial');
  const serials = r.stdout.split(/\r?\n/).filter((l) => /\tdevice$/.test(l)).map((l) => l.split('\t')[0]);
  const serial = wanted ?? serials.find((s) => s.startsWith('emulator-'));
  if (!serial) throw new Error('No running emulator found. Start one from Android Studio Device Manager.');
  return serial;
}

/** Send one SMS through the emulator console (UTF-8 over the socket, so Arabic text survives Windows quoting). */
async function consoleSms(port, sender, text) {
  const token = readFileSync(join(homedir(), '.emulator_console_auth_token'), 'utf8').trim();
  await new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    const steps = [`auth ${token}`, `sms send ${sender} ${text}`, 'quit'];
    let buffer = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      buffer += chunk;
      if (/KO:/.test(buffer)) {
        socket.destroy();
        reject(new Error(`emulator console refused: ${buffer.split(/\r?\n/).find((l) => l.startsWith('KO'))}`));
        return;
      }
      if (/OK\r?\n$/.test(buffer) && steps.length > 0) {
        buffer = '';
        socket.write(`${steps.shift()}\n`, 'utf8');
      }
    });
    socket.on('close', resolve);
    socket.on('error', reject);
  });
}

function broadcast(serial, action) {
  const out = adb(serial, 'shell', 'am', 'broadcast', '-a', action, '-p', PACKAGE);
  const data = /data="([^"]*)"/.exec(out)?.[1];
  if (!data) throw new Error(`no result from ${action} (is the development build installed?)\n${out}`);
  return data;
}

const parseStatus = (s) => Object.fromEntries(s.split(' ').map((kv) => kv.split('=')).map(([k, v]) => [k, Number(v)]));

async function waitFor(serial, predicate, label, timeoutMs = 30_000) {
  const start = Date.now();
  let status;
  while (Date.now() - start < timeoutMs) {
    status = parseStatus(broadcast(serial, 'app.instashot.demo.STATUS'));
    if (predicate(status)) {
      console.log(`  ${label}: ${JSON.stringify(status)} after ${((Date.now() - start) / 1000).toFixed(1)} s`);
      return status;
    }
    await sleep(1000);
  }
  throw new Error(`${label}: timed out, last status ${JSON.stringify(status)}`);
}

function launch(serial) {
  adb(serial, 'reverse', 'tcp:8081', 'tcp:8081');
  const url = encodeURIComponent('http://localhost:8081');
  adb(serial, 'shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', `exp+insta-shot://expo-development-client/?url=${url}`, PACKAGE);
}

function screenshot(serial, name) {
  mkdirSync(join(root, 'artifacts'), { recursive: true });
  const r = spawnSync(ADB, ['-s', serial, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 * 1024 * 1024 });
  const file = join(root, 'artifacts', name);
  writeFileSync(file, r.stdout);
  console.log(`  screenshot: ${file}`);
}

async function metroRunning() {
  try {
    const res = await fetch('http://localhost:8081/status');
    return (await res.text()).includes('packager-status:running');
  } catch {
    return false;
  }
}

async function main() {
  const serial = pickEmulator();
  const port = Number(serial.replace('emulator-', ''));
  console.log(`Emulator ${serial}`);
  if (!adb(serial, 'shell', 'pm', 'list', 'packages', PACKAGE).includes(`package:${PACKAGE}`)) {
    throw new Error('Development build not installed. Run: pnpm --filter @instashot/mobile android');
  }
  if (!(await metroRunning())) console.log('  note: Metro is not running; the app UI needs it (pnpm --filter @instashot/mobile start).');

  if (flag('--empty')) {
    console.log('Real empty state: clearing app data (ledger, keys files, permission)');
    adb(serial, 'shell', 'pm', 'clear', PACKAGE);
    launch(serial);
    await sleep(12_000);
    screenshot(serial, 'home-empty.png');
    console.log(`  ledger after first open: ${broadcast(serial, 'app.instashot.demo.STATUS')}`);
    return;
  }

  console.log('1. Open the app once and grant SMS permission (the merchant does this in the UI)');
  launch(serial);
  await sleep(8000);
  adb(serial, 'shell', 'pm', 'grant', PACKAGE, 'android.permission.RECEIVE_SMS');
  console.log(`2. Demo setup (debug builds only): ${broadcast(serial, 'app.instashot.demo.SETUP')}`);
  const before = parseStatus(broadcast(serial, 'app.instashot.demo.STATUS'));
  console.log(`   ledger before: ${JSON.stringify(before)}`);

  const pin = option('--pin');
  console.log(`3. Close the app and lock the screen${pin ? ' with a PIN' : ''}`);
  adb(serial, 'shell', 'input', 'keyevent', 'KEYCODE_HOME');
  adb(serial, 'shell', 'am', 'kill', PACKAGE);
  if (pin) adb(serial, 'shell', 'locksettings', 'set-pin', pin);
  adb(serial, 'shell', 'input', 'keyevent', 'KEYCODE_SLEEP');
  await sleep(1500);

  try {
    console.log('4. Send owner set: incoming 300, outgoing 42, card purchase 100');
    for (const f of demo.slice(0, 3)) await consoleSms(port, corpus.demoSender, f.body);
    await waitFor(serial, (s) => s.pending_inbox === 0 && s.confirmed >= before.confirmed + 1, 'after first delivery');

    console.log('5. Replay the same three messages');
    for (const f of demo.slice(0, 3)) await consoleSms(port, corpus.demoSender, f.body);
    await sleep(3000);
    const replay = await waitFor(serial, (s) => s.pending_inbox === 0, 'after replay');
    if (replay.confirmed !== before.confirmed + 1 || replay.today_total_piasters !== before.today_total_piasters + 30000) {
      throw new Error(`replay changed the ledger: ${JSON.stringify(replay)}`);
    }

    console.log('6. Send unknown-suffix and joined messages (expected: review, total unchanged)');
    for (const f of demo.slice(3)) await consoleSms(port, corpus.demoSender, f.body);
    const final = await waitFor(serial, (s) => s.pending_inbox === 0 && s.review >= before.review + 2, 'after review cases');
    if (final.today_total_piasters !== before.today_total_piasters + 30000) throw new Error('review cases changed the total');
  } finally {
    console.log('7. Unlock and open the app');
    adb(serial, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
    await sleep(800);
    if (pin) {
      adb(serial, 'shell', 'input', 'keyevent', 'KEYCODE_MENU');
      adb(serial, 'shell', 'input', 'text', pin);
      adb(serial, 'shell', 'input', 'keyevent', 'KEYCODE_ENTER');
      await sleep(1500);
      adb(serial, 'shell', 'locksettings', 'clear', '--old', pin);
    }
    adb(serial, 'shell', 'wm', 'dismiss-keyguard');
  }
  launch(serial);
  await sleep(12_000);
  screenshot(serial, 'home-demo.png');
  console.log('Done: expected one transfer of EGP 300 on Home and two items in review.');
}

main().catch((e) => {
  console.error(`emulator demo failed: ${e.message}`);
  process.exit(1);
});
