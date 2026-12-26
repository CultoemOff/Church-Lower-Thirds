import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addProfile,
  cleanConfig,
  cleanLive,
  countdownEnd,
  defaults,
  findItem,
  firstConfig,
  liveDefaults,
  removeProfile,
  resolveItem,
  resolveSocial,
  stepTarget,
  TIMED,
  useProfile,
} from '../src/server/store.js';

test('an empty or broken file yields the defaults', () => {
  // The defaults, plus the first service profile (made from them).
  const first = (c: ReturnType<typeof defaults>) => ({ ...c, profiles: [] });
  assert.deepEqual(first(cleanConfig(undefined)), defaults());
  assert.deepEqual(first(cleanConfig({ lower: 'x', top: null, nope: 1 })), defaults());
  assert.deepEqual(
    cleanConfig(undefined).profiles.map((p) => [p.id, p.name]),
    [['padrao', 'Perfil 1']],
  );
});

test('values are kept when valid and fall back when not', () => {
  const c = cleanConfig({
    brand: { name: 'Igreja', logo: 'http://evil/x.png', font: 'Montserrat"; } body { x' },
    lower: {
      template: 'neon',
      animation: 'explode',
      size: 9999,
      opacity: -5,
      text1: 'red',
      uppercase: 'yes',
      fill: { type: 'gradient', a: '#112233', b: '#445566', angle: 725 },
      accent: { type: 'weird', a: 'blue' },
    },
    card: { position: 'center', qr: 'url', qrText: 'https://igreja.org' },
    bug: { position: 'center' },
  });
  assert.equal(c.brand.name, 'Igreja');
  assert.equal(c.brand.logo, '');
  assert.equal(c.brand.font, 'Montserrat  body  x');
  assert.equal(c.lower.template, 'neon');
  assert.equal(c.lower.animation, 'slide');
  assert.equal(c.lower.size, 250);
  assert.equal(c.lower.opacity, 0);
  assert.equal(c.lower.text1, '#ffffff');
  assert.equal(c.lower.uppercase, false);
  assert.deepEqual(c.lower.fill, { type: 'gradient', a: '#112233', b: '#445566', angle: 360 });
  assert.deepEqual(c.lower.accent, defaults().lower.accent);
  assert.equal(c.card.position, 'center');
  assert.equal(c.card.qr, 'url');
  assert.equal(c.bug.position, 'top-right');
  assert.equal(
    cleanConfig({ brand: { logo: '/media/0123456789abcdef.png' } }).brand.logo,
    '/media/0123456789abcdef.png',
  );
});

test('names: empty ones are dropped, ids are unique, QR kind is checked', () => {
  const c = cleanConfig({
    lower: {
      items: [
        { id: 'abcd', line1: ' Ana ', line2: 'Louvor', qr: 'pix' },
        { id: 'abcd', line1: 'Duplicado' },
        { line1: '', line2: '' },
        { line1: 'Sem id', qr: 'bitcoin', logo: false },
        'lixo',
      ],
    },
    top: { messages: ['  Oi  ', '', 7, 'x'.repeat(500)] },
  });
  assert.equal(c.lower.items.length, 2);
  assert.deepEqual(c.lower.items[0], {
    id: 'abcd',
    line1: 'Ana',
    line2: 'Louvor',
    logo: true,
    // 'pix' is how versions that only knew PIX stored the church's contribution QR.
    qr: 'giving',
    qrText: '',
    group: '',
  });
  assert.match(c.lower.items[1].id, /^[a-f0-9]{10}$/);
  assert.equal(c.lower.items[1].qr, 'none');
  assert.equal(c.lower.items[1].logo, false);
  assert.deepEqual(c.top.messages.slice(0, 2), ['Oi', '7']);
  assert.equal(c.top.messages[2].length, 200);
});

