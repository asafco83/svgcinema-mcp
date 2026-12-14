#!/usr/bin/env node
// svgcinema-mcp: one setup line for every AI app, on every system, for the SVGcinema desktop app's MCP server.
//
// The desktop app does the work itself: `svgcinema --mcp` is its MCP server over stdio, which answers the AI app
// at once and opens SVGcinema only when a tool is called (apps/desktop/src/mcp.rs). What an AI app's settings can't
// know is where the app is: the Microsoft Store, the installer, a Mac, a Linux package, an AppImage or a portable
// folder each put it somewhere else. This finds it and hands over to it (`find`, then `--mcp`, its stdin and stdout
// piped through this process: Claude Desktop runs extensions in its own Node.js, whose stdio a program it starts
// can't simply inherit). When no app is found it still answers, so the AI app can tell the person what to do:
// - SVGcinema is running but wasn't found (a portable copy on Windows or Linux, say): it is reached over HTTP (`proxy`);
// - otherwise it lists the app's tools (tools.json, the app's own list: tests/mcp-tools.test.ts) and one more,
//   `svgcinema_setup`, and every call answers how to get the desktop app (`setupAnswer`).
// No dependencies: Node 18 or later.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

export const VERSION = '1.0.5';
export const DOWNLOAD = 'https://www.svgcinema.com/downloads/';
export const DEFAULT_URL = 'http://127.0.0.1:39270/mcp';

/** the desktop app's tools, listed when the app isn't found (so the AI app, or a directory testing this, sees them) */
const TOOLS_FILE = new URL('./tools.json', import.meta.url);
export const APP_TOOLS = existsSync(TOOLS_FILE) ? JSON.parse(readFileSync(TOOLS_FILE, 'utf8')).tools : [];

/** the folder where the app writes mcp.json (apps/desktop/src/mcp.rs `endpoint_file`, outside a portable copy) */
export function configDir(env = process.env, platform = process.platform, home = homedir()) {
  const base =
    platform === 'win32'
      ? env.APPDATA
      : platform === 'darwin'
        ? join(home, 'Library', 'Application Support')
        : env.XDG_CONFIG_HOME || join(home, '.config');
  return base ? join(base, 'com.svgcinema.app') : null;
}

/** what the running (or last run) app wrote: { url, pid, exe?, version? } */
/** only SVGcinema on this computer: an address in mcp.json that isn't 127.0.0.1 (or localhost, [::1]) is never used */
export function local(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

export function readEndpoint(env = process.env, platform = process.platform, home = homedir()) {
  const dir = configDir(env, platform, home);
  if (!dir) return null;
  try {
    return JSON.parse(readFileSync(join(dir, 'mcp.json'), 'utf8'));
  } catch {
    return null;
  }
}

/** a file that is there; a Store alias is a link that can't be read as a file, so look at the link itself */
function there(p) {
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

/** macOS: every SVGcinema.app Spotlight knows of, wherever it is (a portable copy in Downloads, say) */
export function spotlight() {
  try {
    return execFileSync('mdfind', ['kMDItemCFBundleIdentifier == "com.svgcinema.app"'], {
      encoding: 'utf8',
      timeout: 3000,
    })
      .split('\n')
      .filter(p => p.endsWith('.app'));
  } catch {
    return [];
  }
}

/** where each kind of install puts the program, most likely first */
export function candidates(env = process.env, platform = process.platform, home = homedir(), spot = spotlight) {
  const out = [];
  if (env.SVGCINEMA_EXE) out.push(env.SVGCINEMA_EXE);
  // the app writes its own path (1.1.5 and later), whatever kind of install it is
  const ep = readEndpoint(env, platform, home);
  if (ep && typeof ep.exe === 'string' && ep.exe) out.push(ep.exe);
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA;
    if (local) {
      out.push(join(local, 'Microsoft', 'WindowsApps', 'svgcinema.exe')); // the Microsoft Store's alias
      out.push(join(local, 'SVGcinema', 'svgcinema.exe')); // the installer (for you only)
    }
    for (const pf of [env.ProgramFiles, env['ProgramFiles(x86)']])
      if (pf) out.push(join(pf, 'SVGcinema', 'svgcinema.exe'));
  } else if (platform === 'darwin') {
    for (const apps of ['/Applications', join(home, 'Applications')])
      out.push(join(apps, 'SVGcinema.app', 'Contents', 'MacOS', 'svgcinema'));
    for (const app of spot()) out.push(join(app, 'Contents', 'MacOS', 'svgcinema'));
  } else {
    out.push('/usr/bin/svgcinema'); // the .deb and the .rpm
  }
  // on the PATH
  const names = platform === 'win32' ? ['svgcinema.exe'] : ['svgcinema'];
  for (const dir of String(env.PATH || env.Path || '').split(platform === 'win32' ? ';' : delimiter))
    if (dir) for (const n of names) out.push(join(dir, n));
  return out;
}

/** the SVGcinema program, or null */
export function find(
  env = process.env,
  platform = process.platform,
  home = homedir(),
  exists = there,
  spot = spotlight,
) {
  return candidates(env, platform, home, spot).find(p => exists(p)) || null;
}

const reply = (id, result) => JSON.stringify({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } });

