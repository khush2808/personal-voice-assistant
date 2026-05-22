import { GoogleGenAI, Modality } from '@google/genai';
import { mkdir, writeFile } from 'node:fs/promises';
import { arg, getApiKey, ms, pcm16WavBuffer, positional } from './env.mjs';

const model = arg('model', 'gemini-3.1-flash-live-preview');
const out = arg('out', 'output/live-text-response.wav');
const prompt = positional(
  'A customer says: "I am worried this plan is slipping." Suggest one calm, professional reply.'
);

const ai = new GoogleGenAI({ apiKey: getApiKey() });
const startedAt = Date.now();
const queue = [];
let closedReason = '';

function waitMessage(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const tick = () => {
      const message = queue.shift();
      if (message) return resolve(message);
      if (closedReason) return reject(new Error(`Live session closed: ${closedReason}`));
      if (Date.now() > deadline) return reject(new Error('Timed out waiting for Live API response'));
      setTimeout(tick, 50);
    };
    tick();
  });
}

console.log(`Live model: ${model}`);
const session = await ai.live.connect({
  model,
  config: {
    responseModalities: [Modality.AUDIO],
    outputAudioTranscription: {},
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
    thinkingConfig: { thinkingLevel: 'minimal' },
  },
  callbacks: {
    onmessage: (message) => queue.push(message),
    onerror: (error) => console.error('Live error:', error.message),
    onclose: (event) => {
      closedReason = event.reason || 'closed';
    },
  },
});

session.sendRealtimeInput({ text: prompt });

let text = '';
const audioChunks = [];
while (true) {
  const message = await waitMessage();
  if (message.serverContent?.outputTranscription?.text) {
    text += message.serverContent.outputTranscription.text;
  }
  const parts = message.serverContent?.modelTurn?.parts || [];
  for (const part of parts) {
    if (part.text) text += part.text;
    if (part.inlineData?.data) audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
  }
  if (message.serverContent?.turnComplete) break;
}

session.close();
await mkdir(new URL('../output/', import.meta.url), { recursive: true });
if (audioChunks.length) {
  await writeFile(out, pcm16WavBuffer(Buffer.concat(audioChunks)));
}
console.log(`Latency: ${ms(startedAt)}`);
if (audioChunks.length) console.log(`Audio: ${out}`);
console.log('\nResponse:\n');
console.log(text.trim());