test('commands find a name by id, by position, or next / previous', () => {
  const c = cleanConfig({
    lower: {
      items: [
        { id: 'aaaa', line1: 'A' },
        { id: 'bbbb', line1: 'B' },
        { id: 'cccc', line1: 'C' },
      ],
    },
  });
  const live = liveDefaults();
  assert.equal(resolveItem(c, live, undefined)?.id, 'aaaa');
  assert.equal(resolveItem(c, live, 'next')?.id, 'aaaa');
  live.lower.item = 'cccc';
  assert.equal(resolveItem(c, live, 'next')?.id, 'aaaa');
  assert.equal(resolveItem(c, live, 'prev')?.id, 'bbbb');
  assert.equal(resolveItem(c, live, '2')?.id, 'bbbb');
  assert.equal(resolveItem(c, live, 'bbbb')?.id, 'bbbb');
  assert.equal(resolveItem(c, live, '9'), undefined);
  assert.equal(resolveItem(cleanConfig({ lower: { items: [] } }), live, 'next'), undefined);
});

test('a name that no longer exists is not left on air', () => {
  const c = cleanConfig({ lower: { items: [{ id: 'aaaa', line1: 'A' }] } });
  assert.deepEqual(
    cleanLive(
      {
        lower: { on: true, item: 'zzzz' },
        top: { on: 1 },
        // The QR card used to be pinned to ignore the time: it has no time any more.
        card: { pin: 'yes' },
        agenda: { pin: 'yes' },
        social: { on: true, item: 'nope' },
      },
      c,
    ),
    {
      lower: { on: false, item: '', pin: false },
      top: { on: true },
      card: { on: false },
      bug: { on: false },
      ticker: { on: false },
      // Pinned in the dock: it ignores the global time. The pin survives a restart.
      agenda: { on: false, pin: true },
      social: { on: false, item: '', pin: false },
      comment: { on: false, pin: false },
      countdown: { on: false, until: 0 },
      raffle: { on: false, winners: [], fresh: 0, at: 0 },
      step: '',
    },
  );
  assert.equal(cleanLive({ lower: { on: true, item: 'aaaa' } }, c).lower.on, true);
  assert.equal(
    cleanLive({ agenda: { on: true } }, cleanConfig({ agenda: { days: [] } })).agenda.on,
    false,
  );
});

test('a name typed in the dock ("quick") is on air only while it has text', () => {
  const empty = cleanConfig({});
  assert.equal(findItem(empty, 'quick'), undefined);
  assert.equal(cleanLive({ lower: { on: true, item: 'quick' } }, empty).lower.on, false);
  const c = cleanConfig({ lower: { quick: { id: 'x', line1: ' Visitante ', line2: '' } } });
  assert.deepEqual(c.lower.quick, {
    id: 'quick',
    line1: 'Visitante',
    line2: '',
    logo: true,
    qr: 'none',
    qrText: '',
    group: '',
  });
  assert.equal(resolveItem(c, liveDefaults(), 'quick')?.line1, 'Visitante');
  assert.equal(cleanLive({ lower: { on: true, item: 'quick' } }, c).lower.on, true);
});

test('agenda days, social networks and saved QR cards are cleaned', () => {
  const c = cleanConfig({
    agenda: {
      seconds: 999,
      days: [
        { day: ' Domingo ', lines: '9h\n\n 18h \n' + 'x\n'.repeat(10) },
        { day: '', lines: '' },
      ],
    },
    social: {
      items: [
        { network: 'instagram', label: 'Instagram', handle: ' @igreja ', icon: 'http://x/y.png' },
        { network: 'myspace', handle: 'igreja.org', icon: '/media/0123456789abcdef.png' },
        { network: 'youtube', handle: '' },
      ],
    },
    card: {
      saved: [
        { title: 'Site', qr: 'url', qrText: 'https://igreja.org' },
        { title: '', qrText: '' },
        { title: 'PIX', qr: 'x' },
      ],
    },
    ticker: { template: 'liquid', speed: 5, messages: ['a', ''] },
  });
  assert.equal(c.agenda.seconds, 120);
  assert.equal(c.agenda.days.length, 1);
  assert.equal(c.agenda.days[0].day, 'Domingo');
  assert.equal(c.agenda.days[0].lines.split('\n').length, 6);
  assert.deepEqual(
    c.social.items.map((i) => [i.network, i.handle, i.icon]),
    [
      ['instagram', '@igreja', ''],
      ['other', 'igreja.org', '/media/0123456789abcdef.png'],
    ],
  );
  assert.deepEqual(
    c.card.saved.map((s) => [s.title, s.qr]),
    [
      ['Site', 'url'],
      ['PIX', 'giving'],
    ],
  );
  assert.equal(c.ticker.template, 'liquid');
  assert.equal(c.ticker.speed, 20);
  assert.deepEqual(c.ticker.messages, ['a']);
  const live = liveDefaults();
  assert.equal(resolveSocial(c, live, undefined)?.handle, '@igreja');
  assert.equal(resolveSocial(c, live, '2')?.handle, 'igreja.org');
  assert.equal(resolveSocial(c, live, '7'), undefined);
});

