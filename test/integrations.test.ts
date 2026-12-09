import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ELGATO_PACKAGE,
  ULANZI_FOLDER,
  exportPackage,
  installIntegration,
  integrationPaths,
  integrationStatus,
  newerVersion,
  packaged,
  ulanziMacProcesses,
} from '../src/server/integrations.js';

async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'clt-int-'));
  const appData = join(root, 'AppData');
  const dir = join(root, 'bundle');
  await mkdir(join(dir, ULANZI_FOLDER, 'plugin'), { recursive: true });
  await writeFile(join(dir, ULANZI_FOLDER, 'manifest.json'), JSON.stringify({ Version: '1.2.0' }));
  await writeFile(join(dir, ULANZI_FOLDER, 'plugin', 'app.js'), '// new');
  await writeFile(join(dir, ELGATO_PACKAGE), 'zip');
  await writeFile(
    join(dir, 'integrations.json'),
    JSON.stringify({ streamdeck: { version: '1.2.0.0' }, ulanzi: { version: '1.2.0' } }),
  );
  const paths = integrationPaths(
    { APPDATA: appData, ProgramFiles: join(root, 'Program Files') },
    root,
    'win32',
  );
  return { dir, root, paths };
}

test('versions compare part by part', () => {
  assert.equal(newerVersion('1.10.0', '1.9.9'), true);
  assert.equal(newerVersion('1.0.0.0', '1.0.0'), false);
  assert.equal(newerVersion('1.0.1', undefined), true);
  assert.equal(newerVersion(undefined, '1.0.0'), false);
});

test('status reports missing apps, installed plugins and updates', async () => {
  const { dir, paths } = await setup();
  let [sd, ul] = integrationStatus(dir, paths, 'win32');
  assert.equal(sd.bundled, true);
  assert.equal(sd.appFound, false);
  assert.equal(ul.appFound, false);
  assert.equal(ul.installed, false);

  await mkdir(paths.elgatoPlugin, { recursive: true });
  await writeFile(
    join(paths.elgatoPlugin, 'manifest.json'),
    JSON.stringify({ Version: '1.0.0.0' }),
  );
  await mkdir(paths.ulanziPlugin, { recursive: true });
  await writeFile(join(paths.ulanziPlugin, 'manifest.json'), JSON.stringify({ Version: '1.2.0' }));
  [sd, ul] = integrationStatus(dir, paths, 'win32');
  assert.equal(sd.appFound, true, 'Stream Deck data folder counts as installed app');
  assert.equal(sd.installedVersion, '1.0.0.0');
  assert.equal(sd.updateAvailable, true);
  assert.equal(ul.appFound, true);
  assert.equal(ul.updateAvailable, false);
  assert.equal(integrationStatus(dir, paths, 'linux')[0].supported, false);
});

test('Ulanzi install replaces the plugin folder and restarts Ulanzi Studio', async () => {
  const { dir, paths } = await setup();
  await mkdir(join(paths.ulanziPlugin, 'plugin'), { recursive: true });
  await writeFile(join(paths.ulanziPlugin, 'manifest.json'), JSON.stringify({ Version: '1.0.0' }));
  await writeFile(join(paths.ulanziPlugin, 'old-file.js'), '// stale');
  const calls: string[] = [];
  const proc = {
    stop: async () => (calls.push('stop'), 'C:\\Ulanzi Studio.exe'),
    start: (exe: string) => void calls.push('start ' + exe),
  };
  const r = await installIntegration('ulanzi', dir, paths, { platform: 'win32', proc });
  assert.deepEqual(r, { name: 'ulanzi', result: 'installed', restarted: true });
  assert.deepEqual(calls, ['stop', 'start C:\\Ulanzi Studio.exe']);
  assert.equal(await readFile(join(paths.ulanziPlugin, 'plugin', 'app.js'), 'utf8'), '// new');
  assert.equal(existsSync(join(paths.ulanziPlugin, 'old-file.js')), false);
});

test('Stream Deck install opens the package; refuses when the app is missing', async () => {
  const { dir, paths } = await setup();
  await assert.rejects(
    installIntegration('streamdeck', dir, paths, { platform: 'win32', open: () => {} }),
    /Stream Deck app not found/,
  );
  await mkdir(paths.elgatoData, { recursive: true });
  const opened: string[] = [];
  const r = await installIntegration('streamdeck', dir, paths, {
    platform: 'win32',
    open: (f: string) => void opened.push(f),
  });
  assert.equal(r.result, 'opened');
  assert.deepEqual(opened, [join(dir, ELGATO_PACKAGE)]);
  await assert.rejects(installIntegration('other', dir, paths), /Unknown integration/);
  await assert.rejects(
    installIntegration('ulanzi', dir, paths, { platform: 'linux' }),
    /only available on Windows/,
  );
});