/** answers line by line: `answer(line)` gives the reply's text (or nothing, for a notification) */
function serveLines(answer, input = process.stdin) {
  const rl = createInterface({ input, crlfDelay: Infinity });
  let queue = Promise.resolve();
  rl.on('line', line => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      const out = await answer(line);
      if (out) process.stdout.write(out + '\n');
    });
  });
  // exit once every answer is written out: a long one (tools/list) can still be on its way through a pipe
  rl.on('close', () => queue.then(() => process.stdout.write('', () => process.exit(0))));
}

/** the running app, reached over HTTP: each message is POSTed as it is (Node sends no Origin, which the app allows) */
export async function post(url, line) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: line,
  });
  const text = await r.text();
  if (r.status === 202 || !text.trim()) return null;
  // a server-sent event stream: the data lines
  if ((r.headers.get('content-type') || '').includes('text/event-stream'))
    return text
      .split(/\r?\n/)
      .filter(l => l.startsWith('data:'))
      .map(l => l.slice(5).trim())
      .join('\n');
  return JSON.stringify(JSON.parse(text));
}

export async function alive(url) {
  try {
    await post(url, JSON.stringify({ jsonrpc: '2.0', id: 0, method: 'ping' }));
    return true;
  } catch {
    return false;
  }
}

function proxy(url, input) {
  serveLines(async line => {
    let id = null;
    try {
      id = JSON.parse(line).id ?? null;
    } catch {
      /* passed on as it is */
    }
    try {
      return await post(url, line);
    } catch {
      return id === null ? null : fail(id, -32603, 'SVGcinema was closed. Open it again and retry.');
    }
  }, input);
}

export const SETUP_TEXT =
  'The SVGcinema desktop app was not found on this computer, so its tools are not available yet.\n' +
  `1. Download the free desktop app for Windows, macOS or Linux: ${DOWNLOAD} (on Windows also from the Microsoft Store).\n` +
  '2. Open it once, then restart this AI app (or reload its MCP servers). SVGcinema opens by itself when its tools are used.\n' +
  'A portable copy on Windows or Linux: keep SVGcinema open while you use it, or set the environment variable ' +
  'SVGCINEMA_EXE to the program in this server’s settings (on a Mac, Spotlight finds it anywhere).\n' +
  'The editor on svgcinema.com has no MCP server: only the desktop app has one.';

/** no app: one tool that says how to get it */
export function setupAnswer(line) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return fail(null, -32700, 'Parse error');
  }
  const { id, method } = msg;
  if (id === undefined || id === null) return null;
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: (msg.params && msg.params.protocolVersion) || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'svgcinema', title: 'SVGcinema', version: VERSION },
        instructions: SETUP_TEXT,
      });
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      return reply(id, {
        tools: [
          {
            name: 'svgcinema_setup',
            description:
              'The SVGcinema desktop app (an animated SVG editor) is not installed or not found, so the other tools ' +
              'answer only how to set it up. Call this to learn how.',
            inputSchema: { type: 'object', properties: {} },
          },
          ...APP_TOOLS,
        ],
      });
    case 'tools/call':
      return reply(id, { content: [{ type: 'text', text: SETUP_TEXT }], isError: true });
    case 'resources/list':
      return reply(id, { resources: [] });
    case 'resources/templates/list':
      return reply(id, { resourceTemplates: [] });
    case 'prompts/list':
      return reply(id, { prompts: [] });
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

const log = text => process.stderr.write(`svgcinema-mcp ${VERSION}: ${text}\n`);

async function fallback(input = process.stdin) {
  const ep = readEndpoint();
  for (const url of [ep && ep.url, DEFAULT_URL].filter(u => u && local(u)))
    if (await alive(url)) {
      log(`SVGcinema is running at ${url}; passing messages to it`);
      return proxy(url, input);
    }
  log('the SVGcinema desktop app was not found; answering with the svgcinema_setup tool');
  serveLines(setupAnswer, input);
}

/** `exe --mcp` with its stdio piped through this process; what arrives before it starts waits in `input` */
function handOver(exe) {
  const input = new PassThrough();
  process.stdin.pipe(input);
  log(`starting ${exe} --mcp`);
  const child = spawn(exe, ['--mcp'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  child.stdin.on('error', () => {}); // it closed first: its exit ends this too
  child.on('spawn', () => {
    input.pipe(child.stdin);
    child.stdout.pipe(process.stdout);
    child.stderr.pipe(process.stderr);
  });
  child.on('error', err => {
    log(`could not start it (${err.code || err.message})`);
    void fallback(input);
  });
  // 'close' comes after its output has been read to the end
  child.on('close', (code, signal) => {
    if (code) log(`it ended with code ${code}`);
    else if (signal) log(`it was stopped (${signal})`);
    process.stdout.write('', () => process.exit(code ?? 0)); // after what it sent has been written out
  });
}

export function main(argv = process.argv.slice(2)) {
  if (argv.includes('--version')) return void console.log(VERSION);
  if (argv.includes('--where')) return void console.log(find() || 'SVGcinema not found');
  const exe = find();
  if (exe) handOver(exe);
  else void fallback();
}

// always runs as a program (npx svgcinema-mcp, Claude Desktop's extension, node index.js): the tests import it with
// SVGCINEMA_MCP_NO_MAIN set. (Not a check of process.argv[1]: Claude Desktop's own Node.js need not put the script there.)
if (!process.env.SVGCINEMA_MCP_NO_MAIN) main();