test('dragged elements keep their place inside the screen; the corner badge has its own models', () => {
  const c = cleanConfig({
    lower: { free: true, x: 5000, y: -900 },
    top: { template: 'full', position: 'bottom-right', showLive: false, liveText: 'NO AR' },
    bug: { free: 'yes', x: 12.6 },
  });
  assert.deepEqual([c.lower.free, c.lower.x, c.lower.y], [true, 1900, -300]);
  assert.equal(c.top.template, 'bar');
  assert.deepEqual(
    [c.top.position, c.top.showLive, c.top.liveText],
    ['bottom-right', false, 'NO AR'],
  );
  assert.deepEqual([c.bug.free, c.bug.x], [false, 13]);
});

test('a category switched off cannot stay on air', () => {
  const c = cleanConfig({
    enabled: { ticker: false, social: 'no' },
    social: { items: [{ id: 'rede', handle: '@x' }] },
  });
  assert.equal(c.enabled.ticker, false);
  assert.equal(c.enabled.social, true);
  assert.equal(c.enabled.lower, true);
  const live = cleanLive(
    { ticker: { on: true }, top: { on: true }, social: { on: true, item: 'rede' } },
    c,
  );
  assert.deepEqual([live.ticker.on, live.top.on, live.social.on], [false, true, true]);
});

test('giving: PIX is one method among others, and old settings carry over', () => {
  const d = cleanConfig({});
  assert.equal(d.giving.method, 'pix');
  assert.equal(d.card.qr, 'giving');
  // Settings saved before the other methods existed.
  const old = cleanConfig({
    pix: { key: 'a@b.c', display: 'CNPJ 12.345.678/0001-90' },
    card: { qr: 'pix' },
  });
  assert.equal(old.giving.details, 'CNPJ 12.345.678/0001-90');
  assert.equal(old.card.qr, 'giving');
  assert.equal('display' in old.pix, false);
  const c = cleanConfig({
    giving: {
      method: 'bitcoin',
      link: 'https://example.org/give',
      image: 'https://evil.example/qr.png',
      sepa: { name: 'Igreja', iban: 'PT50 0002 0123 1234 5678 9015 4', nope: 1 },
      details: ' Banco 000 \n\n Conta 123 \n' + 'x\n'.repeat(20),
    },
  });
  assert.equal(c.giving.method, 'pix');
  assert.equal(c.giving.link, 'https://example.org/give');
  assert.equal(c.giving.image, '', 'only images uploaded to the program');
  assert.equal(c.giving.sepa.iban, 'PT50 0002 0123 1234 5678 9015 4');
  assert.equal('nope' in c.giving.sepa, false);
  assert.equal(c.giving.details.split('\n').length, 6);
  assert.equal(c.giving.details.split('\n')[1], 'Conta 123');
  assert.equal(cleanConfig({ giving: { method: 'text' } }).giving.method, 'text');
  // Outside Brazil a first run does not start on PIX.
  assert.equal(firstConfig('pt-BR').giving.method, 'pix');
  // ...but on what its main country uses: a phone-number app, a SEPA transfer or a link.
  assert.equal(firstConfig('fr').brand.name, "Nom de l'Église");
  assert.equal(firstConfig('fr').language, 'fr');
  assert.deepEqual(
    ['pt-PT', 'es', 'it', 'de', 'fr', 'en'].map((l) => {
      const g = firstConfig(l).giving;
      return [g.method, g.app.name];
    }),
    [
      ['app', 'MB WAY'],
      ['app', 'Bizum'],
      ['app', 'BANCOMAT Pay'],
      ['sepa', 'Wero'],
      ['app', 'Wero'],
      ['link', 'Zelle'],
    ],
  );
});