test('macOS: deck software and plugins live in ~/Library/Application Support', () => {
  const p = integrationPaths({}, '/Users/ana', 'darwin');
  const support = join('/Users/ana', 'Library', 'Application Support');
  assert.equal(p.elgatoApp, '/Applications/Elgato Stream Deck.app');
  assert.equal(
    p.elgatoPlugin,
    join(support, 'com.elgato.StreamDeck', 'Plugins', 'com.cultoemoff.churchlowerthirds.sdPlugin'),
  );
  assert.equal(p.ulanziPlugin, join(support, 'Ulanzi', 'UlanziDeck', 'Plugins', ULANZI_FOLDER));
});

test('macOS: finds Ulanzi Studio and its helpers in the process list', () => {
  const ps = [
    '  101 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder',
    '  202 /Applications/Ulanzi Studio.app/Contents/MacOS/Ulanzi Studio',
    '  203 /Applications/Ulanzi Studio.app/Contents/Frameworks/Helper.app/Contents/MacOS/Helper',
    '  204 node /Users/ana/plugin/app.js',
  ].join('\n');
  assert.deepEqual(ulanziMacProcesses(ps), {
    pids: [202, 203],
    app: '/Applications/Ulanzi Studio.app',
  });
  assert.deepEqual(ulanziMacProcesses('  1 /sbin/launchd'), { pids: [], app: undefined });
});

test('macOS: Ulanzi install copies the plugin and reopens Ulanzi Studio', async () => {
  const { dir, root } = await setup();
  const paths = integrationPaths({}, root, 'darwin');
  await mkdir(paths.ulanziData, { recursive: true });
  const calls: string[] = [];
  const proc = {
    stop: async () => (calls.push('stop'), '/Applications/Ulanzi Studio.app'),
    start: (app: string) => void calls.push('start ' + app),
  };
  assert.equal(integrationStatus(dir, paths, 'darwin')[1].supported, true);
  const r = await installIntegration('ulanzi', dir, paths, { platform: 'darwin', proc });
  assert.deepEqual(r, { name: 'ulanzi', result: 'installed', restarted: true });
  assert.deepEqual(calls, ['stop', 'start /Applications/Ulanzi Studio.app']);
  assert.equal(await readFile(join(paths.ulanziPlugin, 'plugin', 'app.js'), 'utf8'), '// new');
});

test('the Companion module and the Spresenter plugin are saved in Downloads, or said to be missing', async () => {
  const { dir, root } = await setup();
  assert.deepEqual(packaged(dir, 'companion'), { bundled: false });
  await assert.rejects(exportPackage(dir, 'spresenter', root));
  await writeFile(join(dir, 'module-1.0.0.tgz'), 'tgz');
  await writeFile(join(dir, 'plugin-1.0.0.zip'), 'zip');
  const list = {
    companion: { version: '1.0.0', file: 'module-1.0.0.tgz' },
    spresenter: { version: '1.2.0', file: 'plugin-1.0.0.zip' },
  };
  await writeFile(join(dir, 'integrations.json'), JSON.stringify(list));
  assert.equal(packaged(dir, 'companion').version, '1.0.0');
  assert.equal(packaged(dir, 'spresenter').version, '1.2.0');
  // Without a Downloads folder it goes to the home folder.
  assert.equal((await exportPackage(dir, 'companion', root)).saved, join(root, 'module-1.0.0.tgz'));
  await mkdir(join(root, 'Downloads'));
  const { saved } = await exportPackage(dir, 'spresenter', root);
  assert.equal(saved, join(root, 'Downloads', 'plugin-1.0.0.zip'));
  assert.equal(await readFile(saved, 'utf8'), 'zip');
  // A file name that leaves the folder, or of the wrong kind, is not accepted.
  list.companion.file = '../module-1.0.0.tgz';
  list.spresenter.file = 'module-1.0.0.tgz';
  await writeFile(join(dir, 'integrations.json'), JSON.stringify(list));
  assert.deepEqual(packaged(dir, 'companion'), { bundled: false });
  assert.deepEqual(packaged(dir, 'spresenter'), { bundled: false });
});
