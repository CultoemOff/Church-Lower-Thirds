// Elgato Stream Deck plugin (Node.js, Stream Deck SDK v2 WebSocket protocol).
// Stream Deck starts it with: -port <n> -pluginUUID <uuid> -registerEvent <event> -info <json>
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import WebSocket from 'ws';
import { CltClient } from '../../core/clt.js';
import { Keys, kindOf } from '../../core/keys.js';

const args = {};
for (let i = 2; i < process.argv.length - 1; i += 2)
  args[process.argv[i].replace(/^-+/, '')] = process.argv[i + 1];

// bin/plugin.js → plugin root
const root = join(dirname(process.argv[1] || '.'), '..');
const images = new Map();
function image(name) {
  if (!images.has(name)) {
    try {
      const png = readFileSync(join(root, 'imgs', 'keys', `${name}@2x.png`));
      images.set(name, 'data:image/png;base64,' + png.toString('base64'));
    } catch {
      images.set(name, null);
    }
  }
  return images.get(name);
}

const ws = new WebSocket(`ws://127.0.0.1:${args.port}`);
const send = (msg) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

const drawn = new Map();
const ui = {
  draw(context, img, title) {
    // Skip identical redraws: every change in the program re-renders all keys.
    const key = img + '\u0000' + title;
    if (drawn.get(context) === key) return;
    drawn.set(context, key);
    const data = image(img);
    if (data) send({ event: 'setImage', context, payload: { image: data, target: 0 } });
    if (title !== null) send({ event: 'setTitle', context, payload: { title, target: 0 } });
  },
  alert: (context) => send({ event: 'showAlert', context }),
  ok: (context) => send({ event: 'showOk', context }),
};

const clt = new CltClient();
const keys = new Keys(clt, ui);
// Property inspectors currently open: they get fresh lists when names or profiles change.
const inspectors = new Map();
const sendLists = (context, action) =>
  send({
    event: 'sendToPropertyInspector',
    action,
    context,
    payload: { type: 'lists', ...keys.lists() },
  });
clt.on('change', () => {
  for (const [context, action] of inspectors) sendLists(context, action);
});

ws.on('open', () => {
  send({ event: args.registerEvent, uuid: args.pluginUUID });
  clt.start();
});
ws.on('close', () => process.exit(0));
ws.on('message', (data) => {
  let e;
  try {
    e = JSON.parse(String(data));
  } catch {
    return;
  }
  const { event, context, action, payload } = e;
  switch (event) {
    case 'willAppear':
      drawn.delete(context);
      keys.appear(context, kindOf(action), payload?.settings);
      break;
    case 'willDisappear':
      keys.disappear(context);
      drawn.delete(context);
      inspectors.delete(context);
      break;
    case 'didReceiveSettings':
      keys.update(context, payload?.settings);
      break;
    case 'keyDown':
      keys.press(context);
      break;
    case 'keyUp':
      keys.release(context);
      break;
    case 'propertyInspectorDidAppear':
      inspectors.set(context, action);
      sendLists(context, action);
      break;
    case 'propertyInspectorDidDisappear':
      inspectors.delete(context);
      break;
    case 'sendToPlugin':
      if (payload?.type === 'lists') {
        inspectors.set(context, action);
        clt.refresh().finally(() => sendLists(context, action));
      }
      break;
  }
});
