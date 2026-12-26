// Bitfocus Companion module for Church Lower Thirds (Culto em Off).
// It only talks to the local Church Lower Thirds server over HTTP, and listens to its
// WebSocket to follow what happens there: the names, the looks and what is on air all stay
// in the program.
import { InstanceBase, InstanceStatus, combineRgb } from '@companion-module/base';

export const ELEMENTS = [
  ['lower', 'Name'],
  ['top', 'Corner badge'],
  ['ticker', 'Bottom bar'],
  ['card', 'Offerings & Tithes'],
  ['agenda', 'Schedule'],
  ['social', 'Social networks'],
  ['comment', 'Comment'],
  ['countdown', 'Countdown'],
  ['raffle', 'Raffle card'],
  ['bug', 'Logo'],
];
/** The ones that leave by themselves after the time on screen, and so can be pinned. */
const TIMED = ['lower', 'agenda', 'social', 'comment'];
const SHORT = {
  lower: 'NAME',
  top: 'BADGE',
  ticker: 'BOTTOM\\nBAR',
  card: 'GIVING',
  agenda: 'SCHEDULE',
  social: 'SOCIAL',
  comment: 'COMMENT',
  countdown: 'COUNT\\nDOWN',
  raffle: 'RAFFLE',
  bug: 'LOGO',
};
const choices = (pairs) => pairs.map(([id, label]) => ({ id, label }));
const WHITE = combineRgb(255, 255, 255),
  BLUE = combineRgb(36, 99, 235),
  GREEN = combineRgb(30, 150, 80),
  RED = combineRgb(200, 40, 50),
  DARK = combineRgb(24, 29, 37);
const EMPTY = {
  profile: '',
  profiles: [],
  elements: {},
  name: '',
  nameOnAir: '',
  social: '',
  names: [],
  groups: [],
  socials: [],
  rundown: { enabled: false, step: '', steps: [] },
  raffle: { winners: 0 },
};
/** Variable ids take letters, digits and underscores only. */
const slug = (s) => String(s).replace(/[^a-zA-Z0-9]+/g, '_');

export class ChurchLowerThirds extends InstanceBase {
  state = EMPTY;
  timer = null;
  shape = '';
  socket = null;
  socketRetry = null;

  async init(config) {
    this.config = config;
    this.define();
    this.updateStatus(InstanceStatus.Connecting);
    await this.poll();
    // The poll is the fallback; the socket below makes the buttons follow at once.
    this.timer = setInterval(() => this.poll(), 2000);
    this.listen();
  }

  async destroy() {
    clearInterval(this.timer);
    clearTimeout(this.socketRetry);
    clearTimeout(this.soon);
    this.closed = true;
    this.socket?.close();
  }

  async configUpdated(config) {
    this.config = config;
    await this.poll();
    this.listen();
  }

  getConfigFields() {
    return [
      {
        type: 'static-text',
        id: 'info',
        width: 12,
        label: 'Church Lower Thirds',
        value:
          'Church Lower Thirds must be running on this computer, or on another computer of the same network with "Allow Companion from another computer" turned on in its settings (OBS and shortcuts page). The names, the looks and the order of service are set up there.',
      },
      {
        type: 'textinput',
        id: 'host',
        label: 'Host',
        tooltip: '127.0.0.1 for this computer, or the address the settings page shows',
        width: 5,
        default: '127.0.0.1',
      },
      {
        type: 'number',
        id: 'port',
        label: 'Port',
        width: 3,
        default: 8795,
        min: 1,
        max: 65535,
      },
      {
        type: 'textinput',
        id: 'token',
        label: 'Token',
        tooltip: 'Only for another computer: the code the settings page shows',
        width: 4,
        default: '',
      },
    ];
  }

