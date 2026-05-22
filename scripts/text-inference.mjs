import { GoogleGenAI } from '@google/genai';
import { arg, getApiKey, ms, positional } from './env.mjs';

const model = arg('model', 'gemini-3-flash-preview');
const prompt = positional(
  'In two concise bullets, suggest what a meeting copilot should listen for during a tense product planning call.'
);

const ai = new GoogleGenAI({ apiKey: getApiKey() });

console.log(`Model: ${model}`);
console.log(`Prompt: ${prompt}`);

const startedAt = Date.now();
const response = await ai.models.generateContent({
  model,
  contents: prompt,
});

console.log(`Latency: ${ms(startedAt)}`);
console.log('\nResponse:\n');
console.log(response.text);
