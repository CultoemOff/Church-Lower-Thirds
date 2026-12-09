// Church Lower Thirds for Spresenter: the panel. It only talks to the plugin's own logic
// thread (code.js), which talks to Spresenter and to Church Lower Thirds.
import { postMessage, onMessage } from '@spresenter/plugin-sdk/ui';
import {
  injectStyles,
  Root,
  Panel,
  Field,
  TextInput,
  Select,
  Checkbox,
  Button,
  StatusIndicator,
  Alert,
  Hint,
  el,
} from '@spresenter/plugin-sdk/ui-kit';
import { ELEMENTS } from '../rules.js';

const T = {
  pt: {
    connected: 'Conectado ao Church Lower Thirds',
    offline: 'Church Lower Thirds não está aberto neste computador',
    offlineHelp: 'Abra o Church Lower Thirds. O plugin o encontra sozinho.',
    elements: 'Elementos',
    hideall: 'Tirar tudo do ar',
    rules: 'Quando uma mídia entrar no ar',
    rulesHelp:
      'Escolha uma mídia do Spresenter e o que o Church Lower Thirds faz quando ela entra no ar. A regra vale da próxima vez que a mídia entrar.',
    none: 'Nenhuma regra ainda.',
    media: 'Mídia',
    onAirNow: 'No ar agora',
    found: 'Encontradas na biblioteca',
    search: 'Procurar na biblioteca…',
    find: 'Procurar',
    choose: 'Escolha…',
    then: 'Faz isto',
    showElement: 'Mostra: {x}',
    showName: 'Mostra o nome: {x}',
    next: 'Roteiro: próximo passo',
    restart: 'Roteiro: recomeçar',
    profile: 'Troca para o perfil: {x}',
    leave: 'Esconder quando a mídia sair do ar',
    add: 'Adicionar regra',
    remove: 'Excluir',
    andHide: 'esconde ao sair',
    anyOutput: 'Em qualquer saída',
    output: 'Só na saída {x}',
    lower: 'Nome',
    top: 'Selo superior',
    ticker: 'Barra inferior',
    card: 'Ofertas e Dízimos',
    agenda: 'Agenda',
    social: 'Redes sociais',
    comment: 'Comentário',
    countdown: 'Contagem',
    raffle: 'Sorteio',
    bug: 'Logo',
  },
  en: {
    connected: 'Connected to Church Lower Thirds',
    offline: 'Church Lower Thirds is not open on this computer',
    offlineHelp: 'Open Church Lower Thirds. The plugin finds it by itself.',
    elements: 'Elements',
    hideall: 'Take everything off air',
    rules: 'When a media goes on air',
    rulesHelp:
      'Choose a media of Spresenter and what Church Lower Thirds does when it goes on air. The rule holds from the next time the media goes on air.',
    none: 'No rule yet.',
    media: 'Media',
    onAirNow: 'On air now',
    found: 'Found in the library',
    search: 'Search the library…',
    find: 'Search',
    choose: 'Choose…',
    then: 'Do this',
    showElement: 'Show: {x}',
    showName: 'Show the name: {x}',
    next: 'Order of service: next step',
    restart: 'Order of service: start over',
    profile: 'Change to the profile: {x}',
    leave: 'Hide when the media leaves the air',
    add: 'Add rule',
    remove: 'Remove',
    andHide: 'hides when it leaves',
    anyOutput: 'On any output',
    output: 'Only on output {x}',
    lower: 'Name',
    top: 'Corner badge',
    ticker: 'Bottom bar',
    card: 'Offerings & Tithes',
    agenda: 'Schedule',
    social: 'Social networks',
    comment: 'Comment',
    countdown: 'Countdown',
    raffle: 'Raffle',
    bug: 'Logo',
  },
  es: {
    connected: 'Conectado a Church Lower Thirds',
    offline: 'Church Lower Thirds no está abierto en este ordenador',
    offlineHelp: 'Abre Church Lower Thirds. El plugin lo encuentra solo.',
    elements: 'Elementos',
    hideall: 'Quitar todo del aire',
    rules: 'Cuando un medio salga al aire',
    rulesHelp:
      'Elige un medio de Spresenter y lo que hace Church Lower Thirds cuando sale al aire. La regla vale desde la próxima vez que el medio salga al aire.',
    none: 'Ninguna regla todavía.',
    media: 'Medio',
    onAirNow: 'Al aire ahora',
    found: 'Encontrados en la biblioteca',
    search: 'Buscar en la biblioteca…',
    find: 'Buscar',
    choose: 'Elige…',
    then: 'Hace esto',
    showElement: 'Muestra: {x}',
    showName: 'Muestra el nombre: {x}',
    next: 'Guion: paso siguiente',
    restart: 'Guion: reiniciar',
    profile: 'Cambia al perfil: {x}',
    leave: 'Ocultar cuando el medio salga del aire',
    add: 'Añadir regla',
    remove: 'Eliminar',
    andHide: 'oculta al salir',
    anyOutput: 'En cualquier salida',
    output: 'Solo en la salida {x}',
    lower: 'Nombre',
    top: 'Sello superior',
    ticker: 'Barra inferior',
    card: 'Ofrendas y Diezmos',
    agenda: 'Agenda',
    social: 'Redes sociales',
    comment: 'Comentario',
    countdown: 'Cuenta',
    raffle: 'Sorteo',
    bug: 'Logo',
  },
  it: {
    connected: 'Connesso a Church Lower Thirds',
    offline: 'Church Lower Thirds non è aperto su questo computer',
    offlineHelp: 'Apri Church Lower Thirds. Il plugin lo trova da solo.',
    elements: 'Elementi',
    hideall: 'Togli tutto dallo schermo',
    rules: 'Quando un contenuto va in onda',
    rulesHelp:
      'Scegli un contenuto di Spresenter e che cosa fa Church Lower Thirds quando va in onda. La regola vale dalla prossima volta che il contenuto va in onda.',
    none: 'Ancora nessuna regola.',
    media: 'Contenuto',
    onAirNow: 'In onda adesso',
    found: 'Trovati nella libreria',
    search: 'Cerca nella libreria…',
    find: 'Cerca',
    choose: 'Scegli…',
    then: 'Fa questo',
    showElement: 'Mostra: {x}',
    showName: 'Mostra il nome: {x}',
    next: 'Scaletta: passo successivo',
    restart: 'Scaletta: ricomincia',
    profile: 'Passa al profilo: {x}',
    leave: 'Nascondi quando il contenuto esce',
    add: 'Aggiungi regola',
    remove: 'Elimina',
    andHide: "nasconde all'uscita",
    anyOutput: 'Su qualsiasi uscita',
    output: "Solo sull'uscita {x}",
    lower: 'Nome',
    top: 'Badge in alto',
    ticker: 'Barra inferiore',
    card: 'Offerte e Decime',
    agenda: 'Programma',
    social: 'Social',
    comment: 'Commento',
    countdown: 'Conteggio',
    raffle: 'Sorteggio',
    bug: 'Logo',
  },
  de: {
    connected: 'Mit Church Lower Thirds verbunden',
    offline: 'Church Lower Thirds ist auf diesem Computer nicht geöffnet',
    offlineHelp: 'Öffne Church Lower Thirds. Das Plugin findet es von selbst.',
    elements: 'Elemente',
    hideall: 'Alles ausblenden',
    rules: 'Wenn ein Medium auf Sendung geht',
    rulesHelp:
      'Wähle ein Medium aus Spresenter und was Church Lower Thirds tut, wenn es auf Sendung geht. Die Regel gilt ab dem nächsten Mal, wenn das Medium auf Sendung geht.',
    none: 'Noch keine Regel.',
    media: 'Medium',
    onAirNow: 'Jetzt auf Sendung',
    found: 'In der Bibliothek gefunden',
    search: 'In der Bibliothek suchen…',
    find: 'Suchen',
    choose: 'Wählen…',
    then: 'Das tun',
    showElement: 'Einblenden: {x}',
    showName: 'Namen einblenden: {x}',
    next: 'Ablauf: nächster Schritt',
    restart: 'Ablauf: neu beginnen',
    profile: 'Zum Profil wechseln: {x}',
    leave: 'Ausblenden, wenn das Medium endet',
    add: 'Regel hinzufügen',
    remove: 'Löschen',
    andHide: 'blendet am Ende aus',
    anyOutput: 'Auf jedem Ausgang',
    output: 'Nur auf Ausgang {x}',
    lower: 'Name',
    top: 'Eck-Badge',
    ticker: 'Untere Leiste',
    card: 'Opfer und Zehnten',
    agenda: 'Programm',
    social: 'Soziale Netzwerke',
    comment: 'Kommentar',
    countdown: 'Countdown',
    raffle: 'Verlosung',
    bug: 'Logo',
  },
  fr: {
    connected: 'Connecté à Church Lower Thirds',
    offline: "Church Lower Thirds n'est pas ouvert sur cet ordinateur",
    offlineHelp: 'Ouvrez Church Lower Thirds. Le plugin le trouve tout seul.',
    elements: 'Éléments',
    hideall: "Tout retirer de l'antenne",
    rules: "Quand un média passe à l'antenne",
    rulesHelp:
      "Choisissez un média de Spresenter et ce que fait Church Lower Thirds quand il passe à l'antenne. La règle vaut à partir de la prochaine fois que le média passe à l'antenne.",
    none: 'Aucune règle pour le moment.',
    media: 'Média',
    onAirNow: "À l'antenne maintenant",
    found: 'Trouvés dans la bibliothèque',
    search: 'Chercher dans la bibliothèque…',
    find: 'Chercher',
    choose: 'Choisir…',
    then: 'Faire ceci',
    showElement: 'Afficher : {x}',
    showName: 'Afficher le nom : {x}',
    next: 'Déroulé : étape suivante',
    restart: 'Déroulé : recommencer',
    profile: 'Passer au profil : {x}',
    leave: "Masquer quand le média quitte l'antenne",
    add: 'Ajouter la règle',
    remove: 'Supprimer',
    andHide: 'masque à la sortie',
    anyOutput: "Sur n'importe quelle sortie",
    output: 'Seulement sur la sortie {x}',
    lower: 'Nom',
    top: 'Badge de coin',
    ticker: 'Barre du bas',
    card: 'Offrandes & Dîmes',
    agenda: 'Programme',
    social: 'Réseaux sociaux',
    comment: 'Commentaire',
    countdown: 'Décompte',
    raffle: 'Tirage',
    bug: 'Logo',
  },
};
// Until Church Lower Thirds says its language, the one of this computer.
let lang = T[(navigator.language || '').slice(0, 2)] ? navigator.language.slice(0, 2) : 'en';
const t = (k, x) => (T[lang][k] ?? T.en[k] ?? k).replace('{x}', x ?? '');