  host() {
    const h = String(this.config?.host || '').trim();
    return h && /^[\w.:[\]-]+$/.test(h) ? h : '127.0.0.1';
  }
  port() {
    return Number(this.config?.port) || 8795;
  }
  token() {
    return String(this.config?.token || '').trim();
  }
  /** The token travels in a header; the WebSocket of the browser API has none, so in the URL. */
  socketUrl() {
    const token = this.token();
    return `ws://${this.host()}:${this.port()}/ws${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  }

  /**
   * The program says at once when something changes there (a name shown from the dock, an
   * element that left when its time ended, another profile): the buttons follow without
   * waiting for the next poll.
   */
  listen() {
    if (this.closed || typeof WebSocket !== 'function') return;
    clearTimeout(this.socketRetry);
    try {
      this.socket?.close();
    } catch {
      /* already closed */
    }
    let ws;
    const again = () => {
      if (this.socket !== ws || this.closed) return;
      this.socket = null;
      this.socketRetry = setTimeout(() => this.listen(), 3000);
    };
    try {
      ws = this.socket = new WebSocket(this.socketUrl());
    } catch {
      return again();
    }
    ws.onmessage = () => {
      // Several changes in a row are read once.
      clearTimeout(this.soon);
      this.soon = setTimeout(() => this.poll(), 40);
    };
    ws.onclose = again;
    ws.onerror = () => {};
  }

  async request(method, path, body) {
    const token = this.token(),
      headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers['X-CLT-Token'] = token;
    const r = await fetch(`http://${this.host()}:${this.port()}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(4000),
    });
    const text = await r.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON: nothing to read */
    }
    if (!r.ok) throw new Error(data?.error || `HTTP ${r.status}`);
    return data;
  }

  /** A command from a button: a failure goes to the log, never crashes the module. */
  async command(path, body) {
    try {
      await this.request('POST', path, body ?? {});
      this.poll();
    } catch (e) {
      this.log('warn', `${path}: ${e.message}`);
    }
  }

  /** Reads what is on air and the lists; redefines the choices when a list changed. */
  async poll() {
    try {
      const s = await this.request('GET', '/api/integrations/state');
      if (s?.app !== 'church-lower-thirds') throw new Error('Another program answers there');
      this.state = { ...EMPTY, ...s };
      this.updateStatus(InstanceStatus.Ok);
    } catch {
      // The lists last seen are kept, so that the buttons keep their choices; nothing is on air.
      this.state = {
        ...this.state,
        nameOnAir: '',
        elements: Object.fromEntries(
          Object.entries(this.state.elements).map(([k, v]) => [k, { ...v, on: false }]),
        ),
      };
      this.updateStatus(InstanceStatus.ConnectionFailure, 'Church Lower Thirds is not answering');
    }
    const s = this.state,
      shape = JSON.stringify([s.names, s.socials, s.profiles, s.rundown.steps]);
    if (shape !== this.shape) {
      this.shape = shape;
      this.define();
    }
    this.setVariableValues(this.values());
    this.checkFeedbacks('element', 'pinned', 'name', 'profile', 'step');
  }

  stepText(step) {
    if (!step) return '';
    const kind = ELEMENTS.find(([id]) => id === step.kind)?.[1] || 'Clear';
    return step.label ? `${kind}: ${step.label}` : kind;
  }

  values() {
    const s = this.state,
      steps = s.rundown.steps,
      at = steps.findIndex((x) => x.id === s.rundown.step);
    const v = {
      profile: s.profiles.find((p) => p.id === s.profile)?.name || '',
      name_on_air: s.nameOnAir || '',
      rundown_step: at >= 0 ? String(at + 1) : '',
      rundown_current: this.stepText(steps[at]),
      rundown_next: this.stepText(steps[at + 1]),
      raffle_winners: String(s.raffle?.winners ?? 0),
    };
    for (const [id] of ELEMENTS) v[`${slug(id)}_on_air`] = s.elements[id]?.on ? 'on' : 'off';
    return v;
  }

  define() {
    const s = this.state,
      element = {
        type: 'dropdown',
        id: 'element',
        label: 'Element',
        default: 'top',
        choices: choices(ELEMENTS),
      },
      action = {
        type: 'dropdown',
        id: 'action',
        label: 'Action',
        default: 'toggle',
        choices: choices([
          ['toggle', 'Show / hide'],
          ['show', 'Show'],
          ['hide', 'Hide'],
        ]),
      },
      groupName = (id) => s.groups.find((g) => g.id === id)?.name,
      nameLabel = (n) =>
        [groupName(n.group), n.line2 ? `${n.line1} · ${n.line2}` : n.line1]
          .filter(Boolean)
          .join(' › '),
      names = s.names.map((n) => ({ id: n.id, label: nameLabel(n) })),
      name = {
        type: 'dropdown',
        id: 'item',
        label: 'Name',
        default: names[0]?.id || 'next',
        choices: [
          { id: 'next', label: 'The next one of the list' },
          { id: 'prev', label: 'The previous one of the list' },
        ].concat(names),
      },
      social = {
        type: 'dropdown',
        id: 'item',
        label: 'Network',
        default: 'all',
        choices: [{ id: 'all', label: 'All of them, one after the other' }].concat(
          s.socials.map((x) => ({ id: x.id, label: x.label })),
        ),
      },
      profile = {
        type: 'dropdown',
        id: 'profile',
        label: 'Profile',
        default: s.profiles[0]?.id || '',
        choices: s.profiles.map((p) => ({ id: p.id, label: p.name })),
      },
      live = (el, act, item) =>
        this.command(`/api/live/${el}/${act}${item ? `?item=${encodeURIComponent(item)}` : ''}`);

    this.setActionDefinitions({
      element: {
        name: 'Element: show / hide',
        description:
          'For "Name" and "Social networks" it shows the one chosen last; use the actions below to choose which.',
        options: [element, action],
        callback: ({ options: o }) => live(o.element, o.action),
      },
      name: {
        name: 'Name: show / hide one of the list',
        options: [name, action],
        callback: ({ options: o }) => live('lower', o.action, o.action === 'hide' ? '' : o.item),
      },
      social: {
        name: 'Social networks: show / hide one',
        options: [social, action],
        callback: ({ options: o }) => live('social', o.action, o.action === 'hide' ? '' : o.item),
      },
      pin: {
        name: 'Pin: keep on screen after the time ends',
        options: [
          {
            ...element,
            default: 'lower',
            choices: choices(ELEMENTS.filter(([id]) => TIMED.includes(id))),
          },
          {
            type: 'dropdown',
            id: 'action',
            label: 'Pin',
            default: 'togglepin',
            choices: choices([
              ['togglepin', 'Pin / unpin'],
              ['pin', 'Pin'],
              ['unpin', 'Unpin'],
            ]),
          },
        ],
        callback: ({ options: o }) => live(o.element, o.action),
      },
      hideAll: {
        name: 'Take everything off air',
        options: [],
        callback: () => this.command('/api/live/all/hide'),
      },
      rundown: {
        name: 'Order of service: next / previous / start over',
        options: [
          {
            type: 'dropdown',
            id: 'action',
            label: 'Step',
            default: 'next',
            choices: choices([
              ['next', 'Next step'],
              ['prev', 'Previous step'],
              ['restart', 'Start over'],
            ]),
          },
        ],
        callback: ({ options: o }) => this.command(`/api/rundown/${o.action}`),
      },
      rundownGo: {
        name: 'Order of service: go to a step',
        options: [
          { type: 'number', id: 'n', label: 'Step (1 = first)', default: 1, min: 1, max: 200 },
        ],
        callback: ({ options: o }) => this.command(`/api/rundown/go?n=${Number(o.n) || 1}`),
      },
      raffle: {
        name: 'Raffle: draw / new raffle',
        options: [
          {
            type: 'dropdown',
            id: 'action',
            label: 'Raffle',
            default: 'draw',
            choices: choices([
              ['draw', 'Draw'],
              ['reset', 'New raffle (forget who was drawn)'],
            ]),
          },
        ],
        callback: ({ options: o }) => this.command(`/api/live/raffle/${o.action}`),
      },
      profile: {
        name: 'Service profile: change to',
        options: [profile],
        callback: ({ options: o }) => this.command('/api/profile/use', { id: o.profile }),
      },
    });

    this.setFeedbackDefinitions({
      element: {
        type: 'boolean',
        name: 'Element is on air',
        defaultStyle: { bgcolor: RED, color: WHITE },
        options: [element],
        callback: ({ options: o }) => !!this.state.elements[o.element]?.on,
      },
      pinned: {
        type: 'boolean',
        name: 'Element is pinned',
        defaultStyle: { bgcolor: BLUE, color: WHITE },
        options: [
          {
            ...element,
            default: 'lower',
            choices: choices(ELEMENTS.filter(([id]) => TIMED.includes(id))),
          },
        ],
        callback: ({ options: o }) => !!this.state.elements[o.element]?.pin,
      },
      name: {
        type: 'boolean',
        name: 'This name is on air',
        defaultStyle: { bgcolor: RED, color: WHITE },
        options: [{ ...name, choices: names, default: names[0]?.id || '' }],
        callback: ({ options: o }) =>
          !!this.state.elements.lower?.on && !!o.item && this.state.name === o.item,
      },
      profile: {
        type: 'boolean',
        name: 'Profile is the one in use',
        defaultStyle: { bgcolor: BLUE, color: WHITE },
        options: [profile],
        callback: ({ options: o }) => !!o.profile && this.state.profile === o.profile,
      },
      step: {
        type: 'boolean',
        name: 'Order of service is at this step',
        defaultStyle: { bgcolor: GREEN, color: WHITE },
        options: [
          { type: 'number', id: 'n', label: 'Step (1 = first)', default: 1, min: 1, max: 200 },
        ],
        callback: ({ options: o }) => {
          const r = this.state.rundown;
          return r.steps.findIndex((x) => x.id === r.step) === Number(o.n) - 1;
        },
      },
    });

    this.setVariableDefinitions(
      [
        { variableId: 'profile', name: 'Service profile in use' },
        { variableId: 'name_on_air', name: 'Name on air (empty when none)' },
        { variableId: 'rundown_step', name: 'Order of service: number of the current step' },
        { variableId: 'rundown_current', name: 'Order of service: current step' },
        { variableId: 'rundown_next', name: 'Order of service: next step' },
        { variableId: 'raffle_winners', name: 'Raffle: how many were drawn so far' },
      ].concat(
        ELEMENTS.map(([id, label]) => ({
          variableId: `${slug(id)}_on_air`,
          name: `${label}: on air (on / off)`,
        })),
      ),
    );

    this.setPresetDefinitions(this.buttons());
  }

  /** Ready-made buttons: the elements, the names of the list, the order of service, the profiles. */
  buttons() {
    const out = {},
      s = this.state,
      button = (id, category, name, text, down, feedbacks = [], size = '14') => {
        out[id] = {
          type: 'button',
          category,
          name,
          style: { text, size, color: WHITE, bgcolor: DARK },
          steps: [{ down, up: [] }],
          feedbacks,
        };
      },
      lit = (feedbackId, options, bgcolor = RED) => ({
        feedbackId,
        options,
        style: { bgcolor, color: WHITE },
      });
    for (const [id, label] of ELEMENTS)
      button(
        `element_${id}`,
        'Elements',
        `${label}: show / hide`,
        SHORT[id],
        [{ actionId: 'element', options: { element: id, action: 'toggle' } }],
        [lit('element', { element: id })],
      );
    button('hide_all', 'Elements', 'Take everything off air', 'CLEAR\\nALL', [
      { actionId: 'hideAll', options: {} },
    ]);
    for (const id of TIMED)
      button(
        `pin_${id}`,
        'Elements',
        `Pin: ${ELEMENTS.find(([e]) => e === id)[1]}`,
        `PIN\\n${SHORT[id].replace('\\n', ' ')}`,
        [{ actionId: 'pin', options: { element: id, action: 'togglepin' } }],
        [lit('pinned', { element: id }, BLUE)],
      );
    for (const [item, text] of [
      ['next', 'NEXT\\nNAME'],
      ['prev', 'PREVIOUS\\nNAME'],
    ])
      button(`name_${item}`, 'Names', `Show the ${item} name of the list`, text, [
        { actionId: 'name', options: { item, action: 'show' } },
      ]);
    for (const n of s.names)
      button(
        `name_${slug(n.id)}`,
        'Names',
        n.line2 ? `${n.line1} · ${n.line2}` : n.line1,
        n.line1,
        [{ actionId: 'name', options: { item: n.id, action: 'toggle' } }],
        [lit('name', { item: n.id })],
      );
    for (const [action, text] of [
      ['next', 'NEXT\\n$(clt:rundown_next)'],
      ['prev', 'PREVIOUS\\nSTEP'],
      ['restart', 'START\\nOVER'],
    ])
      button(
        `rundown_${action}`,
        'Order of service',
        `Order of service: ${action}`,
        text.replace('clt:', `${this.label || 'churchlowerthirds'}:`),
        [{ actionId: 'rundown', options: { action } }],
        [],
        action === 'next' ? '10' : '14',
      );
    for (const [action, text] of [
      ['draw', 'DRAW'],
      ['reset', 'NEW\\nRAFFLE'],
    ])
      button(`raffle_${action}`, 'Raffle', `Raffle: ${action}`, text, [
        { actionId: 'raffle', options: { action } },
      ]);
    for (const p of s.profiles)
      button(
        `profile_${slug(p.id)}`,
        'Profiles',
        `Profile: ${p.name}`,
        p.name,
        [{ actionId: 'profile', options: { profile: p.id } }],
        [lit('profile', { profile: p.id }, BLUE)],
      );
    return out;
  }
}
