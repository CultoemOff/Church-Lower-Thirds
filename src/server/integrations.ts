// Stream Deck (Elgato) and Ulanzi Studio (D200) plugins: find the deck software, report
// whether our plugin is installed and install the bundled copy with one click.
// The plugins are thin clients of this server: they show and hide what this program has.
// The Companion module and the Spresenter plugin are handed over as files to import there.
import { existsSync, readFileSync } from 'node:fs';
import { cp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { execFile, spawn } from 'node:child_process';

export const ELGATO_UUID = 'com.cultoemoff.churchlowerthirds';
export const ELGATO_PACKAGE = `${ELGATO_UUID}.streamDeckPlugin`;
export const ULANZI_FOLDER = 'com.cultoemoff.churchlowerthirds.ulanziPlugin';

export type IntegrationName = 'streamdeck' | 'ulanzi';
export type IntegrationStatus = {
  name: IntegrationName;
  /** Installing is automated on Windows and macOS, where the installers ship the plugins */
  supported: boolean;
  /** The plugin package ships with this build of the program */
  bundled: boolean;
  bundledVersion?: string;
  /** Stream Deck / Ulanzi Studio found on this computer */
  appFound: boolean;
  installed: boolean;
  installedVersion?: string;
  updateAvailable: boolean;
};

export type IntegrationPaths = ReturnType<typeof integrationPaths>;
export function integrationPaths(
  env: NodeJS.ProcessEnv = process.env,
  home = homedir(),
  platform: NodeJS.Platform = process.platform,
) {
  if (platform === 'darwin') {
    const support = join(home, 'Library', 'Application Support');
    return {
      elgatoApp: '/Applications/Elgato Stream Deck.app',
      elgatoData: join(support, 'com.elgato.StreamDeck'),
      elgatoPlugin: join(support, 'com.elgato.StreamDeck', 'Plugins', `${ELGATO_UUID}.sdPlugin`),
      ulanziData: join(support, 'Ulanzi', 'UlanziDeck'),
      ulanziPlugins: join(support, 'Ulanzi', 'UlanziDeck', 'Plugins'),
      ulanziPlugin: join(support, 'Ulanzi', 'UlanziDeck', 'Plugins', ULANZI_FOLDER),
    };
  }
  const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
  const programFiles = env.ProgramFiles || 'C:\\Program Files';
  return {
    elgatoApp: join(programFiles, 'Elgato', 'StreamDeck', 'StreamDeck.exe'),
    elgatoData: join(appData, 'Elgato', 'StreamDeck'),
    elgatoPlugin: join(appData, 'Elgato', 'StreamDeck', 'Plugins', `${ELGATO_UUID}.sdPlugin`),
    ulanziData: join(appData, 'Ulanzi', 'UlanziDeck'),
    ulanziPlugins: join(appData, 'Ulanzi', 'UlanziDeck', 'Plugins'),
    ulanziPlugin: join(appData, 'Ulanzi', 'UlanziDeck', 'Plugins', ULANZI_FOLDER),
  };
}

/** Built packages: integrations/dist in a dev checkout, integrations/ in the installed app. */
export function findIntegrationsDir(appRoot: string) {
  const dev = join(appRoot, 'integrations', 'dist');
  return existsSync(join(dev, 'integrations.json')) ? dev : join(appRoot, 'integrations');
}

function manifestVersion(dir: string) {
  try {
    const v = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).Version;
    return typeof v === 'string' ? v : undefined;
  } catch {
    return undefined;
  }
}

type Packaged = { version: string; file: string };
type Bundle = {
  streamdeck?: { version: string };
  ulanzi?: { version: string };
  companion?: Packaged;
  spresenter?: Packaged;
};
/** What is handed over as a file: the Companion module (.tgz) and the Spresenter plugin (.zip). */
export type PackageName = 'companion' | 'spresenter';
export const PACKAGES: PackageName[] = ['companion', 'spresenter'];
const PACKAGE_FILE: Record<PackageName, RegExp> = {
  companion: /^[\w.-]+\.tgz$/,
  spresenter: /^[\w.-]+\.zip$/,
};

/**
 * A package that ships with this build, for the user to import in the other program. It is
 * not installed for them: neither Companion nor Spresenter has a folder a program may write to.
 */
export function packaged(dir: string, name: PackageName) {
  const c = bundle(dir)[name];
  if (!c || typeof c.file !== 'string' || !PACKAGE_FILE[name]?.test(c.file))
    return { bundled: false };
  const file = join(dir, c.file);
  return existsSync(file)
    ? { bundled: true, version: String(c.version), name: c.file, file }
    : { bundled: false };
}

/**
 * Saves a copy of the package in the user's Downloads folder (the home folder when there is
 * none) and says where: a page inside OBS cannot download a file by itself.
 */
export async function exportPackage(dir: string, name: PackageName, home = homedir()) {
  const m = packaged(dir, name);
  if (!m.bundled || !m.file || !m.name)
    throw new Error('This package is not part of this installation');
  const downloads = join(home, 'Downloads'),
    target = join(existsSync(downloads) ? downloads : home, m.name);
  await cp(m.file, target, { force: true });
  return { saved: target, version: m.version };
}
function bundle(dir: string): Bundle {
  try {
    return JSON.parse(readFileSync(join(dir, 'integrations.json'), 'utf8'));
  } catch {
    return {};
  }
}