injectStyles();
const root = document.getElementById('root');
let state = { online: false, clt: null, rules: [], held: [], air: [] },
  results = [],
  error = '',
  // The rule being made: kept while the panel redraws.
  draft = { asset: '', action: 'element:top', leave: true, output: '', q: '' };

/** What a rule does, in words. */
function says(action) {
  const a = action || {};
  if (a.kind === 'element') return t('showElement', t(a.element));
  if (a.kind === 'name') {
    const n = state.clt?.names?.find((x) => x.id === a.item);
    return t('showName', n?.line1 || a.label || '?');
  }
  if (a.kind === 'rundown') return t(a.action === 'restart' ? 'restart' : 'next');
  if (a.kind === 'profile') {
    const p = state.clt?.profiles?.find((x) => x.id === a.profile);
    return t('profile', p?.name || a.label || '?');
  }
  return t('hideall');
}
/** The choice of the "do this" list, as the action a rule keeps. */
function actionOf(value) {
  const [kind, ref] = value.split(/:(.*)/s);
  if (kind === 'element') return { kind, element: ref };
  if (kind === 'name')
    return { kind, item: ref, label: state.clt?.names?.find((n) => n.id === ref)?.line1 || '' };
  if (kind === 'rundown') return { kind, action: ref };
  if (kind === 'profile')
    return {
      kind,
      profile: ref,
      label: state.clt?.profiles?.find((p) => p.id === ref)?.name || '',
    };
  return { kind: 'hideall' };
}

