// The page: the box, the settings sheet, the music and the background.
import { at, clock, dot, fullness, readLink, readSettings, roundsFor, youtubeAddress } from './breath.js';

const $ = (id) => document.getElementById(id);
const KEY = 'breathing-room';

let settings = readSettings(null);
try {
  settings = readSettings(JSON.parse(localStorage.getItem(KEY)));
} catch { /* storage is off: the defaults do */ }

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch { /* storage is off or full: the setting lasts until the page closes */ }
}

// ---- Picked files, kept in the browser so they are still there next time ----

const files = {
  db: null,
  open() {
    this.db ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(KEY, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.db;
  },
  async run(mode, work) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = work(db.transaction('files', mode).objectStore('files'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },
  get(slot) {
    return this.run('readonly', (store) => store.get(slot)).catch(() => undefined);
  },
  put(slot, file) {
    return this.run('readwrite', (store) => store.put(file, slot));
  },
};
const picked = { music: null, backdrop: null }; // the files in use, also when they could not be kept

function note(id, words, bad = false) {
  $(id).textContent = words;
  $(id).classList.toggle('bad', bad);
}

// ---- Sound ----

let running = false;
let audio = null; // the AudioContext, made on the first Start: browsers want a tap first
let master = null;
let builtIn = []; // what is playing from the built-in sounds, to stop later
const player = new Audio(); // your own file or link
player.loop = true;
let playerUrl = null;
player.addEventListener('error', () => {
  if (!running || !player.src) return;
  note('music-note', settings.music === 'link'
    ? "That link didn't play. It has to point straight at a sound file, such as an .mp3."
    : "That file didn't play. Try another one.", true);
});

function noise(brown) {
  const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = brown ? (last + 0.02 * white) / 1.02 : white;
    data[i] = brown ? last * 3.5 : white;
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function chain(...nodes) {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes;
}

function level(value) {
  const gain = audio.createGain();
  gain.gain.value = value;
  return gain;
}

function filter(type, frequency) {
  const node = audio.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  return node;
}

const SOUNDS = {
  // Three soft notes that slowly drift against each other.
  drone() {
    return [110, 164.8, 220.6].map((pitch, i) => {
      const tone = audio.createOscillator();
      tone.frequency.value = pitch;
      tone.detune.value = i * 4;
      chain(tone, filter('lowpass', 600), level(0.14 - i * 0.03), master);
      return tone;
    });
  },
  rain() {
    const patter = noise(false);
    chain(patter, filter('highpass', 1400), filter('lowpass', 9000), level(0.16), master);
    const rumble = noise(true);
    chain(rumble, filter('lowpass', 400), level(0.3), master);
    return [patter, rumble];
  },
  // Waves that swell and fall back about every twelve seconds.
  ocean() {
    const water = noise(true);
    const swell = level(0.4);
    chain(water, filter('lowpass', 700), swell, master);
    const tide = audio.createOscillator();
    tide.frequency.value = 0.08;
    chain(tide, level(0.3), swell.gain);
    return [water, tide];
  },
};

function setVolume() {
  player.volume = settings.volume;
  if (master) master.gain.setTargetAtTime(settings.volume, audio.currentTime, 0.1);
  const video = $('backdrop').querySelector('video');
  if (video) video.volume = settings.volume;
}

function stopMusic() {
  for (const source of builtIn) {
    try { source.stop(); } catch { /* never started */ }
  }
  builtIn = [];
  player.pause();
}

async function startMusic() {
  stopMusic();
  note('music-note', '');
  if (!running) return;
  const kind = settings.music;
  if (SOUNDS[kind]) {
    builtIn = SOUNDS[kind]();
    for (const source of builtIn) source.start();
    return;
  }
  let address = null;
  if (kind === 'file') {
    picked.music ??= await files.get('music');
    if (!picked.music) return note('music-note', 'Pick a sound file to play.');
    if (playerUrl) URL.revokeObjectURL(playerUrl);
    address = playerUrl = URL.createObjectURL(picked.music);
  } else if (kind === 'link') {
    const link = readLink(settings.musicLink);
    if (!link) return note('music-note', settings.musicLink ? "That doesn't look like a link." : 'Paste a link to a sound file.');
    if (link.kind === 'youtube') {
      return note('music-note', 'A YouTube link goes under Background. Turn on "Play the video\'s sound" there.');
    }
    address = link.url;
  }
  if (!address || !running) return;
  player.src = address;
  setVolume();
  player.play().catch(() => { /* the error event says why */ });
}

function chime(step) {
  if (!audio || !settings.chime) return;
  const tone = audio.createOscillator();
  tone.frequency.value = [523.25, 659.25, 392, 329.63][step]; // up for in, down for out
  const ring = level(0);
  const now = audio.currentTime;
  ring.gain.linearRampToValueAtTime(0.2, now + 0.02);
  ring.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
  chain(tone, ring, audio.destination);
  tone.start(now);
  tone.stop(now + 1.3);
}

// ---- Background ----

const backdrop = $('backdrop');
let backdropUrl = null;
let shown = ''; // what is on screen now, so nothing reloads without need

function wantsSound() {
  return running && settings.backdropSound;
}

async function showBackdrop() {
  const kind = settings.backdrop;
  let source = null; // { tag, address } or { youtube }
  let words = '';
  if (kind === 'file') {
    picked.backdrop ??= await files.get('backdrop');
    if (picked.backdrop) source = { tag: picked.backdrop.type.startsWith('image/') ? 'img' : 'video', file: picked.backdrop };
    else words = 'Pick a video or a picture to show.';
  } else if (kind === 'link') {
    const link = readLink(settings.backdropLink);
    if (!link) words = settings.backdropLink ? "That doesn't look like a link." : 'Paste a link to a video.';
    else if (link.kind === 'youtube') source = { youtube: link.id };
    else source = { tag: /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(link.url) ? 'img' : 'video', address: link.url };
  }
  if (kind !== settings.backdrop) return; // changed while the file was being read

  const sound = wantsSound();
  // A player reloads to change its sound; a video just unmutes.
  const key = JSON.stringify([kind, source?.youtube ? [source.youtube, sound] : source?.address ?? source?.file?.name ?? '',
    source?.file?.lastModified ?? '']);
  if (key !== shown) {
    shown = key;
    backdrop.replaceChildren();
    if (backdropUrl) URL.revokeObjectURL(backdropUrl);
    backdropUrl = null;
    backdrop.dataset.scene = source ? 'plain' : kind;
    if (source?.youtube) {
      const frame = document.createElement('iframe');
      frame.allow = 'autoplay; encrypted-media';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.title = 'Background video';
      frame.tabIndex = -1;
      frame.src = youtubeAddress(source.youtube, { sound });
      backdrop.append(frame);
    } else if (source) {
      const media = document.createElement(source.tag);
      if (source.tag === 'video') Object.assign(media, { loop: true, muted: true, autoplay: true, playsInline: true });
      else media.alt = '';
      media.addEventListener('error', () => {
        if (!media.isConnected) return;
        note('backdrop-note', kind === 'link'
          ? "That link didn't play. It has to point straight at a video file, or be a YouTube link."
          : "That file didn't play. Try another one.", true);
      });
      media.src = source.address ?? (backdropUrl = URL.createObjectURL(source.file));
      backdrop.append(media);
    }
    note('backdrop-note', words);
  }
  const video = backdrop.querySelector('video');
  if (video) {
    video.muted = !sound;
    video.volume = settings.volume;
    video.play().catch(() => { /* the error event says why */ });
  }
  $('backdrop-sound-row').hidden = !(video || backdrop.querySelector('iframe'));
}

// ---- The breath ----

let startedAt = 0;
let rounds = Infinity;
let lastStep = -1;
let frame = 0;
let lock = null;

async function keepAwake() {
  try {
    lock = await navigator.wakeLock?.request('screen');
  } catch { /* battery saver, or not allowed: the phone's own timeout applies */ }
}

function place(step, progress) {
  const { x, y } = dot(step, progress);
  $('dot').setAttribute('cx', 6 + 88 * x);
  $('dot').setAttribute('cy', 6 + 88 * y);
  $('lungs').style.transform = `scale(${0.5 + 0.5 * fullness(step, progress)})`;
}

function tick() {
  if (!running) return;
  const elapsed = performance.now() - startedAt;
  const now = at(elapsed, settings.side);
  if (now.round > rounds) return stop(true);
  place(now.step, now.progress);
  if ($('count').textContent !== String(now.count)) $('count').textContent = now.count;
  if (now.step !== lastStep) {
    lastStep = now.step;
    $('step').textContent = now.words;
    chime(now.step);
    if (settings.buzz) navigator.vibrate?.(now.step % 2 ? 40 : 120);
  }
  const total = rounds * settings.side * 4;
  $('left').textContent = Number.isFinite(total) ? clock(total - elapsed / 1000) : clock(Math.floor(elapsed / 1000));
  frame = requestAnimationFrame(tick);
}

function start() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  if (!master) {
    master = level(settings.volume);
    master.connect(audio.destination);
  }
  running = true;
  document.body.classList.add('running');
  $('go').textContent = 'Stop';
  startedAt = performance.now();
  rounds = roundsFor(settings.minutes, settings.side);
  lastStep = -1;
  keepAwake();
  startMusic();
  showBackdrop();
  tick();
}

function stop(finished = false) {
  const breathed = Math.min(rounds, at(performance.now() - startedAt, settings.side).round - (finished ? 1 : 0));
  running = false;
  cancelAnimationFrame(frame);
  document.body.classList.remove('running');
  $('go').textContent = 'Start';
  $('step').textContent = finished ? 'Done' : 'Ready';
  $('count').textContent = '';
  $('left').textContent = '';
  place(0, 0);
  if (finished) {
    chime(1);
    $('hint').textContent = `${breathed} ${breathed === 1 ? 'round' : 'rounds'}, ${clock(breathed * settings.side * 4)}. Nice.`;
  } else hint();
  lock?.release().catch(() => {});
  lock = null;
  stopMusic();
  showBackdrop();
}

function hint() {
  $('hint').textContent = `In, hold, out, hold. ${settings.side} seconds each.`;
}

$('go').addEventListener('click', () => (running ? stop() : start()));
document.addEventListener('visibilitychange', () => {
  if (running && document.visibilityState === 'visible' && !lock) keepAwake();
});
// The phone lets go of the lock when the page is hidden.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') lock = null;
});

