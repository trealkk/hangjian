const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const name = 'Hangjian-Chrome-macOS.zip';
const target = path.join('dist', name);
const fresh = path.join('dist', process.pid + '-' + name);
execFileSync('zip', [
  '-qrX',
  fresh,
  'extension',
  'dist/extension',
  'src',
  'native',
  'tests',
  'artwork',
  'scripts',
  'install.cjs',
  'README.md',
  'LICENSE',
  'PRIVACY.md',
  'docs',
  'package.json',
  'package-lock.json',
  '.prettierrc.json',
  'eslint.config.js',
  '.gitignore',
  '-x',
  '*.DS_Store',
  '*/.env*',
  '*/.git/*',
  '*.log',
  '*.pem',
  '*.key',
]);
execFileSync('unzip', ['-tq', fresh]);
fs.renameSync(fresh, target);
fs.copyFileSync(target, name);
console.log(name + ' verified');
