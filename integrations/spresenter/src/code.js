// Church Lower Thirds for Spresenter: the logic thread. It watches what Spresenter puts on
// air and, by the rules the person made in the panel, shows and hides the graphics of
// Church Lower Thirds, which runs on this same computer. Everything it asks of Church Lower
// Thirds goes over plain HTTP to 127.0.0.1.
import { changes, cleanRule, cleanRules, holding, onAir, ELEMENTS } from './rules.js';

const FIRST_PORT = 8795,
  PORTS = 10;

export function start(sp, { pollMs = 3000, setTimer = setInterval } = {}) {
  let port = 0,
    clt = null, // what Church Lower Thirds says of itself, or null while it does not answer
    rules = [],
    held = [],
    air = [],
    baseline = false,
    scanning = Promise.resolve();

  async function http(path, method = 'GET') {
    const r = await sp.net.httpRequest({
      url: `http://127.0.0.1:${port}${path}`,
      method,
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : '{}',
      timeoutMs: 3000,
    });
    let data = null;
    try {
      data = r.body ? JSON.parse(r.body) : null;
    } catch {
      /* not JSON */
    }
    if (!r.ok) throw new Error(data?.error || r.error || `HTTP ${r.status}`);
    return data;
  }
  /** The program takes the next port when its own is busy: it is looked for among them. */
  async function find() {
    const saved = Number(await sp.storage.get('port').catch(() => 0));
    const tries = [
      ...new Set([port, saved, ...Array.from({ length: PORTS }, (_, i) => FIRST_PORT + i)]),
    ];
    for (const p of tries.filter((n) => Number.isInteger(n) && n > 0)) {
      port = p;
      try {
        const s = await http('/api/integrations/state');
        if (s?.app !== 'church-lower-thirds') continue;
        if (p !== saved) sp.storage.set('port', p).catch(() => {});
        return s;
      } catch {
        // Nobody there, or another program: the next one.
      }
    }
    port = 0;
    return null;
  }
  async function refresh() {
    try {
      clt = port ? await http('/api/integrations/state') : await find();
      if (clt?.app !== 'church-lower-thirds') clt = await find();
    } catch {
      clt = await find();
    }
    push();
  }
  async function command(path) {
    if (!port) await refresh();
    if (!port) throw new Error('Church Lower Thirds is not open on this computer');
    await http(path, 'POST');
  }

  /** What every output shows now. An output that cannot be read counts as showing nothing. */
  async function read() {
    const outputs = await sp.outputs.list();
    return onAir(
      await Promise.all(
        outputs.map(async (o) => {
          const id = String(o.index);
          const [layers, states] = await Promise.all([
            sp.live.read(id).catch(() => []),
            sp.live.readState(id).catch(() => []),
          ]);
          return { index: o.index, layers, states };
        }),
      ),
    );
  }
  /** One scan at a time, in order: two changes in a row never run a rule twice. */
  function scan() {
    scanning = scanning
      .catch(() => {})
      .then(async () => {
        air = await read();
        if (!baseline) {
          // What was already on air when the plugin started is only noted: nothing is shown
          // or hidden because Spresenter (or the plugin) was restarted in the middle of a service.
          baseline = true;
          held = holding(rules, air);
          return push();
        }
        const next = changes(rules, held, air);
        held = next.holding;
        for (const path of next.commands)
          await command(path).catch((e) => say(`${path}: ${e.message}`));
        if (next.commands.length) await refresh();
        else push();
      });
    return scanning;
  }

  const say = (message) => sp.ui.postMessage({ type: 'error', message });
  function push() {
    sp.ui.postMessage({
      type: 'state',
      online: !!clt,
      port,
      clt,
      rules,
      held,
      air,
    });
  }
  async function saveRules(next) {
    rules = cleanRules(next);
    await sp.storage.set('rules', rules);
    // A new rule about something already on air waits for the next time it goes on air.
    held = holding(rules, air);
    push();
  }

  sp.ui.onmessage = async (msg) => {
    if (!msg || typeof msg !== 'object') return;
    try {
      if (msg.type === 'init') {
        await refresh();
        await scan();
      } else if (msg.type === 'live') {
        if (!ELEMENTS.includes(msg.element)) return;
        await command(`/api/live/${msg.element}/toggle`);
        await refresh();
      } else if (msg.type === 'hideall') {
        await command('/api/live/all/hide');
        await refresh();
      } else if (msg.type === 'search') {
        const found = await sp.assets.search(String(msg.q || '').slice(0, 80));
        sp.ui.postMessage({
          type: 'results',
          assets: (found || [])
            .slice(0, 40)
            .map((a) => ({ guid: a.guid, title: a.title || '', type: a.type || '' })),
        });
      } else if (msg.type === 'addRule') {
        const rule = cleanRule(msg.rule);
        if (rule) await saveRules([...rules, rule]);
      } else if (msg.type === 'removeRule') {
        await saveRules(rules.filter((r) => r.id !== msg.id));
      } else if (msg.type === 'toggleRule') {
        await saveRules(rules.map((r) => (r.id === msg.id ? { ...r, enabled: !r.enabled } : r)));
      }
    } catch (e) {
      say(e.message);
    }
  };

  // Nodes for Spresenter's own automations, for whoever prefers to build the rule there.
  try {
    const auto = sp.automation;
    auto?.registerCategory?.({ key: 'clt', label: 'Church Lower Thirds', icon: 'captions' });
    auto?.registerNode?.({
      id: 'element',
      name: 'Church Lower Thirds: element',
      description: 'Shows or hides an element of Church Lower Thirds.',
      category: 'clt',
      config: {
        element: { type: 'select', label: 'Element', default: 'top', options: ELEMENTS },
        action: {
          type: 'select',
          label: 'Action',
          default: 'show',
          options: ['show', 'hide', 'toggle'],
        },
      },
      execute: (_payload, c) =>
        command(
          `/api/live/${ELEMENTS.includes(c?.element) ? c.element : 'top'}/${
            ['show', 'hide', 'toggle'].includes(c?.action) ? c.action : 'show'
          }`,
        ),
    });
    auto?.registerNode?.({
      id: 'name',
      name: 'Church Lower Thirds: name',
      description: 'Shows a name of the list, by its position (1 = the first).',
      category: 'clt',
      config: { n: { type: 'number', label: 'Position in the list', default: 1 } },
      execute: (_payload, c) =>
        command(`/api/live/lower/show?item=${Math.max(1, Math.round(Number(c?.n) || 1))}`),
    });
    auto?.registerNode?.({
      id: 'rundown-next',
      name: 'Church Lower Thirds: next step of the order of service',
      category: 'clt',
      execute: () => command('/api/rundown/next'),
    });
    auto?.registerNode?.({
      id: 'hide-all',
      name: 'Church Lower Thirds: take everything off air',
      category: 'clt',
      execute: () => command('/api/live/all/hide'),
    });
  } catch {
    // An older Spresenter without automations: the rules of the panel work all the same.
  }

  const ready = (async () => {
    rules = cleanRules(await sp.storage.get('rules').catch(() => []));
    await refresh();
    await scan();
    sp.on('live', () => scan());
    sp.on('state', () => scan());
    // The lists of Church Lower Thirds (names, profiles) and what it has on air, for the panel.
    setTimer(() => refresh(), pollMs);
  })();
  return { ready, scan, refresh };
}
