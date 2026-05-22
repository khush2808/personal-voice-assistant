import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { GoogleGenAI, Modality } from '@google/genai';
import wavefile from 'wavefile';
import { arg, getApiKey, ms, pcm16WavBuffer } from './env.mjs';

const { WaveFile } = wavefile;
const model = arg('model', 'gemini-3.1-flash-live-preview');
const file = arg('file', 'samples/meeting-line.wav');
const out = arg('out', 'output/live-audio-response.wav');

const wav = new WaveFile(await readFile(file));
wav.toSampleRate(16000);
wav.toBitDepth('16');

const ai = new GoogleGenAI({ apiKey: getApiKey() });
const startedAt = Date.now();
const queue = [];
let closedReason = '';

function waitMessage(timeoutMs = 20000) {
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
console.log(`Audio: ${file}`);

const session = await ai.live.connect({
  model,
  config: {
    responseModalities: [Modality.AUDIO],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: {
      automaticActivityDetection: { disabled: true },
    },
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
    systemInstruction:
      'You are a realtime meeting copilot. Transcribe briefly, detect sentiment, and suggest one useful reply.',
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

session.sendRealtimeInput({ activityStart: {} });
session.sendRealtimeInput({
  audio: {
    data: Buffer.from(wav.data.samples).toString('base64'),
    mimeType: 'audio/pcm;rate=16000',
  },
});
session.sendRealtimeInput({ activityEnd: {} });

let text = '';
let transcript = '';
const audioChunks = [];
while (true) {
  const message = await waitMessage();
  if (message.serverContent?.inputTranscription?.text) {
    transcript += message.serverContent.inputTranscription.text;
  }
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
if (transcript.trim()) {
  console.log('\nInput transcript:\n');
  console.log(transcript.trim());
}
console.log('\nResponse:\n');
console.log(text.trim());