/** Compares dotted versions; Stream Deck uses four parts (1.0.0.0). */
export function newerVersion(a?: string, b?: string) {
  if (!a) return false;
  if (!b) return true;
  const pa = a.split('.').map(Number),
    pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0,
      y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function integrationStatus(
  dir: string,
  paths: IntegrationPaths = integrationPaths(),
  platform = process.platform,
): IntegrationStatus[] {
  const b = bundle(dir);
  const supported = platform === 'win32' || platform === 'darwin';
  const sdInstalled = manifestVersion(paths.elgatoPlugin);
  const ulInstalled = manifestVersion(paths.ulanziPlugin);
  const sdBundled = existsSync(join(dir, ELGATO_PACKAGE)) ? b.streamdeck?.version : undefined;
  const ulBundled = existsSync(join(dir, ULANZI_FOLDER, 'manifest.json'))
    ? b.ulanzi?.version
    : undefined;
  return [
    {
      name: 'streamdeck',
      supported,
      bundled: !!sdBundled,
      bundledVersion: sdBundled,
      appFound: existsSync(paths.elgatoApp) || existsSync(paths.elgatoData),
      installed: !!sdInstalled,
      installedVersion: sdInstalled,
      updateAvailable: !!sdInstalled && newerVersion(sdBundled, sdInstalled),
    },
    {
      name: 'ulanzi',
      supported,
      bundled: !!ulBundled,
      bundledVersion: ulBundled,
      appFound: existsSync(paths.ulanziData),
      installed: !!ulInstalled,
      installedVersion: ulInstalled,
      updateAvailable: !!ulInstalled && newerVersion(ulBundled, ulInstalled),
    },
  ];
}

function powershell(command: string) {
  return new Promise<string>((resolve, reject) =>
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { windowsHide: true, timeout: 30_000 },
      (e, out) => (e ? reject(e) : resolve(String(out).trim())),
    ),
  );
}

/** Process control for Ulanzi Studio; replaced in tests. */
export type UlanziProcess = { stop(): Promise<string | undefined>; start(exe: string): void };
export const ulanziProcess: UlanziProcess = {
  // Ulanzi Studio only scans its plugin folder at start-up: close it before copying
  // (its plugin processes hold the old files) and open it again afterwards.
  async stop() {
    const exe = await powershell(
      "$p = Get-Process | Where-Object { $_.ProcessName -match '^ulanzi' -and $_.Path }; " +
        '$exe = ($p | Sort-Object StartTime | Select-Object -First 1).Path; ' +
        '$p | Stop-Process -Force -ErrorAction SilentlyContinue; ' +
        'if ($p) { Start-Sleep -Milliseconds 1500 }; $exe',
    );
    return exe || undefined;
  },
  start(exe) {
    spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
  },
};

/** macOS: Ulanzi Studio and its helper processes all run from inside its app bundle. */
export const ULANZI_MAC_BUNDLE = /^(.*\/Ulanzi ?Studio\.app)\//i;

/** Parses `ps -axo pid=,comm=` into the Ulanzi Studio processes and their app bundle. */
export function ulanziMacProcesses(ps: string) {
  const pids: number[] = [];
  let app: string | undefined;
  for (const line of ps.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(.+)$/);
    const bundle = m?.[2].match(ULANZI_MAC_BUNDLE);
    if (!m || !bundle) continue;
    pids.push(Number(m[1]));
    app ??= bundle[1];
  }
  return { pids, app };
}

export const ulanziProcessMac: UlanziProcess = {
  async stop() {
    const ps = await new Promise<string>((resolve) =>
      execFile('/bin/ps', ['-axo', 'pid=,comm='], { timeout: 10_000 }, (_e, out) =>
        resolve(String(out ?? '')),
      ),
    );
    const { pids, app } = ulanziMacProcesses(ps);
    for (const pid of pids) {
      try {
        process.kill(pid, 'SIGTERM');
      } catch {
        // Already gone.
      }
    }
    if (pids.length) await new Promise((r) => setTimeout(r, 1500));
    return app;
  },
  start(app) {
    spawn('/usr/bin/open', ['-a', app], { detached: true, stdio: 'ignore' }).unref();
  },
};

export type InstallResult = {
  name: IntegrationName;
  result: 'opened' | 'installed';
  restarted?: boolean;
};

export async function installIntegration(
  name: string,
  dir: string,
  paths: IntegrationPaths = integrationPaths(),
  {
    platform = process.platform,
    proc = platform === 'darwin' ? ulanziProcessMac : ulanziProcess,
    open = (file: string) => openFile(file, platform),
  }: {
    platform?: NodeJS.Platform;
    proc?: UlanziProcess;
    open?: (file: string) => void;
  } = {},
): Promise<InstallResult> {
  if (name !== 'streamdeck' && name !== 'ulanzi') throw new Error('Unknown integration');
  if (platform !== 'win32' && platform !== 'darwin')
    throw new Error('Plugin install is only available on Windows and macOS');
  const status = integrationStatus(dir, paths, platform).find((s) => s.name === name)!;
  if (!status.bundled) throw new Error('Plugin package not found in this installation');
  if (!status.appFound)
    throw new Error(
      name === 'streamdeck' ? 'Stream Deck app not found' : 'Ulanzi Studio not found',
    );
  if (name === 'streamdeck') {
    // Elgato's own install flow: Stream Deck asks the user to confirm and loads the plugin.
    open(join(dir, ELGATO_PACKAGE));
    return { name, result: 'opened' };
  }
  const exe = await proc.stop();
  await rm(paths.ulanziPlugin, { recursive: true, force: true });
  await cp(join(dir, ULANZI_FOLDER), paths.ulanziPlugin, { recursive: true });
  if (exe) proc.start(exe);
  return { name, result: 'installed', restarted: !!exe };
}

function openFile(file: string, platform: NodeJS.Platform) {
  const [cmd, args] = platform === 'darwin' ? ['/usr/bin/open', [file]] : ['explorer.exe', [file]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
}