test('social: an own phrase per item, new kinds, and all of them in sequence', () => {
  const c = cleanConfig({
    social: {
      template: 'plaque',
      seconds: 999,
      counter: 'no',
      items: [
        {
          network: 'address',
          label: 'Endereço',
          handle: 'Rua Um, 10',
          text: ' Venha nos visitar! ',
        },
        { network: 'bitcoin', handle: '@x' },
      ],
    },
  });
  assert.equal(c.social.template, 'plaque');
  assert.equal(c.social.seconds, 120);
  assert.equal(c.social.counter, true);
  assert.deepEqual(
    c.social.items.map((i) => [i.network, i.text]),
    [
      ['address', 'Venha nos visitar!'],
      ['other', ''],
    ],
  );
  // "all" stands for every item, one after the other.
  const off = cleanLive({}, c);
  assert.equal(resolveSocial(c, off, 'all')?.id, 'all');
  const on = cleanLive({ social: { on: true, item: 'all' } }, c);
  assert.deepEqual(on.social, { on: true, item: 'all', pin: false });
  assert.equal(resolveSocial(c, on, undefined)?.id, 'all');
  assert.equal(resolveSocial(c, on, '2')?.handle, '@x');
  // With nothing to show there is no sequence either.
  const empty = cleanConfig({ social: { items: [] } });
  empty.social.items = [];
  assert.equal(resolveSocial(empty, cleanLive({}, empty), 'all'), undefined);
  assert.equal(cleanLive({ social: { on: true, item: 'all' } }, empty).social.on, false);
  // The plaque model exists for names and for the QR card too.
  assert.equal(
    cleanConfig({ lower: { template: 'plaque' }, card: { template: 'plaque' } }).card.template,
    'plaque',
  );
});

test('corner badge: date and day of the week each have a switch; old settings keep both', () => {
  const fresh = defaults().top;
  assert.equal(fresh.showDate, false);
  assert.equal(fresh.showWeekday, false);
  assert.equal(fresh.dateStyle, 'short');
  // "Date under the time" used to show the day of the week too.
  assert.equal(cleanConfig({ top: { showDate: true } }).top.showWeekday, true);
  assert.equal(cleanConfig({ top: { showDate: true, showWeekday: false } }).top.showWeekday, false);
  assert.equal(cleanConfig({ top: { showDate: false } }).top.showWeekday, false);
  assert.equal(cleanConfig({ top: { dateStyle: 'nope' } }).top.dateStyle, 'short');
  assert.equal(cleanConfig({ top: { dateStyle: 'long' } }).top.dateStyle, 'long');
});

