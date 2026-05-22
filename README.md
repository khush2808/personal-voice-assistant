# Personal Voice Assistant

Small Gemini playground for fast meeting-copilot experiments: text inference, generated speech as audio input, and Live API tests.

## What has been done

- Created a Node.js project for Gemini text, audio, and Live API experiments.
- Installed the official Google GenAI SDK: `@google/genai`.
- Added simple scripts for text inference, generated test audio, audio understanding, and Gemini Live API tests.
- Verified the scripts against a local API key.
- Added `.gitignore` so `.env`, `node_modules/`, generated output audio, and temporary audio files stay out of git.

## Setup

Create a local `.env` with a Gemini API key:

```bash
GEMINI_API_KEY=your-api-key
```

```bash
npm install
```

## Quick commands

```bash
npm run text
npm run text -- --model=gemini-2.5-flash-lite "Summarize this meeting concern..."

npm run make-audio
npm run make-audio -- "I need a softer way to disagree with this plan."

npm run audio
npm run audio -- --file=samples/meeting-line.wav

npm run live:text
npm run live:audio
```

The Live scripts request audio responses, save them in `output/`, and print transcripts when the API returns them.

## Scripts

- `scripts/text-inference.mjs`: sends a text prompt to a normal `generateContent` model.
- `scripts/make-test-audio.mjs`: uses macOS `say` and `afconvert` to make a 16 kHz mono WAV test file.
- `scripts/audio-inference.mjs`: sends a WAV file to Gemini for transcription, summary, sentiment, and suggested reply.
- `scripts/live-text.mjs`: sends text into the Live API and saves the model's spoken reply as `output/live-text-response.wav`.
- `scripts/live-audio-file.mjs`: sends a local WAV file into the Live API as raw PCM and saves the model's spoken reply as `output/live-audio-response.wav`.
- `scripts/env.mjs`: shared env/key helpers and PCM-to-WAV output helper.

## Verified results

- `npm run text`: passed with `gemini-3-flash-preview`, roughly 4.1 seconds in the first test.
- `npm run make-audio`: passed, created `samples/meeting-line.wav`.
- `npm run audio`: passed with `gemini-2.5-flash-lite`, roughly 7.1 seconds in the first test.
- `npm run live:text`: passed with `gemini-3.1-flash-live-preview`, saved `output/live-text-response.wav`.
- `npm run live:audio`: passed with `gemini-3.1-flash-live-preview`, printed input transcript and meeting-copilot-style answer, saved `output/live-audio-response.wav`.

## Models used here

- `gemini-3-flash-preview`: fast Gemini 3 text model used by `npm run text`.
- `gemini-2.5-flash-lite`: very fast and cheap multimodal model used by `npm run audio`; good for transcription-ish extraction, summarization, sentiment, and structured notes.
- `gemini-3.1-flash-live-preview`: realtime Live API model used by `npm run live:text` and `npm run live:audio`.

## Gemini 2.5 Flash Native Audio / Dialog

This is the model family you were asking about. In older docs and examples it appears as native audio dialog models such as:

- `gemini-2.5-flash-preview-native-audio-dialog`
- `gemini-2.5-flash-exp-native-audio-thinking-dialog`
- `gemini-live-2.5-flash-preview`

The current model page lists the newer Live model code:

- `gemini-2.5-flash-native-audio-preview-12-2025`
- older preview: `gemini-2.5-flash-native-audio-preview-09-2025`

What makes this family interesting:

- It is built for the Live API, not normal request/response `generateContent`.
- Inputs can be audio, video, and text.
- Outputs can be audio and text.
- It supports audio generation, Live API, function calling, search grounding, and thinking.
- It does not support structured outputs or caching.
- The listed token limits are around 131k input and 8k output for the current model page.
- This is the better direction for natural voice agents, affective dialog, conversational timing, interruptions, and spoken response style.

How I would use it next:

```bash
npm run live:text -- --model=gemini-2.5-flash-native-audio-preview-12-2025
npm run live:audio -- --model=gemini-2.5-flash-native-audio-preview-12-2025
```

This project currently defaults Live tests to `gemini-3.1-flash-live-preview`, because that worked cleanly in the first pass and is documented as a current Live API path. The 2.5 native audio preview model is worth A/B testing immediately for more natural spoken responses and dialog behavior.

## App ideas and suggested direction

### 1. Meeting copilot MVP

Start with a small desktop or web app that listens to microphone audio and shows three live panels:

- Transcript: what was just said.
- Meeting read: sentiment, tension, intent, blocker, decision, action item.
- Suggested response: one short, calm reply you can say next.

For the first MVP, do not try to make it fully autonomous. Make it a copilot that suggests, not interrupts.

Best stack:

- Electron if you want always-on desktop overlay behavior.
- Web app if you want the fastest prototype with browser microphone permissions.
- Use Live API for realtime audio turns.
- Use `gemini-2.5-flash-lite` or `gemini-3-flash-preview` in parallel for periodic structured summaries.

### 2. General voice chat assistant

This should be a more conversational version:

- Push-to-talk or always-listening mode.
- Spoken replies from Live API.
- Small memory panel of current topic and user preferences.
- Optional text chat fallback.

Use the Native Audio model family here because naturalness matters more than strict structured output.

### 3. Interview / sales / support coach

This is close to the meeting copilot but more opinionated:

- Detect tone: defensive, rushed, confident, confused, warm.
- Suggest wording: concise answer, softer disagreement, clarifying question, executive summary.
- Track questions asked and unanswered.
- Flag risky phrases before you say them.

This can start as a text overlay that updates every 5-10 seconds, which is simpler and less distracting than a constant stream.

## Architecture suggestion

Good first real app shape:

- Renderer captures mic audio.
- Main process or backend streams PCM to Live API.
- Live API returns transcript/audio response.
- A second summarizer loop every few seconds produces structured JSON-ish state:
  - current topic
  - sentiment
  - objections
  - action items
  - suggested reply
  - confidence
- UI shows only the latest high-signal suggestion.

Important product choice: keep latency low and output short. A meeting assistant that writes paragraphs during a tense conversation will feel unusable. The best version says one useful thing at the right time.

## Local/OSS TTS to try next

- macOS `say`: already installed, easiest for deterministic test audio.
- Piper: fast local neural TTS, lightweight, practical for app prototypes.
- Kokoro TTS: good quality for local experiments, popular for low-latency voice demos.
- Coqui TTS / XTTS: stronger voice cloning and multilingual options, heavier setup.
- eSpeak NG: tiny and reliable, robotic but useful for CI-style audio fixtures.

## Useful docs

- Live API overview: https://ai.google.dev/gemini-api/docs/live-api
- Live API capabilities: https://ai.google.dev/gemini-api/docs/live-api/capabilities
- Gemini models: https://ai.google.dev/gemini-api/docs/models
- Gemini 3 guide: https://ai.google.dev/gemini-api/docs/gemini-3
