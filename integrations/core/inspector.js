// Property inspector shared by the Stream Deck and Ulanzi plugins: the few choices of each
// key. The lists (names, profiles) come from the plugin, which has them from the program.
import { DEFAULTS, ELEMENTS, KINDS } from './keys.js';
import { lang as langOf, word } from './words.js';

const STR = {
  pt: {
    element: 'Elemento',
    action: 'Ação',
    toggle: 'Mostrar / esconder',
    show: 'Só mostrar',
    hide: 'Só esconder',
    name: 'Nome',
    choose: 'Escolha…',
    noGroup: 'Sem grupo',
    rundown: 'Roteiro',
    raffle: 'Sorteio',
    profile: 'Perfil',
    offline: 'O Church Lower Thirds não está aberto neste computador.',
    noNames: 'Nenhum nome salvo na lista do Church Lower Thirds.',
    disabled: 'Esta categoria está desativada nas configurações do Church Lower Thirds.',
    elementHelp: 'A tecla acende enquanto o elemento está no ar.',
    nameHelp: 'Mostra este nome; outro toque esconde. A tecla acende enquanto ele está no ar.',
    rundownHelp: 'A tecla mostra o que o próximo passo vai colocar no ar.',
    profileHelp: 'Troca o perfil de culto. A tecla acende no perfil em uso.',
    hideallHelp: 'Tira do ar todos os elementos de uma vez.',
  },
  en: {
    element: 'Element',
    action: 'Action',
    toggle: 'Show / hide',
    show: 'Show only',
    hide: 'Hide only',
    name: 'Name',
    choose: 'Choose…',
    noGroup: 'No group',
    rundown: 'Rundown',
    raffle: 'Raffle',
    profile: 'Profile',
    offline: 'Church Lower Thirds is not open on this computer.',
    noNames: 'No name saved in the Church Lower Thirds list.',
    disabled: 'This category is switched off in the Church Lower Thirds settings.',
    elementHelp: 'The key lights up while the element is on air.',
    nameHelp: 'Shows this name; another touch hides it. The key lights up while it is on air.',
    rundownHelp: 'The key shows what the next step will put on air.',
    profileHelp: 'Changes the service profile. The key lights up on the profile in use.',
    hideallHelp: 'Takes every element off air at once.',
  },
  es: {
    element: 'Elemento',
    action: 'Acción',
    toggle: 'Mostrar / ocultar',
    show: 'Solo mostrar',
    hide: 'Solo ocultar',
    name: 'Nombre',
    choose: 'Elige…',
    noGroup: 'Sin grupo',
    rundown: 'Guion',
    raffle: 'Sorteo',
    profile: 'Perfil',
    offline: 'Church Lower Thirds no está abierto en este ordenador.',
    noNames: 'Ningún nombre guardado en la lista de Church Lower Thirds.',
    disabled: 'Esta categoría está desactivada en la configuración de Church Lower Thirds.',
    elementHelp: 'La tecla se ilumina mientras el elemento está al aire.',
    nameHelp:
      'Muestra este nombre; otro toque lo oculta. La tecla se ilumina mientras está al aire.',
    rundownHelp: 'La tecla muestra lo que el siguiente paso pondrá al aire.',
    profileHelp: 'Cambia el perfil de culto. La tecla se ilumina en el perfil en uso.',
    hideallHelp: 'Quita del aire todos los elementos a la vez.',
  },
  it: {
    element: 'Elemento',
    action: 'Azione',
    toggle: 'Mostra / nascondi',
    show: 'Solo mostra',
    hide: 'Solo nascondi',
    name: 'Nome',
    choose: 'Scegli…',
    noGroup: 'Senza gruppo',
    rundown: 'Scaletta',
    raffle: 'Sorteggio',
    profile: 'Profilo',
    offline: 'Church Lower Thirds non è aperto su questo computer.',
    noNames: "Nessun nome salvato nell'elenco di Church Lower Thirds.",
    disabled: 'Questa categoria è disattivata nelle impostazioni di Church Lower Thirds.',
    elementHelp: "Il tasto si accende mentre l'elemento è in onda.",
    nameHelp:
      'Mostra questo nome; un altro tocco lo nasconde. Il tasto si accende mentre è in onda.',
    rundownHelp: 'Il tasto mostra che cosa metterà in onda il prossimo passo.',
    profileHelp: 'Cambia il profilo del culto. Il tasto si accende sul profilo in uso.',
    hideallHelp: 'Toglie dallo schermo tutti gli elementi in una volta.',
  },
  de: {
    element: 'Element',
    action: 'Aktion',
    toggle: 'Ein- / ausblenden',
    show: 'Nur einblenden',
    hide: 'Nur ausblenden',
    name: 'Name',
    choose: 'Wählen…',
    noGroup: 'Ohne Gruppe',
    rundown: 'Ablauf',
    raffle: 'Verlosung',
    profile: 'Profil',
    offline: 'Church Lower Thirds ist auf diesem Computer nicht geöffnet.',
    noNames: 'Kein Name in der Liste von Church Lower Thirds gespeichert.',
    disabled: 'Diese Kategorie ist in den Einstellungen von Church Lower Thirds ausgeschaltet.',
    elementHelp: 'Die Taste leuchtet, solange das Element auf Sendung ist.',
    nameHelp:
      'Blendet diesen Namen ein; ein weiterer Druck blendet ihn aus. Die Taste leuchtet, solange er auf Sendung ist.',
    rundownHelp: 'Die Taste zeigt, was der nächste Schritt einblendet.',
    profileHelp: 'Wechselt das Gottesdienstprofil. Die Taste leuchtet beim aktiven Profil.',
    hideallHelp: 'Blendet alle Elemente auf einmal aus.',
  },
  fr: {
    element: 'Élément',
    action: 'Action',
    toggle: 'Afficher / masquer',
    show: 'Afficher seulement',
    hide: 'Masquer seulement',
    name: 'Nom',
    choose: 'Choisir…',
    noGroup: 'Sans groupe',
    rundown: 'Déroulé',
    raffle: 'Tirage',
    profile: 'Profil',
    offline: "Church Lower Thirds n'est pas ouvert sur cet ordinateur.",
    noNames: 'Aucun nom enregistré dans la liste de Church Lower Thirds.',
    disabled: 'Cette catégorie est désactivée dans les réglages de Church Lower Thirds.',
    elementHelp: "La touche s'allume tant que l'élément est à l'antenne.",
    nameHelp:
      "Affiche ce nom ; un autre appui le masque. La touche s'allume tant qu'il est à l'antenne.",
    rundownHelp: "La touche montre ce que l'étape suivante mettra à l'antenne.",
    profileHelp: "Change le profil du culte. La touche s'allume sur le profil utilisé.",
    hideallHelp: "Retire tous les éléments de l'antenne d'un coup.",
  },
};

