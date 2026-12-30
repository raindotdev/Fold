import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('extension/manifest.json'));
if (version !== JSON.parse(readFileSync('package.json')).version) throw new Error('Package and manifest versions differ.');
const files = [
  'manifest.json', '16.png', '32.png', '48.png', '128.png', 'DMSans.ttf', 'OFL.txt',
  'popup.html', 'popup.css', 'popup.js', 'background.js', 'content.js', 'rules.js', 'viewer-download.css',
];
mkdirSync('dist', { recursive: true });

function bundle(kind, paths, flat = false) {
  const name = `Fold-v${version}-${kind}.zip`;
  const archive = execFileSync('zip', [flat ? '-Xjq' : '-Xrq', '-', ...paths,
    'LICENSE', 'MIT-LICENSE.txt'], { maxBuffer: 32 * 1024 * 1024 });
  const hash = createHash('sha256').update(archive).digest('hex');
  writeFileSync(resolve('dist', name), archive);
  writeFileSync(resolve('dist', name + '.sha256'), hash + '  ' + name + '\n');
  console.log(name, hash);
}
bundle('Chromium', [...files.map(file => 'extension/' + file), 'INSTALL.txt'], true);
bundle('Brand', ['docs', 'store', 'extension/16.png', 'extension/32.png',
  'extension/48.png', 'extension/128.png', 'extension/DMSans.ttf', 'extension/OFL.txt']);
