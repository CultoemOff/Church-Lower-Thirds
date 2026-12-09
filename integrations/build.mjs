// Builds the Stream Deck and Ulanzi plugins into integrations/dist:
//   com.cultoemoff.churchlowerthirds.sdPlugin/          plugin folder (for `streamdeck link` in dev)
//   com.cultoemoff.churchlowerthirds.streamDeckPlugin   package Stream Deck installs on double-click
//   com.cultoemoff.churchlowerthirds.ulanziPlugin/      copied into Ulanzi Studio's Plugins folder
//   cultoemoff-churchlowerthirds-<version>.tgz             module the user imports in Companion
//   com.cultoemoff.church-lower-thirds-<version>.zip       plugin the user installs in Spresenter
//   integrations.json                               versions, read by the server
// Run: npm run build:integrations   (packing uses the Elgato CLI through npx)
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const SD = 'com.cultoemoff.churchlowerthirds';
const sdDir = join(dist, `${SD}.sdPlugin`);
const ulDir = join(dist, 'com.cultoemoff.churchlowerthirds.ulanziPlugin');
const ELGATO_CLI = '@elgato/cli@1.10.5';

const node = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  // Optional native speedups of ws; it falls back to plain JS without them.
  external: ['bufferutil', 'utf-8-validate'],
  legalComments: 'inline',
  logLevel: 'warning',
};
const browser = {
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'chrome100',
  logLevel: 'warning',
};

await rm(dist, { recursive: true, force: true });

// ---- Stream Deck ----
await mkdir(sdDir, { recursive: true });
for (const f of ['manifest.json', 'es.json', 'de.json', 'fr.json', 'imgs', 'ui'])
  await cp(join(here, 'streamdeck', f), join(sdDir, f), { recursive: true });
await build({
  ...node,
  entryPoints: [join(here, 'streamdeck/src/plugin.js')],
  outfile: join(sdDir, 'bin/plugin.js'),
});
await build({
  ...browser,
  entryPoints: [join(here, 'streamdeck/src/inspector.js')],
  outfile: join(sdDir, 'ui/inspector.js'),
});
// The bundles are CommonJS; a parent package.json with "type": "module" must not apply.
const cjs = (dir) => writeFile(join(dir, 'package.json'), '{ "type": "commonjs" }\n');
await cjs(join(sdDir, 'bin'));
const sdVersion = JSON.parse(await readFile(join(sdDir, 'manifest.json'), 'utf8')).Version;

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(
  npx,
  [
    '-y',
    ELGATO_CLI,
    'pack',
    sdDir,
    '--output',
    dist,
    '--force',
    '--no-update-check',
    '--no-file-list',
  ],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  },
);

// ---- Ulanzi ----
await mkdir(ulDir, { recursive: true });
for (const f of [
  'manifest.json',
  'en.json',
  'pt_PT.json',
  'es_ES.json',
  'de_DE.json',
  'fr_FR.json',
  'resources',
  'property-inspector',
])
  await cp(join(here, 'ulanzi', f), join(ulDir, f), { recursive: true });
for (const f of ['js', 'css', 'assets', 'LICENSE'])
  await cp(join(here, 'ulanzi/vendor/common-html', f), join(ulDir, 'libs', f), { recursive: true });
await cp(join(here, 'ulanzi/vendor/common-node/LICENSE'), join(ulDir, 'plugin/LICENSE-ulanzi-sdk'));
await build({
  ...node,
  entryPoints: [join(here, 'ulanzi/src/app.js')],
  outfile: join(ulDir, 'plugin/app.js'),
});
await build({
  ...browser,
  entryPoints: [join(here, 'ulanzi/src/inspector.js')],
  outfile: join(ulDir, 'property-inspector/inspector.js'),
});
await cjs(join(ulDir, 'plugin'));
const ulVersion = JSON.parse(await readFile(join(ulDir, 'manifest.json'), 'utf8')).Version;

// ---- Bitfocus Companion ----
// The module is packaged by Companion's own tool (a .tgz the user imports in Companion), after
// a smoke test against a fake of Church Lower Thirds.
const coDir = join(here, 'companion');
const inCompanion = { cwd: coDir, stdio: 'inherit', shell: process.platform === 'win32' };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
execFileSync(npm, ['ci', '--no-audit', '--no-fund'], inCompanion);
execFileSync(process.execPath, [join(coDir, 'check.mjs')], { cwd: coDir, stdio: 'inherit' });
execFileSync(npx, ['companion-module-build'], inCompanion);
const co = JSON.parse(await readFile(join(coDir, 'package.json'), 'utf8'));
const coFile = `${co.name}-${co.version}.tgz`;
await cp(join(coDir, coFile), join(dist, coFile));

// ---- Spresenter ----
// A plugin of Spresenter is a folder with its manifest, the logic thread (one file) and the
// panel (a page), handed over as a .zip the user installs there.
const spDir = join(here, 'spresenter'),
  spOut = join(dist, 'spresenter');
execFileSync(npm, ['ci', '--no-audit', '--no-fund'], {
  cwd: spDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
await mkdir(join(spOut, 'dist/ui'), { recursive: true });
await build({
  ...browser,
  target: 'es2020',
  entryPoints: [join(spDir, 'src/main.js')],
  outfile: join(spOut, 'dist/code.js'),
});
await build({
  ...browser,
  target: 'es2020',
  entryPoints: [join(spDir, 'src/ui/ui.js')],
  outfile: join(spOut, 'dist/ui/ui.js'),
});
for (const f of ['index.html', 'ui.css'])
  await cp(join(spDir, 'src/ui', f), join(spOut, 'dist/ui', f));
await cp(join(spDir, 'manifest.json'), join(spOut, 'manifest.json'));
const sp = JSON.parse(await readFile(join(spDir, 'manifest.json'), 'utf8'));
const spFile = `${sp.id}-${sp.version}.zip`;
const AdmZip = createRequire(join(spDir, 'package.json'))('adm-zip');
const zip = new AdmZip();
zip.addLocalFile(join(spOut, 'manifest.json'));
zip.addLocalFolder(join(spOut, 'dist'), 'dist');
zip.writeZip(join(dist, spFile));
await rm(spOut, { recursive: true, force: true });

await writeFile(
  join(dist, 'integrations.json'),
  JSON.stringify(
    {
      streamdeck: { version: sdVersion },
      ulanzi: { version: ulVersion },
      companion: { version: co.version, file: coFile },
      spresenter: { version: sp.version, file: spFile },
    },
    null,
    2,
  ) + '\n',
);
console.log(
  `Stream Deck ${sdVersion}, Ulanzi ${ulVersion}, Companion ${co.version}, Spresenter ${sp.version} → ${dist}`,
);