/** The kind of the key, from the UUID of its action (the host gives it to the inspector). */
export const kindFromAction = (uuid) =>
  KINDS.find((k) => String(uuid).endsWith('.' + k)) || KINDS[0];

/**
 * @param o.root element to render into
 * @param o.kind action kind (element, name, rundown, raffle, profile, hideall)
 * @param o.lang preferred language until the program reports its own
 * @param o.cls  CSS classes of the host: { item, label, value }
 * @param o.save (settings) => void, persists the key settings in the host
 * @param o.requestLists () => void, asks the plugin for the names and profiles
 */
export function createInspector(o) {
  let settings = { ...DEFAULTS[o.kind] };
  let lists = null;
  const L = () => langOf(lists?.language || o.lang);
  const t = (k) => STR[L()]?.[k] ?? STR.en[k] ?? k;
  const w = (k) => word(L(), k).replace('\n', ' ');

  const el = (tag, props = {}, children = []) => {
    const e = document.createElement(tag);
    Object.assign(e, props);
    for (const c of [].concat(children)) if (c != null) e.append(c);
    return e;
  };
  const row = (label, control) =>
    el('div', { className: o.cls.item }, [
      el('div', { className: o.cls.label, textContent: label }),
      control,
    ]);
  const option = (key, value, text) =>
    el('option', {
      value: String(value),
      textContent: text,
      selected: String(settings[key]) === String(value),
    });
  const select = (key, children) => {
    const s = el('select', { className: o.cls.value }, children);
    s.onchange = () => {
      settings[key] = s.value;
      o.save({ ...settings });
    };
    return s;
  };
  const options = (key, pairs) => pairs.map(([value, text]) => option(key, value, text));
  const note = (text, warn) =>
    el('p', { className: 'cltNote' + (warn ? ' warn' : ''), textContent: text });

  function render() {
    o.root.textContent = '';
    if (lists && !lists.online) o.root.append(note(t('offline'), true));

    if (o.kind === 'element') {
      o.root.append(
        row(
          t('element'),
          select(
            'element',
            options(
              'element',
              ELEMENTS.map((e) => [e, w(e)]),
            ),
          ),
        ),
        row(
          t('action'),
          select(
            'action',
            options('action', [
              ['toggle', t('toggle')],
              ['show', t('show')],
              ['hide', t('hide')],
            ]),
          ),
        ),
      );
      if (lists?.online && lists.elements?.[settings.element]?.enabled === false)
        o.root.append(note(t('disabled'), true));
      o.root.append(note(t('elementHelp')));
    }
    if (o.kind === 'name') {
      const names = lists?.names || [],
        groups = lists?.groups || [];
      const label = (n) => (n.line2 ? `${n.line1} · ${n.line2}` : n.line1);
      const children = [option('item', '', t('choose'))];
      // As in the dock: the names with no group first, then each group.
      const loose = names.filter((n) => !groups.some((g) => g.id === n.group));
      children.push(...loose.map((n) => option('item', n.id, label(n))));
      for (const g of groups) {
        const inside = names.filter((n) => n.group === g.id);
        if (inside.length)
          children.push(
            el(
              'optgroup',
              { label: g.name },
              inside.map((n) => option('item', n.id, label(n))),
            ),
          );
      }
      // A name that was deleted in the program stays visible as what the key points to.
      if (settings.item && !names.some((n) => n.id === settings.item))
        children.push(option('item', settings.item, '?'));
      o.root.append(row(t('name'), select('item', children)));
      if (lists?.online && !names.length) o.root.append(note(t('noNames'), true));
      o.root.append(note(t('nameHelp')));
    }
    if (o.kind === 'rundown')
      o.root.append(
        row(
          t('rundown'),
          select(
            'action',
            options(
              'action',
              ['next', 'prev', 'restart'].map((a) => [a, w(a)]),
            ),
          ),
        ),
        note(t('rundownHelp')),
      );
    if (o.kind === 'raffle')
      o.root.append(
        row(
          t('raffle'),
          select(
            'action',
            options(
              'action',
              ['draw', 'reset'].map((a) => [a, w(a)]),
            ),
          ),
        ),
      );
    if (o.kind === 'profile') {
      const profiles = lists?.profiles || [];
      const children = [option('profile', '', t('choose'))].concat(
        profiles.map((p) => option('profile', p.id, p.name)),
      );
      if (settings.profile && !profiles.some((p) => p.id === settings.profile))
        children.push(option('profile', settings.profile, '?'));
      o.root.append(row(t('profile'), select('profile', children)), note(t('profileHelp')));
    }
    if (o.kind === 'hideall') o.root.append(note(t('hideallHelp')));
  }

  render();
  o.requestLists();
  return {
    setSettings(s) {
      settings = { ...DEFAULTS[o.kind], ...(s && typeof s === 'object' ? s : {}) };
      render();
    },
    setLists(l) {
      lists = l;
      render();
    },
  };
}