test('service profiles: each keeps everything of its own, the names and texts included', () => {
  let c = cleanConfig(undefined);
  c.theme.radius = 3;
  c.brand.name = 'Igreja Sede';
  c.brand.logo = '/media/aaaaaaaaaaaaaaaa.png';
  c.lower.template = 'news';
  c.lower.items[0].line1 = 'Maria';
  c.giving.details = 'chave-da-sede';
  c.enabled.agenda = false;
  // A new profile starts as a copy of everything in use and becomes the one in use.
  c = addProfile(c, '  Natal  ');
  assert.deepEqual(
    c.profiles.map((p) => [p.name, p.full]),
    [
      ['Perfil 1', true],
      ['Natal', true],
    ],
  );
  assert.equal(c.profile, c.profiles[1].id);
  assert.equal(c.brand.name, 'Igreja Sede');
  assert.equal(c.lower.items[0].line1, 'Maria');
  c.theme.radius = 40;
  c.brand.name = 'Cantata de Natal';
  c.brand.logo = '/media/bbbbbbbbbbbbbbbb.png';
  c.lower.template = 'floral';
  c.top.showDate = true;
  c.lower.items = [{ ...c.lower.items[0], line1: 'José' }];
  c.card.saved = [
    { id: 'card1111', title: 'Missões', subtitle: '', qr: 'url', qrText: 'https://x.org' },
  ];
  c.rundown = [{ id: 'step1111', kind: 'card', ref: 'card1111', note: '' }];
  c.giving.details = 'chave-da-cantata';
  c.enabled.agenda = true;
  c.countdown.minutes = 12;
  // Back to the first: everything of it returns, the names and the way of giving too.
  c = useProfile(c, 'perfil 1');
  assert.equal(c.profile, 'padrao');
  assert.equal(c.theme.radius, 3);
  assert.equal(c.brand.name, 'Igreja Sede');
  assert.equal(c.brand.logo, '/media/aaaaaaaaaaaaaaaa.png');
  assert.equal(c.lower.template, 'news');
  assert.equal(c.top.showDate, false);
  assert.equal(c.lower.items[0].line1, 'Maria');
  assert.ok(c.lower.items.length > 1);
  assert.deepEqual([c.card.saved.length, c.rundown.length], [0, 0]);
  assert.equal(c.giving.details, 'chave-da-sede');
  assert.equal(c.enabled.agenda, false);
  assert.notEqual(c.countdown.minutes, 12);
  // And to the second, by its position: what was changed there was kept.
  c = useProfile(c, '2');
  assert.equal(c.theme.radius, 40);
  assert.equal(c.brand.name, 'Cantata de Natal');
  assert.equal(c.brand.logo, '/media/bbbbbbbbbbbbbbbb.png');
  assert.equal(c.lower.template, 'floral');
  assert.equal(c.top.showDate, true);
  assert.deepEqual(
    c.lower.items.map((i) => i.line1),
    ['José'],
  );
  assert.equal(c.card.saved[0].title, 'Missões');
  assert.equal(c.rundown[0].ref, 'card1111');
  assert.equal(c.giving.details, 'chave-da-cantata');
  assert.equal(c.countdown.minutes, 12);
  // What belongs to the program, not to a profile, is the same in both.
  c.language = 'es';
  c.output.horizontal = '1280x720';
  c = useProfile(c, '1');
  assert.deepEqual([c.language, c.output.horizontal], ['es', '1280x720']);
  c = useProfile(c, '2');
  // Everything survives a save and a reload.
  assert.deepEqual(cleanConfig(JSON.parse(JSON.stringify(c))), c);
  assert.throws(() => useProfile(c, 'nope'), /Profile not found/);
  assert.throws(() => addProfile(c, '   '), /Type a name/);
  // Removing the one in use moves to another; the last one cannot be removed.
  c = removeProfile(c, 'Natal');
  assert.equal(c.profile, 'padrao');
  assert.equal(c.theme.radius, 3);
  assert.equal(c.profiles.length, 1);
  assert.throws(() => removeProfile(c, 'padrao'), /last profile/);
  // A broken list is repaired: there is always one profile, and one in use.
  const fixed = cleanConfig({
    profile: 'x',
    profiles: [{ id: '!!', name: '' }, 7, { name: 'Só nome' }],
  });
  assert.equal(fixed.profiles.length, 1);
  assert.equal(fixed.profiles[0].name, 'Só nome');
  assert.equal(fixed.profile, fixed.profiles[0].id);
});

