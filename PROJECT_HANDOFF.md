# Project handoff

This file is meant for starting a new chat session without losing context.

## User goal

Explore fast Gemini voice/audio inference for two possible products:

- A meeting assistant that listens to conversations and suggests answers, tone improvements, grammar, sentiment/vibe checks, summaries, and action items.
- A general voice chat assistant for natural realtime conversation.

The user does not want the full app built yet. The immediate goal is to test inference with text and generated sound, then move toward a realtime voice/chat assistant if tests work.

## Current project

Project type:

- Node.js ESM project.
- Uses official Google SDK package `@google/genai`.
- API key is loaded from local `.env` as `GEMINI_API_KEY`.

Important: do not print the API key.

## What exists

```bash
package.json
README.md
PROJECT_HANDOFF.md
scripts/env.mjs
scripts/text-inference.mjs
scripts/make-test-audio.mjs
scripts/audio-inference.mjs
scripts/live-text.mjs
scripts/live-audio-file.mjs
samples/meeting-line.wav
output/live-text-response.wav
output/live-audio-response.wav
```

Generated and secret files are ignored by `.gitignore`.

## Commands that worked

```bash
npm install
npm run text
npm run make-audio
npm run audio
npm run live:text
npm run live:audio
```

Observed first-pass results:

- Text inference with `gemini-3-flash-preview`: worked, around 4.1 seconds.
- Generated audio with macOS `say`: worked.
- Audio inference with `gemini-2.5-flash-lite`: worked, around 7.1 seconds.
- Live text input to spoken response with `gemini-3.1-flash-live-preview`: worked, around 11.5 seconds.
- Live audio-file input to spoken response with `gemini-3.1-flash-live-preview`: worked, around 17.6 seconds.

## Current model defaults

- `scripts/text-inference.mjs`: `gemini-3-flash-preview`
- `scripts/audio-inference.mjs`: `gemini-2.5-flash-lite`
- `scripts/live-text.mjs`: `gemini-3.1-flash-live-preview`
- `scripts/live-audio-file.mjs`: `gemini-3.1-flash-live-preview`

## Native Audio model note

The user specifically asked about "Gemini 2.5 Flash Native Audio Dialog."

Current docs list the newer model code:

```text
gemini-2.5-flash-native-audio-preview-12-2025
```

Older docs/examples mention:

```text
gemini-2.5-flash-preview-native-audio-dialog
gemini-2.5-flash-exp-native-audio-thinking-dialog
gemini-live-2.5-flash-preview
gemini-2.5-flash-native-audio-preview-09-2025
```

Try this next:

```bash
npm run live:text -- --model=gemini-2.5-flash-native-audio-preview-12-2025
npm run live:audio -- --model=gemini-2.5-flash-native-audio-preview-12-2025
```

The Native Audio family is likely a better fit for natural spoken dialog, affective dialog, interruptions, and response style. It is less ideal when strict structured JSON output is required.

## Recommended next steps

1. A/B test Live models:

```bash
npm run live:text -- --model=gemini-3.1-flash-live-preview
npm run live:text -- --model=gemini-2.5-flash-native-audio-preview-12-2025
npm run live:audio -- --model=gemini-3.1-flash-live-preview
npm run live:audio -- --model=gemini-2.5-flash-native-audio-preview-12-2025
```

2. Add a microphone streaming script.

Use raw PCM chunks from the mic instead of generated WAV files. For Node, likely options are `node-record-lpcm16`, `mic`, or a small Electron/WebAudio capture path.

3. Add a structured meeting-state summarizer.

Every few seconds, summarize transcript into:

```json
{
  "topic": "",
  "sentiment": "",
  "tension": "",
  "objections": [],
  "actionItems": [],
  "suggestedReply": "",
  "toneAdvice": ""
}
```

4. Build a minimal UI only after model latency and output quality are understood.

Best first UI: Electron overlay or web app with mic button, transcript, vibe, and one suggested reply.

## Product guidance

For a meeting copilot, the most useful UI is not a chatbot. It is a compact suggestion surface:

- What are they asking?
- What is the mood?
- What should I say next?
- What did we decide?

Keep suggestions short. In real meetings, one calm sentence is more valuable than a full paragraph.

For a general voice assistant, prioritize:

- turn-taking
- interruption handling
- natural voice
- memory of recent context
- fast spoken response

For coaching use cases, prioritize:

- tone rewrite
- objection handling
- concise answer suggestions
- confidence/vibe read
- follow-up question suggestions

## Docs checked

- https://ai.google.dev/gemini-api/docs/live-api
- https://ai.google.dev/gemini-api/docs/live-api/capabilities
- https://ai.google.dev/gemini-api/docs/models
- https://ai.google.dev/gemini-api/docs/gemini-3
