import { GoogleGenAI, Modality } from '@google/genai';
import { pcm16WavBuffer } from '../scripts/env.mjs';

export const LIVE_MODELS = [
  'gemini-2.5-flash-native-audio-preview-12-2025',
  'gemini-3.1-flash-live-preview',
];

const DEFAULT_VOICE = 'Kore';
const RESPONSE_TIMEOUT_MS = 30000;

function waitForMessage({ queue, getClosedReason, timeoutMs = RESPONSE_TIMEOUT_MS }) {
  const deadline = Date.now() + timeoutMs;

  return new Promise((resolve, reject) => {
    const tick = () => {
      const message = queue.shift();
      if (message) {
        resolve(message);
        return;
      }

      const closedReason = getClosedReason();
      if (closedReason) {
        reject(new Error(`Live session closed: ${closedReason}`));
        return;
      }

      if (Date.now() > deadline) {
        reject(new Error('Timed out waiting for Live API response'));
        return;
      }

      setTimeout(tick, 40);
    };

    tick();
  });
}

function normalizeModel(model) {
  return LIVE_MODELS.includes(model) ? model : LIVE_MODELS[0];
}

export class GeminiLiveTurn {
  constructor({ apiKey, model, onUpdate }) {
    this.ai = new GoogleGenAI({ apiKey });
    this.model = normalizeModel(model);
    this.onUpdate = onUpdate;
    this.queue = [];
    this.closedReason = '';
    this.session = null;
    this.started = false;
  }

  async start() {
    if (this.session) return;

    this.session = await this.ai.live.connect({
      model: this.model,
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        realtimeInputConfig: {
          automaticActivityDetection: { disabled: true },
        },
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_VOICE } } },
        systemInstruction:
          'You are a concise, friendly desktop voice chat assistant. Answer naturally in a few spoken sentences unless the user asks for more detail.',
        thinkingConfig: { thinkingLevel: 'minimal' },
      },
      callbacks: {
        onmessage: (message) => this.queue.push(message),
        onerror: (error) => this.onUpdate?.({ type: 'error', error: error.message }),
        onclose: (event) => {
          this.closedReason = event.reason || 'closed';
        },
      },
    });
  }

  sendAudio(pcmBuffer) {
    if (!this.session) {
      throw new Error('Live session has not started');
    }

    if (!this.started) {
      this.session.sendRealtimeInput({ activityStart: {} });
      this.started = true;
    }

    if (!pcmBuffer?.length) return;

    this.session.sendRealtimeInput({
      audio: {
        data: Buffer.from(pcmBuffer).toString('base64'),
        mimeType: 'audio/pcm;rate=16000',
      },
    });
  }

  async finish() {
    if (!this.session) {
      throw new Error('Live session has not started');
    }

    if (this.started) {
      this.session.sendRealtimeInput({ activityEnd: {} });
    }

    let inputTranscript = '';
    let text = '';
    const audioChunks = [];

    while (true) {
      const message = await waitForMessage({
        queue: this.queue,
        getClosedReason: () => this.closedReason,
      });

      const inputText = message.serverContent?.inputTranscription?.text;
      if (inputText) {
        inputTranscript += inputText;
        this.onUpdate?.({ type: 'input-transcript', text: inputTranscript });
      }

      const outputText = message.serverContent?.outputTranscription?.text;
      if (outputText) {
        text += outputText;
        this.onUpdate?.({ type: 'assistant-text', text });
      }

      const parts = message.serverContent?.modelTurn?.parts || [];
      for (const part of parts) {
        if (part.text) {
          text += part.text;
          this.onUpdate?.({ type: 'assistant-text', text });
        }
        if (part.inlineData?.data) {
          audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
        }
      }

      if (message.serverContent?.turnComplete) break;
    }

    const audioPcm = Buffer.concat(audioChunks);
    const audioWav = audioPcm.length ? pcm16WavBuffer(audioPcm) : null;

    this.close();

    return {
      model: this.model,
      inputTranscript: inputTranscript.trim(),
      text: text.trim(),
      audioBase64: audioWav?.toString('base64') || '',
      audioMimeType: 'audio/wav',
    };
  }

  close() {
    if (this.session) {
      this.session.close();
      this.session = null;
    }
  }
}