test('comments: typed by hand, kept in a list, on air only while there is a text', () => {
  const c = cleanConfig({
    comment: {
      user: ' @maria ',
      said: 'Amém!',
      template: 'nope',
      saved: [{ user: 'João', text: ' Glória a Deus ' }, { user: 'x', text: '' }, 5],
    },
  });
  assert.equal(c.comment.template, 'bubble');
  assert.equal(c.comment.said, 'Amém!');
  assert.deepEqual(
    c.comment.saved.map((s) => [s.user, s.text]),
    [['João', 'Glória a Deus']],
  );
  const live = liveDefaults();
  live.comment.on = true;
  assert.equal(cleanLive(live, c).comment.on, true);
  c.comment.said = '  ';
  assert.equal(cleanLive(live, c).comment.on, false);
  // An offering with its own PIX key is one of the kinds of a saved QR card.
  const o = cleanConfig({
    card: {
      qr: 'pixkey',
      qrText: 'missoes@igreja.org',
      saved: [
        { title: 'Missões', qr: 'pixkey', qrText: 'a@b.c' },
        { title: 'Site', qr: 'zzz' },
      ],
    },
  });
  assert.equal(o.card.qr, 'pixkey');
  assert.deepEqual(
    o.card.saved.map((s) => s.qr),
    ['pixkey', 'giving'],
  );
});

test('the first profile is called "Perfil 1"; the old default name is brought up to date', () => {
  const old = JSON.parse(JSON.stringify(cleanConfig(undefined)));
  old.profiles[0].name = 'Culto padrão';
  assert.equal(cleanConfig(old).profiles[0].name, 'Perfil 1');
  // A name the person gave stays, even on the first profile, and so does that old name on
  // a profile they created.
  old.profiles[0].name = 'Culto de domingo';
  old.profiles.push({ id: 'abcd1234', name: 'Culto padrão', look: old.profiles[0].look });
  assert.deepEqual(
    cleanConfig(old).profiles.map((p) => p.name),
    ['Culto de domingo', 'Culto padrão'],
  );
});

test('a countdown ends a number of minutes after it is shown, or at a time of today', () => {
  const c = defaults().countdown,
    now = new Date(2026, 10, 24, 19, 0, 0);
  assert.equal(countdownEnd({ ...c, mode: 'duration', minutes: 5 }, now), now.getTime() + 300000);
  assert.equal(
    countdownEnd({ ...c, mode: 'clock', time: '19:30' }, now),
    new Date(2026, 10, 24, 19, 30, 0).getTime(),
  );
  // A time already past, or one that makes no sense, is zero now: never tomorrow.
  assert.equal(countdownEnd({ ...c, mode: 'clock', time: '18:00' }, now), now.getTime());
  assert.equal(countdownEnd({ ...c, mode: 'clock', time: 'soon' }, now), now.getTime());
  // The server keeps the choices within reason.
  const raw = JSON.parse(JSON.stringify(defaults()));
  Object.assign(raw.countdown, { mode: 'forever', minutes: 99999, template: 'nope' });
  const clean = cleanConfig(raw).countdown;
  assert.deepEqual([clean.mode, clean.minutes, clean.template], ['duration', 600, 'card']);
});

test('the order of service keeps only steps of known kinds, and tells what each one shows', () => {
  const raw = JSON.parse(JSON.stringify(defaults()));
  raw.lower.items = [
    { id: 'name1111', line1: 'Pr. João', line2: 'Pastor', logo: true, qr: 'none', qrText: '' },
  ];
  raw.card.saved = [
    { id: 'card1111', title: 'Missões', subtitle: '', qr: 'url', qrText: 'https://x.org' },
  ];
  raw.rundown = [
    { id: 'step1111', kind: 'lower', ref: 'name1111', note: '  abertura  ' },
    { id: 'step2222', kind: 'card', ref: 'card1111', note: '' },
    { id: 'step3333', kind: 'lower', ref: 'gone9999', note: '' },
    { id: 'step4444', kind: 'explode', ref: '', note: '' },
    { id: 'step1111', kind: 'hide', ref: '', note: 'repetido' },
    { id: 'step5555', kind: 'hide', ref: '', note: '' },
    'nothing',
  ];
  const c = cleanConfig(raw);
  assert.deepEqual(
    c.rundown.map((x) => [x.kind, x.ref, x.note]),
    [
      ['lower', 'name1111', 'abertura'],
      ['card', 'card1111', ''],
      ['lower', 'gone9999', ''],
      ['hide', '', ''],
    ],
  );
  assert.equal((stepTarget(c, c.rundown[0]) as { line1: string }).line1, 'Pr. João');
  assert.equal((stepTarget(c, c.rundown[1]) as { title: string }).title, 'Missões');
  // A step whose name was deleted stays in the list, pointing at nothing.
  assert.equal(stepTarget(c, c.rundown[2]), undefined);
  assert.ok(stepTarget(c, c.rundown[3]));
  // The step that ran last is remembered only while it exists.
  assert.equal(cleanLive({ step: 'step2222' }, c).step, 'step2222');
  assert.equal(cleanLive({ step: 'zzzz0000' }, c).step, '');
  assert.equal(cleanLive({ countdown: { on: true, until: 123 } }, c).countdown.until, 123);
});

