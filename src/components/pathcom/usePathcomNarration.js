import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isSpanishVoice,
  pickVoice,
  readNarrationSettings,
  splitForSpeech,
  toSpeechText,
  writeNarrationSettings
} from '../../lib/pathcom/narration';

const getSynth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

export default function usePathcomNarration(messages = []) {
  const synth = getSynth();
  const [settings, setSettings] = useState(readNarrationSettings);
  const [voices, setVoices] = useState([]);
  const [speakingId, setSpeakingId] = useState(null);
  const runRef = useRef(0);
  // Solo se narra la respuesta a un mensaje enviado en esta visita: el historial llega en lote
  // (asíncrono, con mensajes del usuario incluidos) y no debe leerse en voz alta al abrir el chat.
  const seenIdsRef = useRef(new Set());
  const awaitingReplyRef = useRef(false);

  useEffect(() => {
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, [synth]);

  const stop = useCallback(() => {
    runRef.current += 1;
    synth?.cancel();
    setSpeakingId(null);
  }, [synth]);

  useEffect(() => stop, [stop]);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeNarrationSettings(next);
      return next;
    });
  }, []);

  const speak = useCallback(
    (id, text) => {
      if (!synth) return;
      stop();
      const chunks = splitForSpeech(toSpeechText(text));
      if (!chunks.length) return;
      const run = runRef.current;
      const voice = pickVoice(voices, settings.voiceURI);
      setSpeakingId(id);
      chunks.forEach((chunk, index) => {
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = voice?.lang || 'es-419';
        if (voice) utterance.voice = voice;
        utterance.rate = settings.rate;
        if (index === chunks.length - 1) {
          utterance.onend = () => run === runRef.current && setSpeakingId(null);
        }
        utterance.onerror = () => run === runRef.current && setSpeakingId(null);
        synth.speak(utterance);
      });
    },
    [synth, voices, settings.voiceURI, settings.rate, stop]
  );

  const toggle = useCallback((id, text) => (speakingId === id ? stop() : speak(id, text)), [speakingId, speak, stop]);

  useEffect(() => {
    const fresh = messages.filter((m) => !seenIdsRef.current.has(m.id));
    if (!fresh.length) return;
    fresh.forEach((m) => seenIdsRef.current.add(m.id));
    if (fresh.length === 1 && fresh[0].sender === 'user') {
      awaitingReplyRef.current = true;
      return;
    }
    const reply = fresh.every((m) => m.sender !== 'user') ? fresh[fresh.length - 1] : null;
    const wasAwaiting = awaitingReplyRef.current;
    awaitingReplyRef.current = false;
    if (wasAwaiting && reply?.content && settings.autoplay) speak(reply.id, reply.content);
  }, [messages, settings.autoplay, speak]);

  return {
    supported: Boolean(synth),
    settings,
    updateSettings,
    voices: voices.filter(isSpanishVoice),
    activeVoice: pickVoice(voices, settings.voiceURI),
    speakingId,
    toggle,
    stop
  };
}
