const { readdirSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const tests = readdirSync('tests')
  .filter((f) => f.endsWith('.cjs'))
  .sort();
for (const file of tests) {
  console.log('• ' + file);
  execFileSync(process.execPath, ['tests/' + file], { stdio: 'inherit', timeout: 30000 });
}
console.log(tests.length + ' suites passed');
