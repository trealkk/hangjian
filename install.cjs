'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const crypto = require('node:crypto');
const base = path.join(os.homedir(), 'Library/Application Support');
const target = path.join(base, 'HangjianReader');
const hosts = path.join(base, 'Google/Chrome/NativeMessagingHosts');
const manifest = require('./extension/manifest.json');
const id = crypto
  .createHash('sha256')
  .update(Buffer.from(manifest.key, 'base64'))
  .digest('hex')
  .slice(0, 32)
  .replace(/./g, (c) => 'abcdefghijklmnop'[parseInt(c, 16)]);
const name = 'cn.hangjian.reader';
const config = path.join(hosts, name + '.json');
const native = path.join(target, 'native/host.cjs');
const check = path.join(target, '.installed');
const dictation = 'cn.hangjian.speech';
const swiftHost = path.join(target, 'native/SpeechBridge');
const speechConfig = path.join(hosts, dictation + '.json');
if (process.platform !== 'darwin' || id !== 'gaaobopmpomnhopgbklapmfoamfobjac')
  throw Error('Unsupported platform or ID');
if (
  fs.existsSync(target) &&
  (!fs.existsSync(check) || fs.readFileSync(check, 'utf8') !== id || fs.lstatSync(target).isSymbolicLink())
)
  throw Error('Unrelated directory present');
if (
  fs.existsSync(config) &&
  (fs.lstatSync(config).isSymbolicLink() || JSON.parse(fs.readFileSync(config)).path !== native)
)
  throw Error('Native host name already used');
if (
  fs.existsSync(speechConfig) &&
  (fs.lstatSync(speechConfig).isSymbolicLink() ||
    JSON.parse(fs.readFileSync(speechConfig)).path !== swiftHost)
)
  throw Error('Speech host name already used');
if (process.argv.includes('--uninstall')) {
  if (fs.existsSync(speechConfig)) fs.unlinkSync(speechConfig);
  if (fs.existsSync(config)) fs.unlinkSync(config);
  if (fs.existsSync(check)) fs.rmSync(target, { recursive: true });
  console.log('已移除 Hangjian 本机文件。请同时在 Chrome 中移除扩展。');
  process.exit();
}
// A source checkout builds locally. The release archive ships the same bundles.
if (fs.existsSync(path.join(__dirname, 'node_modules/esbuild'))) require('./scripts/build.cjs').build();
const bundle = path.join(__dirname, 'dist/extension');
const assets = [
  'manifest.json',
  'reader.js',
  'video.js',
  'worker.js',
  'auto.js',
  'options.js',
  'popup.js',
  'popup.html',
  'options.html',
  'popup.css',
  'options.css',
  'coast.svg',
  'NOTICE.md',
  ...Object.values(manifest.icons),
];
if (assets.some((file) => !fs.existsSync(path.join(bundle, file))))
  throw Error('缺少构建文件，请先运行 npm ci 和 npm run build，或使用完整安装包。');
const built = JSON.parse(fs.readFileSync(path.join(bundle, 'manifest.json'), 'utf8'));
const hostSource = fs.readFileSync(path.join(__dirname, 'native/host.cjs'), 'utf8');
// Chrome starts native hosts without inheriting the terminal's PATH.
const nodePath = process.execPath;
if (/\s/.test(nodePath)) throw Error('请从路径不含空格或换行的 Node.js 安装运行此程序。');
if (built.key !== manifest.key || built.version !== manifest.version)
  throw Error('扩展构建版本不一致，请重新构建。');
for (const name of ['extension', 'native', 'legacy-scripts']) {
  const dir = path.join(target, name);
  if (fs.existsSync(dir) && !fs.lstatSync(dir).isDirectory()) throw Error('Unexpected directory: ' + name);
}
fs.mkdirSync(target, { recursive: true, mode: 0o700 });
fs.writeFileSync(check, id, { mode: 0o600 });
fs.mkdirSync(hosts, { recursive: true, mode: 0o700 });
for (const dir of ['extension', 'native']) {
  const dest = path.join(target, dir);
  fs.cpSync(dir === 'extension' ? bundle : path.join(__dirname, dir), dest, {
    recursive: true,
    force: true,
  });
}
fs.writeFileSync(
  native,
  hostSource.replace(/^#![^\n]+/, () => '#!' + nodePath),
);
fs.chmodSync(native, 0o700);
// Keep the old standalone scripts for rollback, outside Chrome's load directory.
for (const name of ['config.js', 'subtitles.js', 'youtube.js']) {
  const old = path.join(target, 'extension', name);
  const backup = path.join(target, 'legacy-scripts', name);
  if (!fs.existsSync(old) || fs.existsSync(backup) || fs.existsSync(path.join(bundle, name))) continue;
  fs.mkdirSync(path.dirname(backup), { recursive: true, mode: 0o700 });
  fs.renameSync(old, backup);
}
fs.writeFileSync(
  config,
  JSON.stringify(
    {
      name,
      description: 'Hangjian · Codex 翻译连接',
      path: native,
      type: 'stdio',
      allowed_origins: ['chrome-extension://' + id + '/'],
    },
    null,
    2,
  ),
  { mode: 0o600 },
);
// Optional, entirely local. Never trigger an Xcode installation on machines
// without developer tools, and never keep a stale helper after a failed build.
if (fs.existsSync(speechConfig)) fs.unlinkSync(speechConfig);
if (Number(os.release().split('.')[0]) >= 25) {
  const { spawnSync } = require('node:child_process');
  const call = (file, args) => spawnSync(file, args, { timeout: 90000, encoding: 'utf8' });
  if (
    call('/usr/bin/xcode-select', ['-p']).status === 0 &&
    parseInt(call('/usr/bin/xcrun', ['--show-sdk-version']).stdout, 10) >= 26
  ) {
    const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
    const tmp = swiftHost + '.' + process.pid;
    const build = call('/usr/bin/xcrun', [
      'swiftc',
      '-parse-as-library',
      '-target',
      arch + '-apple-macos26.0',
      path.join(target, 'native/SpeechBridge.swift'),
      '-o',
      tmp,
    ]);
    if (build.status === 0) {
      fs.renameSync(tmp, swiftHost);
      fs.writeFileSync(
        speechConfig,
        JSON.stringify(
          {
            name: dictation,
            description: 'Hangjian 本机听译',
            path: swiftHost,
            type: 'stdio',
            allowed_origins: ['chrome-extension://' + id + '/'],
          },
          null,
          2,
        ),
        { mode: 0o600 },
      );
      console.log('已启用 macOS 离线听译');
    } else console.warn('本机听译组件没有编译成功，仍可使用 CC 字幕和 Chrome 听译。');
  }
}
console.log('Chrome 扩展目录', path.join(target, 'extension'));
console.log('本机连接程序', config);