// ---- Settings ----

function chips(id, options, key, changed) {
  const group = $(id);
  for (const [value, words] of options) {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: id, checked: settings[key] === value });
    input.addEventListener('change', () => {
      settings[key] = value;
      save();
      changed();
    });
    label.append(input, words);
    group.append(label);
  }
}

function restartClock() {
  hint();
  if (!running) return;
  startedAt = performance.now();
  rounds = roundsFor(settings.minutes, settings.side);
  lastStep = -1;
}

function musicChanged() {
  $('music-file').hidden = settings.music !== 'file';
  $('music-link').hidden = settings.music !== 'link';
  note('music-note', '');
  startMusic();
}

function backdropChanged() {
  $('backdrop-file').hidden = settings.backdrop !== 'file';
  $('backdrop-link').hidden = settings.backdrop !== 'link';
  note('backdrop-note', '');
  showBackdrop();
}

function bind(id, key, read, changed) {
  const input = $(id);
  if (input.type === 'checkbox') input.checked = settings[key];
  else input.value = settings[key];
  input.addEventListener(input.type === 'url' ? 'change' : 'input', () => {
    settings[key] = read(input);
    save();
    changed?.();
  });
}

function sideChanged() {
  $('side-out').textContent = `${settings.side} seconds`;
  restartClock();
}

