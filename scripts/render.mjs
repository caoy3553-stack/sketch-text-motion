#!/usr/bin/env node
import { readFile, writeFile, mkdir, mkdtemp, access, realpath, rename, rm } from 'node:fs/promises';
import { resolve, dirname, basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';

const DEFAULT_FONT = fileURLToPath(new URL('../assets/fonts/XiaolaiSC-Regular.ttf', import.meta.url));
const FAMILY = 'Sketch Motion Hand';
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const enter = (t, start, duration = 0.28) => ease((t - start) / duration);
const mix = (a, b, p) => a + (b - a) * p;
const fail = (message) => { throw new Error(message); };

export function frameCount(durationSec, fps) {
  return Math.ceil(durationSec * fps);
}

export function assertAudioDuration(audioDuration, durationSec, fps) {
  if (audioDuration > durationSec + 1 / fps + 1e-6) {
    fail(`Audio is ${audioDuration.toFixed(6)}s, longer than durationSec (${durationSec}s) by more than one frame (${(1 / fps).toFixed(6)}s). Increase durationSec or edit the audio; it will not be silently truncated.`);
  }
}

export function validateInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Input must be a JSON object.');
  const width = input.width ?? 1920, height = input.height ?? 1080, fps = input.fps ?? 30;
  for (const [key, value, minimum, maximum] of [['width', width, 320, 7680], ['height', height, 180, 4320]]) {
    if (!Number.isInteger(value) || value < minimum || value > maximum || value % 2) fail(`${key} must be an even integer between ${minimum} and ${maximum}.`);
  }
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) fail('fps must be an integer between 1 and 120.');
  if (!Number.isFinite(input.durationSec) || input.durationSec <= 0) fail('durationSec must be a positive number.');
  if (input.theme !== undefined && (!input.theme || typeof input.theme !== 'object' || Array.isArray(input.theme))) fail('theme must be an object.');
  const scale = height / 1080;
  const theme = { background: '#F5FAFF', ink: '#1E1E1E', blue: '#2D91E7', accent: '#C2255C', fontSize: 72 * scale, topReserve: 66 * scale, bottomReserve: 120 * scale, frame: true, ...input.theme };
  for (const key of ['background', 'ink', 'blue', 'accent']) if (!/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(theme[key])) fail(`theme.${key} must be a #RRGGBB or #RRGGBBAA color.`);
  for (const key of ['fontSize', 'topReserve', 'bottomReserve']) if (!Number.isFinite(theme[key]) || theme[key] < (key === 'fontSize' ? 12 : 0)) fail(`theme.${key} must be a valid nonnegative pixel value (fontSize >= 12).`);
  if (typeof theme.frame !== 'boolean') fail('theme.frame must be true or false.');
  if (height - theme.topReserve - theme.bottomReserve < theme.fontSize * 5) fail('Reserved areas leave too little vertical space. Reduce reserves or fontSize.');
  if (!Array.isArray(input.scenes) || !input.scenes.length) fail('scenes must be a nonempty array.');
  let previousEnd = 0;
  const scenes = input.scenes.map((scene, index) => {
    const label = `scenes[${index}]`;
    if (!['sequence', 'branch', 'merge'].includes(scene.type)) fail(`${label}.type must be sequence, branch, or merge.`);
    if (!Number.isFinite(scene.start) || !Number.isFinite(scene.end) || scene.start < 0 || scene.end <= scene.start || scene.end > input.durationSec + 1e-8) fail(`${label} requires 0 <= start < end <= durationSec.`);
    if (scene.start < previousEnd - 1e-8) fail(`${label} overlaps the preceding scene.`);
    previousEnd = scene.end;
    const seen = new Set();
    const node = (item, path, requiresAt = true) => {
      if (!item || typeof item.id !== 'string' || !item.id.trim()) fail(`${path}.id must be a nonempty string.`);
      if (seen.has(item.id)) fail(`${label} contains duplicate id: ${item.id}`);
      seen.add(item.id);
      if (typeof item.text !== 'string' || !item.text.trim() || /[\r\n]/.test(item.text) || [...item.text].length > 120) fail(`${path}.text must be one nonempty horizontal line (at most 120 characters).`);
      if (requiresAt && (!Number.isFinite(item.at) || item.at < scene.start || item.at >= scene.end)) fail(`${path}.at must be an absolute time within its scene.`);
      return { ...item };
    };
    const list = (items, key, minimum, maximum, requiresAt = true) => {
      if (!Array.isArray(items) || items.length < minimum || items.length > maximum) fail(`${label}.${key} requires ${minimum}–${maximum} items.`);
      const result = items.map((item, i) => node(item, `${label}.${key}[${i}]`, requiresAt));
      if (requiresAt) for (let i = 1; i < result.length; i++) if (result[i].at < result[i - 1].at) fail(`${label}.${key} cue times must be in display order.`);
      return result;
    };
    if (scene.type === 'sequence') return { ...scene, nodes: list(scene.nodes, 'nodes', 2, 4) };
    if (scene.type === 'branch') return { ...scene, sources: list(scene.sources, 'sources', 1, 4, false), targets: list(scene.targets, 'targets', 1, 4) };
    const inputs = list(scene.inputs, 'inputs', 2, 3), output = node(scene.output, `${label}.output`);
    if (output.at < inputs.at(-1).at) fail(`${label}.output.at cannot precede its inputs.`);
    if (output.eyebrow !== undefined) {
      if (typeof output.eyebrow !== 'string' || !output.eyebrow.trim() || /[\r\n]/.test(output.eyebrow) || [...output.eyebrow].length > 120) fail(`${label}.output.eyebrow must be one nonempty line.`);
      output.eyebrowAt ??= output.at;
      if (!Number.isFinite(output.eyebrowAt) || output.eyebrowAt < inputs.at(-1).at || output.eyebrowAt > output.at) fail(`${label}.output.eyebrowAt must follow the inputs and be no later than output.at.`);
    }
    return { ...scene, inputs, output };
  });
  for (let i = 1; i < scenes.length; i++) {
    if (scenes[i].type !== 'branch' || scenes[i - 1].type !== 'sequence') continue;
    for (const source of scenes[i].sources) {
      const prior = scenes[i - 1].nodes.find((node) => node.id === source.id);
      if (prior && prior.text !== source.text) fail(`Matching id '${source.id}' must retain the same text across sequence and branch.`);
    }
  }
  return { width, height, fps, durationSec: input.durationSec, theme, scenes };
}

