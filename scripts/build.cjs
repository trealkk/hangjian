const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '..');
const outdir = path.join(root, 'dist/extension');
const entries = {
  reader: 'src/reader/index.js',
  video: 'src/video/index.js',
  popup: 'src/popup.js',
  options: 'src/options.js',
  worker: 'src/worker.js',
};

function build() {
  const result = buildSync({
    absWorkingDir: root,
    entryPoints: entries,
    outdir,
    platform: 'browser',
    format: 'iife',
    target: 'chrome138',
    bundle: true,
    write: false,
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
  });
  const assets = path.join(root, 'extension');
  if (require('../package.json').version !== require('../extension/manifest.json').version)
    throw Error('Version mismatch');
  fs.mkdirSync(outdir, { recursive: true });
  // Remove obsolete bundles after an entry point is retired.
  for (const file of fs.readdirSync(outdir)) {
    if (file.endsWith('.js') && file !== 'auto.js' && !Object.hasOwn(entries, file.slice(0, -3)))
      fs.unlinkSync(path.join(outdir, file));
  }
  fs.cpSync(assets, outdir, { recursive: true, filter: (file) => path.basename(file) !== '.DS_Store' });
  for (const file of result.outputFiles) fs.writeFileSync(file.path, file.contents);
  console.log('Built ' + Object.keys(entries).join(', ') + ' → dist/extension');
}
module.exports = { build };
if (require.main === module) build();
