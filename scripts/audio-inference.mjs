import { readFile } from 'node:fs/promises';
import { GoogleGenAI } from '@google/genai';
import { arg, getApiKey, ms } from './env.mjs';

const model = arg('model', 'gemini-2.5-flash-lite');
const file = arg('file', 'samples/meeting-line.wav');
const task = arg(
  'task',
  'Transcribe this audio, summarize the intent, estimate sentiment, and suggest one polished answer the speaker could give next.'
);

const ai = new GoogleGenAI({ apiKey: getApiKey() });
const audio = await readFile(file);

console.log(`Model: ${model}`);
console.log(`Audio: ${file}`);

const startedAt = Date.now();
const response = await ai.models.generateContent({
  model,
  contents: [
    {
      role: 'user',
      parts: [
        { text: task },
        {
          inlineData: {
            mimeType: 'audio/wav',
            data: audio.toString('base64'),
          },
        },
      ],
    },
  ],
});

console.log(`Latency: ${ms(startedAt)}`);
console.log('\nResponse:\n');
console.log(response.text);