function options(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i];
    if (['--help', '-h'].includes(name)) { result.help = true; continue; }
    if (name === '--stills') { result.stills = true; continue; }
    if (!['--input', '--out', '--audio', '--font', '--ffmpeg'].includes(name)) fail(`Unknown argument: ${name}`);
    if (!argv[i + 1] || argv[i + 1].startsWith('--')) fail(`Missing value for ${name}`);
    result[name.slice(2)] = argv[++i];
  }
  return result;
}

async function canonical(path) {
  try { return await realpath(path); } catch { return resolve(path); }
}

async function protectInputs(outputs, inputs) {
  const originals = new Set(await Promise.all(inputs.map(canonical)));
  for (const output of outputs) if (originals.has(await canonical(output))) fail(`Refusing to overwrite an input file: ${output}`);
}

function checkFFmpeg(command) {
  const result = spawnSync(command, ['-version'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) fail(`Cannot run FFmpeg (${command}). Install FFmpeg and put ffmpeg on PATH, set FFMPEG_PATH, or pass --ffmpeg /path/to/ffmpeg.`);
}

function decodeProgress(ffmpeg, file, audio = false) {
  const result = spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-map', audio ? '0:a:0' : '0:v:0', '-progress', 'pipe:1', '-nostats', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) fail(`FFmpeg could not fully decode ${basename(file)}: ${result.stderr || result.error?.message}`);
  const last = (key) => [...result.stdout.matchAll(new RegExp(`^${key}=(\\d+)$`, 'mg'))].at(-1)?.[1];
  return { frames: Number(last('frame')), duration: Number(last('out_time_us')) / 1e6 };
}

function makePainter(canvas, config) {
  const ctx = canvas.getContext('2d'), { width: w, height: h, theme } = config;
  const scale = h / 1080, size = theme.fontSize;
  const left = w * 0.08, right = w * 0.92;
  const contentTop = theme.topReserve + 65 * scale, contentBottom = h - theme.bottomReserve - 65 * scale;
  const middle = (contentTop + contentBottom) / 2;
  const setFont = (fontSize) => { ctx.font = `400 ${fontSize}px "${FAMILY}"`; };
  const measure = (text, fontSize) => { setFont(fontSize); return ctx.measureText(text).width; };
  const fit = (item, x, y, preferredSize, maximumWidth) => {
    let fontSize = preferredSize;
    while (measure(item.text, fontSize) > maximumWidth && fontSize > preferredSize * 0.72) fontSize -= Math.max(0.5, scale);
    const width = measure(item.text, fontSize);
    if (width > maximumWidth) fail(`Text '${item.text}' does not fit. Shorten it or reduce theme.fontSize.`);
    return { ...item, x, y, size: fontSize, width };
  };
  const column = (items, x, preferredSize) => {
    const gap = Math.min(preferredSize * 2.05, (contentBottom - contentTop - preferredSize) / Math.max(1, items.length - 1));
    return items.map((item, i) => fit(item, x, middle + (i - (items.length - 1) / 2) * gap, preferredSize, w * 0.34));
  };
  const layouts = config.scenes.map((scene) => {
    if (scene.type === 'sequence') {
      let fontSize = size;
      const gap = Math.max(w * 0.065, fontSize * 1.45);
      const total = () => scene.nodes.reduce((sum, node) => sum + measure(node.text, fontSize), gap * (scene.nodes.length - 1));
      while (total() > right - left && fontSize > size * 0.72) fontSize -= Math.max(0.5, scale);
      if (total() > right - left) fail('Sequence text does not fit. Shorten the nodes or reduce theme.fontSize.');
      let x = (w - total()) / 2;
      const nodes = scene.nodes.map((item) => { const width = measure(item.text, fontSize), node = { ...item, x: x + width / 2, y: middle, size: fontSize, width }; x += width + gap; return node; });
      return { ...scene, nodes };
    }
    if (scene.type === 'branch') return { ...scene, sources: column(scene.sources, w * 0.27, size * 0.94), targets: column(scene.targets, w * 0.74, size) };
    const inputs = column(scene.inputs, w * 0.27, size);
    const output = fit(scene.output, w * 0.75, middle + (scene.output.eyebrow ? 54 * scale : 0), size * 1.03, w * 0.35);
    const eyebrow = scene.output.eyebrow ? fit({ text: scene.output.eyebrow }, output.x, middle - 60 * scale, size * 0.83, w * 0.35) : null;
    return { ...scene, inputs, output, eyebrow };
  });
  for (let i = 1; i < layouts.length; i++) {
    const current = layouts[i], previous = layouts[i - 1];
    if (current.type === 'branch' && previous.type === 'sequence' && Math.abs(current.start - previous.end) < 1e-6) {
      current.sources = current.sources.map((source) => ({ ...source, from: previous.nodes.find((node) => node.id === source.id) }));
      current.continuous = current.sources.some((source) => source.from);
    }
  }
  const text = (node, color = theme.ink, alpha = 1) => {
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha *= alpha; setFont(node.size); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(node.text, node.x, node.y); ctx.restore();
  };
  const stroke = (points) => {
    ctx.beginPath(); points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
  };
  const arrow = (x1, y, x2, progress) => {
    if (progress <= 0) return;
    if (x2 - x1 < 35 * scale) fail('Not enough space for an arrow. Shorten the text or reduce theme.fontSize.');
    ctx.save(); ctx.beginPath(); ctx.rect(x1 - 4 * scale, y - 20 * scale, (x2 - x1 + 8 * scale) * progress, 40 * scale); ctx.clip();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 3.2 * scale; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const length = x2 - x1;
    stroke([[x1, y], [x1 + length * 0.28, y - 1.6 * scale], [x1 + length * 0.68, y + 0.8 * scale], [x2, y - 0.5 * scale]]);
    stroke([[x2 - 21 * scale, y - 11 * scale], [x2, y - 0.5 * scale], [x2 - 21 * scale, y + 10 * scale]]); ctx.restore();
  };
  const arrowBefore = (at, sceneStart, t) => enter(t, Math.max(sceneStart, at - 0.5), Math.min(0.5, Math.max(1 / config.fps, at - sceneStart)));
  const renderScene = (scene, t) => {
    if (scene.type === 'sequence') {
      scene.nodes.forEach((node, i) => {
        text(node, theme.ink, enter(t, node.at));
        if (i) { const prior = scene.nodes[i - 1]; arrow(prior.x + prior.width / 2 + 24 * scale, middle, node.x - node.width / 2 - 24 * scale, arrowBefore(node.at, scene.start, t)); }
      });
    } else if (scene.type === 'branch') {
      const p = enter(t, scene.start, 0.65);
      scene.sources.forEach((node) => text(node.from ? { ...node, x: mix(node.from.x, node.x, p), y: mix(node.from.y, node.y, p), size: mix(node.from.size, node.size, p) } : node, theme.ink, node.from ? 1 : enter(t, scene.start)));
      const from = Math.max(...scene.sources.map((node) => node.x + node.width / 2)) + 45 * scale;
      const to = Math.min(...scene.targets.map((node) => node.x - node.width / 2)) - 45 * scale;
      arrow(from, middle, to, arrowBefore(scene.targets[0].at, scene.start, t));
      scene.targets.forEach((node) => text(node, theme.ink, enter(t, node.at)));
    } else {
      scene.inputs.forEach((node, i) => {
        text(node, theme.ink, enter(t, node.at));
        if (i) text({ text: '+', x: node.x, y: (scene.inputs[i - 1].y + node.y) / 2, size: size * 0.7 }, theme.accent, enter(t, Math.max(scene.start, node.at - 0.2)));
      });
      const from = Math.max(...scene.inputs.map((node) => node.x + node.width / 2)) + 50 * scale;
      const to = scene.output.x - Math.max(scene.output.width, scene.eyebrow?.width ?? 0) / 2 - 50 * scale;
      arrow(from, middle, to, arrowBefore(scene.output.eyebrowAt ?? scene.output.at, scene.start, t));
      if (scene.eyebrow) text(scene.eyebrow, theme.ink, enter(t, scene.output.eyebrowAt));
      text(scene.output, theme.blue, enter(t, scene.output.at));
    }
  };
  return {
    layouts,
    frame(t) {
      ctx.resetTransform(); ctx.globalAlpha = 1; ctx.fillStyle = theme.background; ctx.fillRect(0, 0, w, h);
      if (theme.frame) { ctx.strokeStyle = theme.blue; ctx.lineWidth = 3 * scale; ctx.beginPath(); ctx.roundRect(32 * scale, theme.topReserve + 32 * scale, w - 64 * scale, h - theme.topReserve - 64 * scale, 38 * scale); ctx.stroke(); }
      const index = layouts.findIndex((scene) => t >= scene.start && t < scene.end);
      if (index < 0) return;
      const scene = layouts[index], next = layouts[index + 1];
      let alpha = scene.continuous ? 1 : enter(t, scene.start, 0.125);
      if (!next?.continuous) alpha *= 1 - enter(t, scene.end - 0.125, 0.125);
      ctx.save(); ctx.globalAlpha = alpha; renderScene(scene, t); ctx.restore();
    },
  };
}

async function encode(ffmpeg, canvas, painter, config, output, audio) {
  const frames = frameCount(config.durationSec, config.fps), duration = frames / config.fps;
  const temporaryDirectory = await mkdtemp(join(dirname(output), '.sketch-motion-'));
  const temporary = join(temporaryDirectory, 'video.mp4');
  const args = ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${config.width}x${config.height}`, '-r', String(config.fps), '-i', 'pipe:0'];
  if (audio) args.push('-i', audio, '-map', '0:v:0', '-map', '1:a:0', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k'); else args.push('-an');
  args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-frames:v', String(frames), '-t', String(duration), '-movflags', '+faststart', temporary);
  const child = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let errors = ''; child.stderr.on('data', (data) => { errors += data; }); child.stdin.on('error', () => {});
  const closed = once(child, 'close');
  try {
    for (let n = 0; n < frames; n++) { painter.frame(n / config.fps); if (!child.stdin.write(canvas.data())) await once(child.stdin, 'drain'); }
    child.stdin.end(); const [code] = await closed;
    if (code !== 0) fail(`FFmpeg encode failed: ${errors}`);
    const verified = decodeProgress(ffmpeg, temporary);
    if (verified.frames !== frames) fail(`Full decode found ${verified.frames} frames; expected ${frames}.`);
    await rename(temporary, output);
    await rm(temporaryDirectory, { recursive: true, force: true });
    return { frames, duration, fullDecodeVerified: true };
  } catch (error) { child.kill(); await rm(temporaryDirectory, { recursive: true, force: true }); throw error; }
}

export async function main(argv = process.argv.slice(2)) {
  const opt = options(argv);
  if (opt.help) {
    console.log('node scripts/render.mjs --input examples/demo.json --out output/demo.mp4 [--stills] [--audio narration.wav] [--font path.ttf] [--ffmpeg /path/to/ffmpeg]\nDefault: PNG previews + silent MP4 + full decode verification. --stills: PNGs and manifest only, no FFmpeg needed. All cue times are absolute seconds.');
    return;
  }
  if (!opt.input || !opt.out) fail('Provide --input config.json and --out output/demo.mp4. Use --help for usage.');
  if (extname(opt.out).toLowerCase() !== '.mp4') fail('--out must end in .mp4 (also for stills-only mode).');
  const input = resolve(opt.input), output = resolve(opt.out), font = resolve(opt.font ?? DEFAULT_FONT), audio = opt.audio ? resolve(opt.audio) : null;
  const config = validateInput(JSON.parse(await readFile(input, 'utf8')));
  try { await access(font); } catch { fail(`Font not found: ${font}. Restore assets/fonts/XiaolaiSC-Regular.ttf or pass --font /path/to/font.ttf.`); }
  if (audio) await access(audio);
  const directory = dirname(output), stem = basename(output, extname(output));
  const previews = config.scenes.map((_, index) => join(directory, `${stem}-scene-${String(index + 1).padStart(2, '0')}.png`));
  const manifestPath = join(directory, `${stem}-manifest.json`);
  await protectInputs([output, ...previews, manifestPath], [input, font, ...(audio ? [audio] : [])]);
  let ffmpeg, audioDuration;
  if (!opt.stills) {
    ffmpeg = opt.ffmpeg ?? process.env.FFMPEG_PATH ?? 'ffmpeg'; checkFFmpeg(ffmpeg);
    if (audio) { audioDuration = decodeProgress(ffmpeg, audio, true).duration; if (!Number.isFinite(audioDuration) || audioDuration <= 0) fail('Could not determine a valid decoded audio duration.'); assertAudioDuration(audioDuration, config.durationSec, config.fps); }
  }
  let library;
  try { const imported = await import('@napi-rs/canvas'); library = imported.default ?? imported; } catch { fail('Missing @napi-rs/canvas. Run npm ci in the repository before rendering.'); }
  if (!library.GlobalFonts.registerFromPath(font, FAMILY)) fail(`Could not load font: ${font}. Use a valid TTF or OTF file.`);
  const canvas = library.createCanvas(config.width, config.height), painter = makePainter(canvas, config);
  await mkdir(directory, { recursive: true });
  for (const [index, scene] of painter.layouts.entries()) {
    const cues = scene.type === 'sequence' ? scene.nodes : scene.type === 'branch' ? scene.targets : [scene.output];
    const latest = Math.max(...cues.map((node) => node.at));
    const time = Math.max(scene.start, Math.min(scene.end - 0.18, latest + 0.6));
    painter.frame(time); await writeFile(previews[index], await canvas.encode('png'));
  }
  const video = opt.stills ? null : await encode(ffmpeg, canvas, painter, config, output, audio);
  const manifest = { input: basename(input), output: video ? basename(output) : null, mode: opt.stills ? 'stills' : 'video', width: config.width, height: config.height, fps: config.fps, requestedDurationSec: config.durationSec, frames: frameCount(config.durationSec, config.fps), encodedDurationSec: frameCount(config.durationSec, config.fps) / config.fps, font: basename(font), audio: !opt.stills && audio ? { file: basename(audio), durationSec: audioDuration } : null, previews: previews.map((path) => basename(path)), fullDecodeVerified: video?.fullDecodeVerified ?? false };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify(manifest, null, 2));
  return manifest;
}

if (process.argv[1] && await canonical(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`Error: ${error.message}`); process.exitCode = 1; });
}
