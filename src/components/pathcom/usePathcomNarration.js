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

const EMPTY_QUEUE = { id: null, chunks: [], next: 0, utterances: [] };
const NO_MESSAGES = [];

export default function usePathcomNarration(messages = NO_MESSAGES) {
  const synth = getSynth();
  const [settings, setSettings] = useState(readNarrationSettings);
  const [voices, setVoices] = useState([]);
  const [speakingId, setSpeakingId] = useState(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);
  const runRef = useRef(0);
  const queueRef = useRef(EMPTY_QUEUE);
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
    // La voz del navegador es una sola: cancelar sin estar narrando cortaría la lectura de otra parte del portal.
    if (queueRef.current.id) synth?.cancel();
    queueRef.current = EMPTY_QUEUE;
    setSpeakingId(null);
    setPaused(false);
  }, [synth]);

  useEffect(() => stop, [stop]);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeNarrationSettings(next);
      return next;
    });
  }, []);

  const finish = useCallback((run, error) => {
    if (run !== runRef.current) return;
    // Otra parte del portal que empieza a hablar corta esta lectura: eso no es un fallo.
    const broken = error && !['canceled', 'interrupted'].includes(error);
    runRef.current += 1;
    if (broken) {
      synth.cancel();
      setFailed(true);
    }
    queueRef.current = EMPTY_QUEUE;
    setSpeakingId(null);
  }, [synth]);

  const speakFrom = useCallback(
    (id, chunks, start) => {
      runRef.current += 1;
      synth.cancel();
      const run = runRef.current;
      const voice = pickVoice(voices, settings.voiceURI);
      setSpeakingId(id);
      setPaused(false);
      setFailed(false);
      setProgress(Math.round((start / chunks.length) * 100));
      const utterances = chunks.slice(start).map((chunk, offset) => {
        const index = start + offset;
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = voice?.lang || 'es-419';
        if (voice) utterance.voice = voice;
        utterance.rate = settings.rate;
        utterance.onend = () => {
          if (run !== runRef.current) return;
          queueRef.current.next = index + 1;
          setProgress(Math.round(((index + 1) / chunks.length) * 100));
          if (index === chunks.length - 1) finish(run);
        };
        utterance.onerror = (event) => finish(run, event.error || 'unknown');
        return utterance;
      });
      // Chrome descarta los enunciados sin referencia y entonces nunca avisa que terminaron.
      queueRef.current = { id, chunks, next: start, utterances };
      utterances.forEach((utterance) => synth.speak(utterance));
    },
    [synth, voices, settings.voiceURI, settings.rate, finish]
  );

  const speak = useCallback(
    (id, text, { maxChars } = {}) => {
      if (!synth) return;
      stop();
      const chunks = splitForSpeech(toSpeechText(text, maxChars));
      if (chunks.length) speakFrom(id, chunks, 0);
    },
    [synth, stop, speakFrom]
  );

  // speechSynthesis.pause() no se reanuda de forma fiable (Android la trata como cancelar, Chrome falla con voces
  // en línea): se corta la voz y al continuar se repite el fragmento que quedó a medias.
  const pause = useCallback(() => {
    if (!synth || !speakingId) return;
    runRef.current += 1;
    synth.cancel();
    setPaused(true);
  }, [synth, speakingId]);

  const resume = useCallback(() => {
    const { id, chunks, next } = queueRef.current;
    if (synth && chunks.length) speakFrom(id, chunks, next);
  }, [synth, speakFrom]);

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
    paused,
    progress,
    failed,
    speak,
    pause,
    resume,
    toggle,
    stop
  };
}
