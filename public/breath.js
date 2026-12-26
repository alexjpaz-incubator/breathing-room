// The breathing itself: where in the box a moment falls. No page, no sound; this is what the tests cover.

export const STEPS = [
  { key: 'in', words: 'Breathe in' },
  { key: 'hold-in', words: 'Hold' },
  { key: 'out', words: 'Breathe out' },
  { key: 'hold-out', words: 'Hold' },
];

export const DEFAULTS = {
  side: 4, // seconds for each side of the box
  minutes: 5, // 0 means until you stop
  chime: true,
  buzz: false,
  music: 'off', // off | drone | rain | ocean | file | link
  musicLink: '',
  volume: 0.6,
  backdrop: 'plain', // plain | dusk | deep | file | link
  backdropLink: '',
  backdropSound: false,
  dim: 0.45,
};

export const SIDE_MIN = 2;
export const SIDE_MAX = 10;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Settings as kept in the browser can be old, partial or edited by hand: take only what makes sense.
export function readSettings(kept) {
  const settings = { ...DEFAULTS };
  if (!kept || typeof kept !== 'object') return settings;
  for (const key of Object.keys(DEFAULTS)) {
    if (typeof kept[key] === typeof DEFAULTS[key]) settings[key] = kept[key];
  }
  settings.side = clamp(Math.round(settings.side) || DEFAULTS.side, SIDE_MIN, SIDE_MAX);
  settings.minutes = clamp(Math.round(settings.minutes) || 0, 0, 120);
  settings.volume = clamp(settings.volume, 0, 1);
  settings.dim = clamp(settings.dim, 0, 0.85);
  if (!['off', 'drone', 'rain', 'ocean', 'file', 'link'].includes(settings.music)) settings.music = DEFAULTS.music;
  if (!['plain', 'dusk', 'deep', 'file', 'link'].includes(settings.backdrop)) settings.backdrop = DEFAULTS.backdrop;
  return settings;
}

// Where a moment falls, `ms` after the start, with `side` seconds a side.
export function at(ms, side) {
  const sideMs = side * 1000;
  const time = Math.max(0, ms);
  const steps = Math.floor(time / sideMs);
  const progress = (time - steps * sideMs) / sideMs;
  const step = steps % 4;
  return {
    step,
    ...STEPS[step],
    progress,
    count: Math.max(1, Math.ceil(side * (1 - progress))), // the number shown: 4, 3, 2, 1
    round: Math.floor(steps / 4) + 1,
  };
}

// The whole number of rounds that fits the minutes asked for, so a session ends on a breath out
// and its hold, never mid-breath. At least one round.
export function roundsFor(minutes, side) {
  if (!minutes) return Infinity;
  return Math.max(1, Math.round((minutes * 60) / (side * 4)));
}

// The dot's place on the box, each from 0 to 1 with y down: up the left side while breathing in,
// across the top while holding, down the right while breathing out, back along the bottom.
export function dot(step, progress) {
  switch (step) {
    case 0: return { x: 0, y: 1 - progress };
    case 1: return { x: progress, y: 0 };
    case 2: return { x: 1, y: progress };
    default: return { x: 1 - progress, y: 1 };
  }
}

// How full the lungs are, 0 to 1, eased so the turn at each end is gentle.
export function fullness(step, progress) {
  const ease = (1 - Math.cos(Math.PI * progress)) / 2;
  return [ease, 1, 1 - ease, 0][step];
}

export function clock(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// What a pasted link is. YouTube plays in its own player; anything else must point at the file itself.
export function readLink(text) {
  let url;
  try {
    url = new URL(String(text).trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, kind, rest] = url.pathname.split('/');
    let id = kind; // youtu.be/<id>
    if (host !== 'youtu.be') id = kind === 'watch' ? url.searchParams.get('v') : ['embed', 'shorts', 'live'].includes(kind) ? rest : '';
    return /^[\w-]{6,20}$/.test(id ?? '') ? { kind: 'youtube', id } : null;
  }
  return { kind: 'file', url: url.href };
}

export function youtubeAddress(id, { sound }) {
  const options = new URLSearchParams({
    autoplay: '1', mute: sound ? '0' : '1', loop: '1', playlist: id, controls: '0',
    playsinline: '1', rel: '0', modestbranding: '1', disablekb: '1',
  });
  return `https://www.youtube-nocookie.com/embed/${id}?${options}`;
}