function render() {
  if (state.clt?.language && T[state.clt.language.slice(0, 2)])
    lang = state.clt.language.slice(0, 2);
  document.documentElement.lang = lang;
  const clt = state.clt,
    status = StatusIndicator({
      state: state.online ? 'ok' : 'error',
      label: state.online ? t('connected') : t('offline'),
      detail: state.online ? `v${clt.version}` : '',
    });
  const parts = [status];
  if (error) parts.push(Alert({ variant: 'error', text: error }));
  if (!state.online) parts.push(Hint(t('offlineHelp')));
  else {
    // ---- the elements, to show and hide by hand ----
    const grid = el('div', { className: 'cltGrid' });
    for (const id of ELEMENTS) {
      const e = clt.elements?.[id];
      if (!e?.enabled) continue;
      const b = Button({
        label: t(id),
        size: 'sm',
        onClick: () => postMessage({ type: 'live', element: id }),
      });
      if (e.on) b.classList.add('onAir');
      grid.append(b);
    }
    parts.push(
      Panel({
        label: t('elements'),
        children: [
          grid,
          Button({
            label: t('hideall'),
            variant: 'ghost',
            size: 'sm',
            onClick: () => postMessage({ type: 'hideall' }),
          }),
        ],
      }),
    );
  }

  // ---- the rules ----
  const list = el('ul', { className: 'cltRules' });
  for (const r of state.rules) {
    const on = el('input', { type: 'checkbox', checked: r.enabled });
    on.addEventListener('change', () => postMessage({ type: 'toggleRule', id: r.id }));
    list.append(
      el(
        'li',
        {
          className:
            'cltRule' + (state.held.includes(r.id) ? ' holding' : '') + (r.enabled ? '' : ' off'),
        },
        on,
        el(
          'div',
          {},
          el('b', {}, r.asset.title || r.asset.guid),
          el(
            'small',
            {},
            [
              says(r.action),
              r.leave ? t('andHide') : '',
              r.output !== '' ? t('output', String(Number(r.output) + 1)) : '',
            ]
              .filter(Boolean)
              .join(' · '),
          ),
        ),
        Button({
          label: t('remove'),
          variant: 'ghost',
          size: 'sm',
          onClick: () => postMessage({ type: 'removeRule', id: r.id }),
        }),
      ),
    );
  }

  // The media to choose from: what is on air now, then what the search found.
  const seen = new Set(),
    media = [{ value: '', label: t('choose') }];
  const offer = (a, group) => {
    const key = a.guid || a.title;
    if (!key || seen.has(key)) return;
    seen.add(key);
    media.push({
      value: JSON.stringify({ guid: a.guid, title: a.title, type: a.type }),
      label: `${group}: ${a.title || a.guid}`,
    });
  };
  for (const a of state.air) offer(a, t('onAirNow'));
  for (const a of results) offer(a, t('found'));
  if (draft.asset && !media.some((m) => m.value === draft.asset)) draft.asset = '';

  const actions = ELEMENTS.filter((id) => clt?.elements?.[id]?.enabled !== false).map((id) => ({
    value: `element:${id}`,
    label: t('showElement', t(id)),
  }));
  for (const n of clt?.names || [])
    actions.push({ value: `name:${n.id}`, label: t('showName', n.line1) });
  actions.push(
    { value: 'rundown:next', label: t('next') },
    { value: 'rundown:restart', label: t('restart') },
  );
  for (const p of clt?.profiles || [])
    actions.push({ value: `profile:${p.id}`, label: t('profile', p.name) });
  actions.push({ value: 'hideall:', label: t('hideall') });
  if (!actions.some((a) => a.value === draft.action)) draft.action = actions[0].value;
  const canLeave = /^(element|name):/.test(draft.action);

  const outputs = [...new Set(state.air.map((a) => a.output))].sort();
  const add = Button({
    label: t('add'),
    variant: 'primary',
    disabled: !draft.asset,
    onClick: () => {
      postMessage({
        type: 'addRule',
        rule: {
          asset: JSON.parse(draft.asset),
          action: actionOf(draft.action),
          leave: canLeave && draft.leave,
          output: draft.output,
        },
      });
      draft.asset = '';
    },
  });
  const q = TextInput({
    value: draft.q,
    placeholder: t('search'),
    onInput: (v) => (draft.q = v),
  });
  const search = () => draft.q.trim() && postMessage({ type: 'search', q: draft.q.trim() });
  q.addEventListener('keydown', (e) => e.key === 'Enter' && search());
  parts.push(
    Panel({
      label: t('rules'),
      children: [
        Hint(t('rulesHelp')),
        state.rules.length ? list : Hint(t('none')),
        el(
          'div',
          { className: 'cltNew' },
          el(
            'div',
            { className: 'cltSearch' },
            q,
            Button({ label: t('find'), size: 'sm', onClick: search }),
          ),
          Field({
            label: t('media'),
            control: Select({
              value: draft.asset,
              options: media,
              onChange: (v) => {
                draft.asset = v;
                render();
              },
            }),
          }),
          Field({
            label: t('then'),
            control: Select({
              value: draft.action,
              options: actions,
              onChange: (v) => {
                draft.action = v;
                render();
              },
            }),
          }),
          outputs.length > 1
            ? Select({
                value: draft.output,
                options: [{ value: '', label: t('anyOutput') }].concat(
                  outputs.map((o) => ({ value: o, label: t('output', String(Number(o) + 1)) })),
                ),
                onChange: (v) => (draft.output = v),
              })
            : null,
          canLeave
            ? Checkbox({
                label: t('leave'),
                checked: draft.leave,
                onChange: (v) => (draft.leave = v),
              })
            : null,
          add,
        ),
      ],
    }),
  );
  // Typing in the search box must survive a redraw that a poll causes.
  const typing = document.activeElement?.classList?.contains('sp-input');
  root.replaceChildren(Root(...parts));
  if (typing) {
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
  }
}

let last = '';
onMessage((msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'state') {
    state = msg;
    error = '';
  } else if (msg.type === 'results') results = msg.assets || [];
  else if (msg.type === 'error') error = String(msg.message || '');
  else return;
  // The poll says the same thing most of the time: the panel is redrawn only when it changes.
  const now = JSON.stringify([state, results, error]);
  if (now === last) return;
  last = now;
  render();
});
render();
postMessage({ type: 'init' });
