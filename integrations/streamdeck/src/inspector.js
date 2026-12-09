// Stream Deck property inspector: Stream Deck calls connectElgatoStreamDeckSocket().
import { createInspector, kindFromAction } from '../../core/inspector.js';

window.connectElgatoStreamDeckSocket = (port, uuid, registerEvent, info, actionInfo) => {
  const action = JSON.parse(actionInfo);
  const app = JSON.parse(info);
  const kind = kindFromAction(action.action);
  const lang =
    { es: 'es', de: 'de', fr: 'fr', it: 'it', pt: 'pt' }[
      String(app.application?.language).slice(0, 2)
    ] || 'en';
  const ws = new WebSocket('ws://127.0.0.1:' + port);
  const send = (msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
  let inspector;
  ws.onopen = () => {
    send({ event: registerEvent, uuid });
    inspector = createInspector({
      root: document.getElementById('form'),
      kind,
      lang,
      cls: { item: 'item', label: 'label', value: 'value' },
      save: (settings) => send({ event: 'setSettings', context: uuid, payload: settings }),
      requestLists: () =>
        send({
          event: 'sendToPlugin',
          action: action.action,
          context: uuid,
          payload: { type: 'lists' },
        }),
    });
    inspector.setSettings(action.payload?.settings);
  };
  ws.onmessage = (m) => {
    const e = JSON.parse(m.data);
    if (e.event === 'sendToPropertyInspector' && e.payload?.type === 'lists')
      inspector?.setLists(e.payload);
    if (e.event === 'didReceiveSettings') inspector?.setSettings(e.payload?.settings);
  };
};
