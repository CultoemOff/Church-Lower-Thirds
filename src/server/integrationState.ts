// What the plugins (Stream Deck, Ulanzi, Companion, Spresenter) need to know to draw their
// keys and fill their lists: what is on air, the names, the profiles and the order of
// service, in a small answer. The looks, texts and images of the settings are not in it.
import {
  ALL,
  ELEMENTS,
  LANGUAGES,
  TIMED,
  stepTarget,
  type Config,
  type ElementName,
  type Live,
  type RundownStep,
} from './store.js';

const short = (s: unknown, max = 60) => String(s ?? '').slice(0, max);

/** The words that tell one step of the order of service from another ('' = the kind says it all). */
export function stepLabel(config: Config, step: RundownStep) {
  const t = stepTarget(config, step) as Record<string, unknown> | undefined;
  if (!t) return '';
  if (step.kind === 'lower') return short(t.line1);
  if (step.kind === 'card') return short(t.title);
  if (step.kind === 'comment') return short(t.user || t.text);
  if (step.kind === 'social') return t.id === ALL ? '' : short(t.label || t.handle || t.network);
  return '';
}

export function integrationState(
  config: Config,
  live: Live,
  version: string,
  installLanguage = '',
) {
  const language =
    config.language !== 'auto'
      ? config.language
      : LANGUAGES.includes(installLanguage)
        ? installLanguage
        : 'en';
  const timed = TIMED as readonly string[];
  const name = (id: string) => config.lower.items.find((i) => i.id === id);
  return {
    app: 'church-lower-thirds',
    version,
    language,
    profile: config.profile,
    profiles: config.profiles.map((p) => ({ id: p.id, name: p.name })),
    /** Each element: switched on in the settings, on air, and pinned (the ones that have a time). */
    elements: Object.fromEntries(
      ELEMENTS.map((el: ElementName) => [
        el,
        {
          enabled: !!config.enabled[el],
          on: !!live[el].on,
          ...(timed.includes(el) ? { pin: !!(live[el] as { pin?: boolean }).pin } : {}),
        },
      ]),
    ),
    /** The name and the social network that are on air, or would go on air next. */
    name: live.lower.item,
    nameOnAir: live.lower.on ? short(name(live.lower.item)?.line1) : '',
    social: live.social.item,
    names: config.lower.items.map((i) => ({
      id: i.id,
      line1: short(i.line1),
      line2: short(i.line2),
      group: i.group,
    })),
    groups: config.lower.groups.map((g) => ({ id: g.id, name: g.name })),
    socials: config.social.items.map((i) => ({
      id: i.id,
      label: short(i.label || i.handle || i.network),
    })),
    rundown: {
      enabled: !!config.enabled.rundown,
      step: live.step,
      steps: config.rundown.map((s) => ({
        id: s.id,
        kind: s.kind,
        label: stepLabel(config, s),
        note: short(s.note),
      })),
    },
    raffle: { winners: live.raffle.winners.length },
  };
}
export type IntegrationState = ReturnType<typeof integrationState>;
