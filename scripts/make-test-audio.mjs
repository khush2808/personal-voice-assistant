import { execFile } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { arg, positional } from './env.mjs';

const run = promisify(execFile);

const text = positional(
  'Quick meeting note. The launch date feels risky, but I think we can keep the tone calm and ask for one concrete blocker.'
);
const out = arg('out', 'samples/meeting-line.wav');
const tmp = `${out}.aiff`;

await mkdir(new URL('../samples/', import.meta.url), { recursive: true });

await run('say', ['-o', tmp, text]);
await run('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', tmp, out]);
await rm(tmp, { force: true });

console.log(`Wrote ${out}`);
console.log(`Sentence: ${text}`);
