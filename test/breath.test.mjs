import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, clock, DEFAULTS, dot, fullness, readLink, readSettings, roundsFor, youtubeAddress } from '../public/breath.js';

test('a round is in, hold, out, hold, each one side long', () => {
  assert.equal(at(0, 4).key, 'in');
  assert.equal(at(3999, 4).key, 'in');
  assert.equal(at(4000, 4).key, 'hold-in');
  assert.equal(at(8000, 4).key, 'out');
  assert.equal(at(12000, 4).key, 'hold-out');
  assert.equal(at(16000, 4).key, 'in');
  assert.equal(at(16000, 4).round, 2);
});

test('the count runs down from the side length to 1', () => {
  assert.equal(at(0, 4).count, 4);
  assert.equal(at(999, 4).count, 4);
  assert.equal(at(1000, 4).count, 3);
  assert.equal(at(3999, 4).count, 1);
  assert.equal(at(6000, 6).count, 6);
});

test('a session is a whole number of rounds', () => {
  assert.equal(roundsFor(5, 4), 19); // 300 s / 16 s = 18.75
  assert.equal(roundsFor(1, 10), 2);
  assert.equal(roundsFor(1, 4), 4);
  assert.equal(roundsFor(0, 4), Infinity);
});

test('the dot goes around the box and ends where it began', () => {
  assert.deepEqual(dot(0, 0), { x: 0, y: 1 });
  assert.deepEqual(dot(0, 1), dot(1, 0));
  assert.deepEqual(dot(1, 1), dot(2, 0));
  assert.deepEqual(dot(2, 1), dot(3, 0));
  assert.deepEqual(dot(3, 1), dot(0, 0));
});

test('lungs fill on the way in, stay, and empty on the way out', () => {
  assert.equal(fullness(0, 0), 0);
  assert.equal(fullness(0, 1), 1);
  assert.equal(fullness(1, 0.5), 1);
  assert.equal(fullness(2, 1), 0);
  assert.equal(fullness(3, 0.5), 0);
  assert.ok(Math.abs(fullness(0, 0.5) - 0.5) < 1e-9);
});

test('the clock reads minutes and seconds', () => {
  assert.equal(clock(300), '5:00');
  assert.equal(clock(59.2), '1:00');
  assert.equal(clock(0), '0:00');
  assert.equal(clock(-3), '0:00');
});

test('kept settings are checked before they are used', () => {
  assert.deepEqual(readSettings(null), DEFAULTS);
  assert.equal(readSettings({ side: 99 }).side, 10);
  assert.equal(readSettings({ side: 'four' }).side, 4);
  assert.equal(readSettings({ music: 'polka' }).music, 'off');
  assert.equal(readSettings({ volume: 7 }).volume, 1);
  assert.equal(readSettings({ minutes: 0 }).minutes, 0);
  assert.equal(readSettings({ backdrop: 'dusk', extra: 1 }).extra, undefined);
});

test('links: YouTube in its forms, files, and things that are not links', () => {
  const video = { kind: 'youtube', id: 'abcDEF12345' };
  assert.deepEqual(readLink('https://www.youtube.com/watch?v=abcDEF12345&t=10'), video);
  assert.deepEqual(readLink(' https://youtu.be/abcDEF12345?si=x '), video);
  assert.deepEqual(readLink('https://m.youtube.com/shorts/abcDEF12345'), video);
  assert.deepEqual(readLink('https://music.youtube.com/watch?v=abcDEF12345'), video);
  assert.equal(readLink('https://www.youtube.com/watch'), null);
  assert.deepEqual(readLink('https://example.com/calm.mp4'), { kind: 'file', url: 'https://example.com/calm.mp4' });
  assert.equal(readLink('calm.mp4'), null);
  assert.equal(readLink('javascript:alert(1)'), null);
  assert.equal(readLink(''), null);
});

test('the YouTube player loops, and is silent unless sound is wanted', () => {
  const quiet = new URL(youtubeAddress('abcDEF12345', { sound: false }));
  assert.equal(quiet.pathname, '/embed/abcDEF12345');
  assert.equal(quiet.searchParams.get('mute'), '1');
  assert.equal(quiet.searchParams.get('playlist'), 'abcDEF12345');
  assert.equal(new URL(youtubeAddress('abcDEF12345', { sound: true })).searchParams.get('mute'), '0');
});