function dimChanged() {
  $('dim').style.opacity = settings.dim;
}

chips('minutes', [[1, '1 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [0, 'Until I stop']], 'minutes', restartClock);
chips('music', [['off', 'Off'], ['drone', 'Soft hum'], ['rain', 'Rain'], ['ocean', 'Waves'], ['file', 'Your file'], ['link', 'A link']], 'music', musicChanged);
chips('backdrop-pick', [['plain', 'Plain'], ['dusk', 'Dusk'], ['deep', 'Deep water'], ['file', 'Your file'], ['link', 'A link']], 'backdrop', backdropChanged);
bind('side', 'side', (input) => Number(input.value), sideChanged);
bind('chime', 'chime', (input) => input.checked);
bind('buzz', 'buzz', (input) => input.checked);
bind('volume', 'volume', (input) => Number(input.value), setVolume);
bind('music-url', 'musicLink', (input) => input.value.trim(), startMusic);
bind('backdrop-url', 'backdropLink', (input) => input.value.trim(), showBackdrop);
bind('backdrop-sound', 'backdropSound', (input) => input.checked, showBackdrop);
bind('dim-range', 'dim', (input) => Number(input.value), dimChanged);
$('buzz-row').hidden = !navigator.vibrate;

async function pick(slot, input, nameId, changed) {
  const file = input.files[0];
  if (!file) return;
  picked[slot] = file;
  $(nameId).textContent = file.name;
  try {
    await files.put(slot, file);
  } catch {
    $(nameId).textContent = `${file.name}. Too big to keep: pick it again next time.`;
  }
  changed();
}
$('music-input').addEventListener('change', (event) => pick('music', event.target, 'music-name', startMusic));
$('backdrop-input').addEventListener('change', (event) => pick('backdrop', event.target, 'backdrop-name', showBackdrop));
for (const [slot, nameId] of [['music', 'music-name'], ['backdrop', 'backdrop-name']]) {
  files.get(slot).then((file) => {
    if (file && !picked[slot]) {
      picked[slot] = file;
      $(nameId).textContent = file.name;
    }
  });
}

$('settings-open').addEventListener('click', () => $('sheet').showModal());
// A tap outside the sheet closes it.
$('sheet').addEventListener('click', (event) => {
  if (event.target === $('sheet')) $('sheet').close();
});

sideChanged();
dimChanged();
setVolume();
$('music-file').hidden = settings.music !== 'file';
$('music-link').hidden = settings.music !== 'link';
backdropChanged();
place(0, 0);

// ---- Offline ----

function offline() {
  $('offline').hidden = navigator.onLine;
}
addEventListener('online', offline);
addEventListener('offline', offline);
offline();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
