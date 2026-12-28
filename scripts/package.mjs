import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('extension/manifest.json'));
const filename = `Andromeda-v${version}-Chrome.zip`;
const files = [
  'manifest.json', '16.png', '48.png', '128.png', 'temple.svg', 'key.svg',
  'popup.html', 'popup.css', 'popup.js', 'background.js', 'content.js', 'rules.js',
];
mkdirSync('dist', { recursive: true });
const archive = execFileSync('zip', ['-Xq', '-', ...files], { cwd: 'extension' });
const hash = createHash('sha256').update(archive).digest('hex');
writeFileSync(resolve('dist', filename), archive);
writeFileSync(resolve('dist', filename + '.sha256'), hash + '  ' + filename + '\n');
console.log(filename, hash);
