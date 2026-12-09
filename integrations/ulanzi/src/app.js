// Ulanzi Studio plugin (D200 and other Ulanzi Deck devices), Node.js main service.
// Ulanzi Studio starts it with: <address> <port> <language>
import UlanziApi from '../vendor/common-node/index.js';
import { CltClient } from '../../core/clt.js';
import { Keys, kindOf } from '../../core/keys.js';

const PLUGIN_UUID = 'com.cultoemoff.ulanzistudio.churchlowerthirds';
const $UD = new UlanziApi();

const drawn = new Map();
const ui = {
  draw(context, image, title) {
    const key = image + '\u0000' + title;
    if (drawn.get(context) === key) return;
    drawn.set(context, key);
    $UD.setPathIcon(context, `resources/keys/${image}.png`, title || '');
  },
  alert: (context) => $UD.showAlert(context),
};

const clt = new CltClient();
const keys = new Keys(clt, ui);
const inspectors = new Set();
const sendLists = (context) =>
  $UD.sendToPropertyInspector({ type: 'lists', ...keys.lists() }, context);
clt.on('change', () => {
  for (const context of inspectors) sendLists(context);
});

// Ulanzi sends keydown and then "run" for a confirmed press. The keys act on keydown; "run"
// is only a fallback for hosts that do not send keydown.
const downAt = new Map();

$UD.connect(PLUGIN_UUID);
$UD.onConnected(() => clt.start());
$UD.onAdd((m) => {
  drawn.delete(m.context);
  keys.appear(m.context, kindOf(m.uuid), m.param);
});
$UD.onParamFromApp((m) => keys.update(m.context, m.param));
$UD.onParamFromPlugin((m) => keys.update(m.context, m.param));
$UD.onSetActive((m) => {
  if (m.active) {
    drawn.delete(m.context);
    keys.draw(m.context);
  }
});
$UD.onKeyDown((m) => {
  downAt.set(m.context, Date.now());
  keys.press(m.context);
});
$UD.onKeyUp((m) => keys.release(m.context));
$UD.onRun((m) => {
  if (Date.now() - (downAt.get(m.context) || 0) < 3000) return;
  keys.press(m.context).then(() => keys.release(m.context));
});
$UD.onClear((m) => {
  for (const item of m.param || []) {
    keys.disappear(item.context);
    drawn.delete(item.context);
    inspectors.delete(item.context);
  }
});
$UD.onSendToPlugin((m) => {
  if ((m.payload || m.param)?.type === 'lists') {
    inspectors.add(m.context);
    clt.refresh().finally(() => sendLists(m.context));
  }
});
$UD.onClose(() => process.exit(0));
