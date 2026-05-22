const statusLabel = document.querySelector('[data-status]');
const modelSelect = document.querySelector('[data-model-select]');
const micButton = document.querySelector('[data-mic-button]');
const transcript = document.querySelector('[data-transcript]');
const errorBox = document.querySelector('[data-error]');
const audioPlayer = document.querySelector('[data-audio]');

const state = {
  mode: 'idle',
  mediaStream: null,
  audioContext: null,
  source: null,
  processor: null,
  sequence: 0,
  activeUserBubble: null,
  activeAssistantBubble: null,
  updateUnsubscribe: null,
  sendChain: Promise.resolve(),
};

function setStatus(mode, detail = '') {
  state.mode = mode;
  document.body.dataset.mode = mode;
  statusLabel.textContent = detail || mode;
  micButton.setAttribute('aria-pressed', String(mode === 'listening'));
  micButton.disabled = mode === 'thinking' || mode === 'speaking';
}

function showError(error) {
  errorBox.textContent = error?.message || String(error);
  errorBox.hidden = false;
  setStatus('error');
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function appendBubble(role, text = '') {
  const item = document.createElement('article');
  item.className = `turn ${role}`;

  const label = document.createElement('span');
  label.className = 'turn-label';
  label.textContent = role === 'user' ? 'You' : 'Assistant';

  const content = document.createElement('p');
  content.textContent = text || '...';

  item.append(label, content);
  transcript.append(item);
  transcript.scrollTop = transcript.scrollHeight;
  return content;
}

function setBubbleText(bubble, text) {
  if (!bubble) return;
  bubble.textContent = text?.trim() || '...';
  transcript.scrollTop = transcript.scrollHeight;
}

function floatToPcm16(float32) {
  const pcm = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const value = Math.max(-1, Math.min(1, float32[i]));
    pcm[i] = value < 0 ? value * 0x8000 : value * 0x7fff;
  }
  return pcm;
}

function downsampleTo16k(input, inputSampleRate) {
  if (inputSampleRate === 16000) return input;

  const ratio = inputSampleRate / 16000;
  const outputLength = Math.floor(input.length / ratio);
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), input.length);
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += input[j];
    output[i] = sum / Math.max(1, end - start);
  }

  return output;
}

function enqueueAudioSend(arrayBuffer) {
  state.sendChain = state.sendChain
    .then(() => window.voiceAssistant.sendAudio(arrayBuffer))
    .catch((error) => {
      stopCapture();
      showError(error);
    });
}

async function startCapture() {
  clearError();
  audioPlayer.removeAttribute('src');

  state.activeUserBubble = appendBubble('user');
  state.activeAssistantBubble = null;

  const selectedModel = modelSelect.value;
  await window.voiceAssistant.startTurn(selectedModel);

  state.mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });

  state.audioContext = new AudioContext();
  state.source = state.audioContext.createMediaStreamSource(state.mediaStream);
  state.processor = state.audioContext.createScriptProcessor(4096, 1, 1);

  state.processor.onaudioprocess = (event) => {
    if (state.mode !== 'listening') return;

    const input = event.inputBuffer.getChannelData(0);
    const downsampled = downsampleTo16k(input, state.audioContext.sampleRate);
    const pcm = floatToPcm16(downsampled);
    enqueueAudioSend(pcm.buffer.slice(0));
  };

  state.source.connect(state.processor);
  state.processor.connect(state.audioContext.destination);
  setStatus('listening', 'listening');
}

function stopCapture() {
  state.processor?.disconnect();
  state.source?.disconnect();
  state.mediaStream?.getTracks().forEach((track) => track.stop());

  if (state.audioContext?.state !== 'closed') {
    state.audioContext?.close();
  }

  state.mediaStream = null;
  state.audioContext = null;
  state.source = null;
  state.processor = null;
}

async function finishCapture() {
  stopCapture();
  setStatus('thinking', 'thinking');

  await state.sendChain;
  const result = await window.voiceAssistant.finishTurn();

  setBubbleText(state.activeUserBubble, result.inputTranscript || '(audio sent)');
  if (!state.activeAssistantBubble) {
    state.activeAssistantBubble = appendBubble('assistant', result.text);
  } else {
    setBubbleText(state.activeAssistantBubble, result.text);
  }

  if (result.audioBase64) {
    setStatus('speaking', 'speaking');
    audioPlayer.src = `data:${result.audioMimeType};base64,${result.audioBase64}`;
    await audioPlayer.play();
  } else {
    setStatus('idle');
  }
}

async function toggleListening() {
  try {
    if (state.mode === 'listening') {
      await finishCapture();
      return;
    }

    if (state.mode === 'idle' || state.mode === 'error') {
      await startCapture();
    }
  } catch (error) {
    stopCapture();
    await window.voiceAssistant.cancelTurn();
    showError(error);
  }
}

function handleTurnUpdate(payload) {
  if (payload.type === 'input-transcript') {
    setBubbleText(state.activeUserBubble, payload.text);
  }

  if (payload.type === 'assistant-text') {
    if (!state.activeAssistantBubble) {
      state.activeAssistantBubble = appendBubble('assistant', payload.text);
    } else {
      setBubbleText(state.activeAssistantBubble, payload.text);
    }
  }

  if (payload.type === 'error') {
    showError(payload.error);
  }
}

async function init() {
  const { models, defaultModel } = await window.voiceAssistant.listModels();
  modelSelect.replaceChildren(
    ...models.map((model) => {
      const option = document.createElement('option');
      option.value = model;
      option.textContent = model;
      option.selected = model === defaultModel;
      return option;
    })
  );

  state.updateUnsubscribe = window.voiceAssistant.onTurnUpdate(handleTurnUpdate);
  micButton.addEventListener('click', toggleListening);
  audioPlayer.addEventListener('ended', () => setStatus('idle'));
  audioPlayer.addEventListener('error', () => setStatus('idle'));
  setStatus('idle');
}

window.addEventListener('beforeunload', () => {
  state.updateUnsubscribe?.();
  stopCapture();
  window.voiceAssistant.cancelTurn();
});

init().catch(showError);
