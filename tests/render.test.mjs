import test from 'node:test';
import assert from 'node:assert/strict';
import { validateInput, frameCount, assertAudioDuration } from '../scripts/render.mjs';

const sample = () => ({ durationSec: 8, scenes: [
  { type: 'sequence', start: 0, end: 3, nodes: [{ id: 'a', text: '理解规则', at: 0.1 }, { id: 'b', text: '分析市场', at: 1 }] },
  { type: 'branch', start: 3, end: 5, sources: [{ id: 'a', text: '理解规则' }], targets: [{ id: 'c', text: '数据分析', at: 3.8 }] },
  { type: 'merge', start: 5, end: 8, inputs: [{ id: 'd', text: '客户需求', at: 5.1 }, { id: 'e', text: '市场规则', at: 5.7 }], output: { id: 'f', text: '服务方案', at: 6.8, eyebrow: '可落地的', eyebrowAt: 6.4 } },
] });

test('accepts the three scene forms and uses absolute cue times', () => {
  const result = validateInput(sample());
  assert.equal(result.fps, 30);
  assert.equal(result.scenes[2].output.eyebrowAt, 6.4);
  assert.equal(result.theme.accent, '#C2255C');
});

test('rejects overlapping scenes and cues outside their scene', () => {
  const overlap = sample(); overlap.scenes[1].start = 2.9;
  assert.throws(() => validateInput(overlap), /overlaps/);
  const outside = sample(); outside.scenes[1].targets[0].at = 1;
  assert.throws(() => validateInput(outside), /absolute time within/);
});

test('rejects changed text on a shared id instead of morphing unrelated words', () => {
  const changed = sample(); changed.scenes[1].sources[0].text = '其他文本';
  assert.throws(() => validateInput(changed), /retain the same text/);
});

test('rejects impossible reserve areas, duplicate ids and multiline labels', () => {
  const reserve = sample(); reserve.theme = { topReserve: 500, bottomReserve: 500 };
  assert.throws(() => validateInput(reserve), /too little vertical/);
  const duplicate = sample(); duplicate.scenes[0].nodes[1].id = 'a';
  assert.throws(() => validateInput(duplicate), /duplicate id/);
  const multiline = sample(); multiline.scenes[0].nodes[0].text = 'line\nbreak';
  assert.throws(() => validateInput(multiline), /horizontal line/);
});

test('uses ceiling frames and refuses audio longer than one-frame tolerance', () => {
  assert.equal(frameCount(1.01, 30), 31);
  assert.doesNotThrow(() => assertAudioDuration(8 + 1 / 30, 8, 30));
  assert.throws(() => assertAudioDuration(8.034, 8, 30), /will not be silently truncated/);
});

import { mkdtemp, readFile, writeFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const renderer = fileURLToPath(new URL('../scripts/render.mjs', import.meta.url));
const tiny = () => ({ width: 640, height: 360, fps: 10, durationSec: 2.4, scenes: [
  { type: 'sequence', start: 0, end: 0.8, nodes: [{ id: 'a', text: '理解规则', at: 0.01 }, { id: 'b', text: '分析市场', at: 0.25 }] },
  { type: 'branch', start: 0.8, end: 1.6, sources: [{ id: 'a', text: '理解规则' }], targets: [{ id: 'c', text: '数据分析', at: 1 }] },
  { type: 'merge', start: 1.6, end: 2.4, inputs: [{ id: 'd', text: '客户需求', at: 1.65 }, { id: 'e', text: '市场规则', at: 1.85 }], output: { id: 'f', text: '服务方案', at: 2.1, eyebrow: '可落地的', eyebrowAt: 2 } },
] });
async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sketch-motion-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = join(dir, 'input.json'); await writeFile(input, JSON.stringify(tiny()));
  return { dir, input, output: join(dir, 'demo.mp4') };
}

test('stills-only renders PNGs without probing the invalid FFmpeg path', async (t) => {
  const { dir, input, output } = await workspace(t);
  const result = spawnSync(process.execPath, [renderer, '--input', input, '--out', output, '--stills', '--ffmpeg', '/missing/ffmpeg'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(await readFile(join(dir, 'demo-manifest.json'), 'utf8'));
  assert.equal(manifest.mode, 'stills');
  assert.equal(manifest.previews.length, 3);
  assert.deepEqual((await readFile(join(dir, manifest.previews[0]))).subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  await assert.rejects(access(output));
});

test('input files cannot be overwritten even in stills-only mode', async (t) => {
  const { dir } = await workspace(t);
  const input = join(dir, 'source.mp4'), original = JSON.stringify(tiny());
  await writeFile(input, original);
  const result = spawnSync(process.execPath, [renderer, '--input', input, '--out', input, '--stills'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Refusing to overwrite an input/);
  assert.equal(await readFile(input, 'utf8'), original);
});

test('FFmpeg export fully decodes to the ceiling frame count and rejects long audio', async (t) => {
  const ffmpeg = process.env.FFMPEG_PATH ?? 'ffmpeg';
  if (spawnSync(ffmpeg, ['-version']).status !== 0) { t.skip('FFmpeg is not on PATH; set FFMPEG_PATH to run the video integration check.'); return; }
  const { dir, input, output } = await workspace(t);
  const result = spawnSync(process.execPath, [renderer, '--input', input, '--out', output, '--ffmpeg', ffmpeg], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const manifest = JSON.parse(await readFile(join(dir, 'demo-manifest.json'), 'utf8'));
  assert.equal(manifest.frames, 24);
  assert.equal(manifest.fullDecodeVerified, true);
  await access(output);
  const rate = 8000, samples = 3 * rate, wav = Buffer.alloc(44 + samples * 2);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(samples * 2, 40);
  const audio = join(dir, 'too-long.wav'); await writeFile(audio, wav);
  const rejected = spawnSync(process.execPath, [renderer, '--input', input, '--out', join(dir, 'reject.mp4'), '--audio', audio, '--ffmpeg', ffmpeg], { encoding: 'utf8' });
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /will not be silently truncated/);
  await assert.rejects(access(join(dir, 'reject.mp4')));
});