test('a profile from before, with only a look, takes the data in use the first time it is used', () => {
  let c = cleanConfig(undefined);
  c.brand.name = 'Igreja Sede';
  c.lower.items[0].line1 = 'Maria';
  c = addProfile(c, 'Natal');
  // As the settings of an older version had it: no "full", only the look.
  const saved = JSON.parse(JSON.stringify(useProfile(c, '1')));
  const old = saved.profiles[1];
  delete old.full;
  old.look = { brand: { logo: '/media/cccccccccccccccc.png', font: '' }, theme: { radius: 7 } };
  c = cleanConfig(saved);
  assert.equal(c.profiles[1].full, false);
  assert.equal((c.profiles[1].look.brand as { name?: string }).name, undefined);
  // Used for the first time: its look comes, the names stay as they are…
  c = useProfile(c, 'Natal');
  assert.equal(c.theme.radius, 7);
  assert.equal(c.brand.logo, '/media/cccccccccccccccc.png');
  assert.equal(c.brand.name, 'Igreja Sede');
  assert.equal(c.lower.items[0].line1, 'Maria');
  // …and from then on they are its own.
  c.lower.items[0].line1 = 'José';
  c = useProfile(c, '1');
  assert.equal(c.lower.items[0].line1, 'Maria');
  assert.equal(c.profiles[1].full, true);
  assert.equal(useProfile(c, 'Natal').lower.items[0].line1, 'José');
});

test('names in groups: a group that is gone leaves its names in the list, without a group', () => {
  const c = cleanConfig({
    lower: {
      groups: [
        { id: 'past', name: ' Pastores ' },
        { id: 'past', name: 'Repetido' },
        { id: 'louv', name: 'Louvor' },
        { name: '' },
        'lixo',
      ],
      items: [
        { id: 'aaaa', line1: 'Ana', group: 'louv' },
        { id: 'bbbb', line1: 'Beto', group: 'apagado' },
        { id: 'cccc', line1: 'Caio', group: 7 },
        { id: 'dddd', line1: 'Davi' },
      ],
      // The name typed in the dock belongs to no group.
      quick: { line1: 'Agora', group: 'louv' },
    },
  });
  assert.deepEqual(c.lower.groups, [
    { id: 'past', name: 'Pastores' },
    { id: 'louv', name: 'Louvor' },
  ]);
  assert.deepEqual(
    c.lower.items.map((i) => [i.line1, i.group]),
    [
      ['Ana', 'louv'],
      ['Beto', ''],
      ['Caio', ''],
      ['Davi', ''],
    ],
  );
  assert.equal(c.lower.quick.group, '');
  // Removing the group (as the dock does): its names stay.
  const less = cleanConfig({ ...c, lower: { ...c.lower, groups: [c.lower.groups[0]] } });
  assert.deepEqual(
    less.lower.items.map((i) => [i.line1, i.group]),
    [
      ['Ana', ''],
      ['Beto', ''],
      ['Caio', ''],
      ['Davi', ''],
    ],
  );
  // Groups are part of what a profile holds, like the names themselves.
  assert.deepEqual(defaults().lower.groups, []);
});

