// Ulanzi property inspector; the Ulanzi HTML SDK (libs/js) provides the global $UD.
/* global $UD */
import { createInspector, kindFromAction } from '../../core/inspector.js';

$UD.connect('com.cultoemoff.ulanzistudio.churchlowerthirds.element');
const kind = kindFromAction($UD.uuid);
const lang =
  { pt: 'pt', es: 'es', de: 'de', fr: 'fr', it: 'it', en: 'en' }[
    String($UD.language).slice(0, 2)
  ] || 'en';
let inspector;
$UD.onConnected(() => {
  inspector = createInspector({
    root: document.getElementById('form'),
    kind,
    lang,
    cls: { item: 'uspi-item', label: 'uspi-item-label', value: 'uspi-item-value' },
    save: (settings) => $UD.sendParamFromPlugin(settings),
    requestLists: () => $UD.sendToPlugin({ type: 'lists' }),
  });
});
$UD.onAdd((m) => inspector?.setSettings(m.param));
$UD.onParamFromApp((m) => inspector?.setSettings(m.param));
$UD.onSendToPropertyInspector((m) => {
  const data = m.payload || m.param;
  if (data?.type === 'lists') inspector?.setLists(data);
});
