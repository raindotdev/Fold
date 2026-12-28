import { execFileSync } from 'node:child_process'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const source = join(root, 'src')
const dist = join(root, 'dist')
const cargoTarget = join(root, 'target')
const wasmOutput = join(cargoTarget, 'extension-wasm')
const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'))
const eventPage = { scripts: ['background.js'], type: 'module' }
const targets = {
  chromium: {
    background: { service_worker: 'background.js', type: 'module' },
    permissions: [...manifest.permissions, 'downloads'],
    minimum_chrome_version: '103',
  },
  firefox: {
    background: eventPage,
    permissions: [...manifest.permissions, 'downloads'],
    browser_specific_settings: {
      gecko: {
        id: 'zzz@raindotdev.github.io',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      gecko_android: { strict_min_version: '142.0' },
    },
  },
  safari: { background: eventPage },
}

const args = process.argv.slice(2)
if (args.some((arg) => arg !== '--zip' && !Object.hasOwn(targets, arg))) {
  throw new Error('Usage: node scripts/build.mjs [chromium|firefox|safari] [--zip]')
}

const requested = args.filter((arg) => arg !== '--zip')
execFileSync('cargo', [
  'build', '--locked', '--release', '--target', 'wasm32-unknown-unknown', '--target-dir', cargoTarget,
], { cwd: root, stdio: 'inherit' })
execFileSync('wasm-bindgen', [
  join(cargoTarget, 'wasm32-unknown-unknown', 'release', 'zzz.wasm'),
  '--target', 'web', '--no-typescript', '--out-dir', wasmOutput, '--out-name', 'zzz',
], { cwd: root, stdio: 'inherit' })

const entries = ['background.js', 'popup', 'icons']
const archiveVersion = `zzz-${manifest.version}`

const buildTargets = new Set(requested.length ? requested : Object.keys(targets))
for (const target of buildTargets) {
  const output = join(dist, target)
  await rm(output, { recursive: true, force: true })
  await mkdir(output, { recursive: true })

  for (const entry of entries) {
    await cp(join(source, entry), join(output, entry), { recursive: true })
  }
  await cp(wasmOutput, join(output, 'wasm'), { recursive: true })
  await cp(join(root, 'LICENSE'), join(output, 'LICENSE'))
  await writeFile(join(output, 'manifest.json'), JSON.stringify({ ...manifest, ...targets[target] }, null, 2) + '\n')
  console.log(`Built dist/${target}`)

  if (args.includes('--zip')) {
    const archive = join(dist, `${archiveVersion}-${target}.zip`)
    await rm(archive, { force: true })
    execFileSync('zip', ['-q', '-X', '-r', archive, 'manifest.json', ...entries, 'wasm', 'LICENSE'], { cwd: output })
    console.log(`Packaged dist/${archiveVersion}-${target}.zip`)
  }
}

if (args.includes('--zip') && buildTargets.has('firefox')) {
  const archive = join(dist, `${archiveVersion}-source.zip`)
  await rm(archive, { force: true })
  execFileSync('zip', [
    '-q', '-X', '-r', archive, 'Cargo.toml', 'Cargo.lock', 'package.json',
    'README.md', 'LICENSE', 'docs', 'rust', 'src', 'scripts', 'tests',
  ], { cwd: root })
  console.log(`Packaged dist/${archiveVersion}-source.zip`)
}