test('the QR card: each kind of QR keeps its own texts', () => {
  // New settings: the main contribution has the usual texts, the other kinds are empty.
  assert.deepEqual(defaults().card.drafts, {
    giving: { title: 'Dízimos e ofertas', subtitle: 'Aponte a câmera do celular', qrText: '' },
    pixkey: { title: '', subtitle: '', qrText: '' },
    url: { title: '', subtitle: '', qrText: '' },
    image: { title: '', subtitle: '', qrText: '' },
  });
  // Settings saved before: one title and one text for every kind. They stay with the kind
  // that was in use, and no longer show in the others.
  const old = cleanConfig({
    card: {
      title: 'Missões 2026',
      subtitle: 'Mais info: igreja.com',
      qr: 'url',
      qrText: 'https://igreja.com/missoes',
    },
  });
  assert.deepEqual(old.card.drafts, {
    giving: { title: 'Dízimos e ofertas', subtitle: 'Aponte a câmera do celular', qrText: '' },
    pixkey: { title: '', subtitle: '', qrText: '' },
    url: {
      title: 'Missões 2026',
      subtitle: 'Mais info: igreja.com',
      qrText: 'https://igreja.com/missoes',
    },
    image: { title: '', subtitle: '', qrText: '' },
  });
  const main = cleanConfig({ card: { title: 'Ofertas', subtitle: 'Deus abençoe', qr: 'giving' } });
  assert.deepEqual(main.card.drafts.giving, {
    title: 'Ofertas',
    subtitle: 'Deus abençoe',
    qrText: '',
  });
  assert.deepEqual(main.card.drafts.url, { title: '', subtitle: '', qrText: '' });
  // Once they exist they are the dock's own: showing a link does not rewrite the others.
  const next = cleanConfig({
    ...main,
    card: {
      ...main.card,
      title: 'Inscrições',
      qr: 'url',
      qrText: 'https://x.org',
      drafts: {
        giving: {
          title: 'Ofertas',
          subtitle: 'Deus abençoe',
          qrText: 'ignored: the main QR has no text',
        },
        url: { title: ' Inscrições ', subtitle: 7, qrText: 'https://x.org' },
        other: { title: 'nope' },
      },
    },
  });
  assert.deepEqual(next.card.drafts, {
    giving: { title: 'Ofertas', subtitle: 'Deus abençoe', qrText: '' },
    pixkey: { title: '', subtitle: '', qrText: '' },
    url: { title: 'Inscrições', subtitle: '7', qrText: 'https://x.org' },
    image: { title: '', subtitle: '', qrText: '' },
  });
});

test('the order of service can leave the dock; the QR card is not among what leaves by itself', () => {
  assert.equal(defaults().enabled.rundown, true);
  assert.equal(cleanConfig({ enabled: { rundown: false } }).enabled.rundown, false);
  // Settings from before the switch existed keep the tab.
  assert.equal(cleanConfig({ enabled: { lower: false } }).enabled.rundown, true);
  assert.deepEqual([...TIMED], ['lower', 'agenda', 'social', 'comment']);
  assert.deepEqual(liveDefaults().card, { on: false });
});

test('the QR card: an uploaded picture is a kind of QR, kept only as a /media/ address', () => {
  const c = cleanConfig({
    card: {
      qr: 'image',
      qrText: '/media/0123456789abcdef.png',
      saved: [
        { id: 'abcd', title: 'Missões', qr: 'image', qrText: '/media/0123456789abcdef.png' },
        { id: 'efgh', title: 'Campanha', qr: 'image', qrText: 'https://evil.example/x.png' },
      ],
      drafts: { image: { title: 'Missões', subtitle: '', qrText: '/media/0123456789abcdef.png' } },
    },
  });
  assert.equal(c.card.qr, 'image');
  assert.equal(c.card.qrText, '/media/0123456789abcdef.png');
  assert.deepEqual(
    c.card.saved.map((s) => [s.qr, s.qrText]),
    [
      ['image', '/media/0123456789abcdef.png'],
      ['image', ''],
    ],
  );
  assert.equal(c.card.drafts.image.qrText, '/media/0123456789abcdef.png');
});
