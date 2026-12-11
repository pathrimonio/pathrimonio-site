import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NARRATION_SETTINGS,
  pickVoice,
  readNarrationSettings,
  splitForSpeech,
  toSpeechText,
  writeNarrationSettings
} from '../src/lib/pathcom/narration.js';

test('la respuesta se lee sin markdown, viñetas, flechas ni símbolos sueltos', () => {
  const reply = [
    '**Riesgo CRÍTICO (100/100)** · no reversible',
    '• [Alto] 1 pantalla pierde su rol → Asigna otra pantalla primero',
    'Avance registrado: 75% en `Cierre de caja` 🚀',
    'Más info: https://pathrimonio.site/portal'
  ].join('\n');
  const spoken = toSpeechText(reply);
  assert.equal(
    spoken,
    'Riesgo CRÍTICO (100 sobre 100), no reversible. Riesgo Alto: 1 pantalla pierde su rol, Asigna otra pantalla primero. Avance registrado: 75 por ciento en Cierre de caja. Más info: enlace.'
  );
});

test('las respuestas muy largas se recortan y avisan que el resto está en pantalla', () => {
  const spoken = toSpeechText('Paso importante del plan. '.repeat(200));
  assert.ok(spoken.length < 2500);
  assert.match(spoken, /El resto está en pantalla\.$/);
});

test('la narración se parte por frases sin pasar el tope por fragmento', () => {
  const chunks = splitForSpeech('Primera frase corta. Segunda frase también corta. ' + 'palabra '.repeat(80), 120);
  assert.ok(chunks.length >= 3);
  assert.ok(chunks.every((c) => c.length <= 120));
  assert.equal(chunks[0], 'Primera frase corta. Segunda frase también corta.');
  assert.deepEqual(splitForSpeech(''), []);
  const afterLongSentence = splitForSpeech(`${'larga '.repeat(30)}fin. Siguiente frase.`, 60);
  assert.equal(afterLongSentence.at(-1), 'fin. Siguiente frase.');
});

test('se elige la voz guardada si existe; si no, la mejor voz natural en español latino', () => {
  const voices = [
    { voiceURI: 'en', name: 'Samantha', lang: 'en-US' },
    { voiceURI: 'es-es', name: 'Microsoft Helena', lang: 'es-ES' },
    { voiceURI: 'es-mx-natural', name: 'Microsoft Dalia Online (Natural)', lang: 'es-MX' },
    { voiceURI: 'es-mx', name: 'Microsoft Sabina', lang: 'es-MX' }
  ];
  assert.equal(pickVoice(voices).voiceURI, 'es-mx-natural');
  assert.equal(pickVoice(voices, 'es-es').voiceURI, 'es-es');
  assert.equal(pickVoice(voices, 'desinstalada').voiceURI, 'es-mx-natural');
  assert.equal(pickVoice([{ voiceURI: 'en', name: 'Samantha', lang: 'en-US' }]), null);
});

test('las preferencias se guardan y una velocidad inválida vuelve al valor por defecto', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(readNarrationSettings(storage), DEFAULT_NARRATION_SETTINGS);
  writeNarrationSettings({ autoplay: true, voiceURI: 'es-mx', rate: 1.15 }, storage);
  assert.deepEqual(readNarrationSettings(storage), { autoplay: true, voiceURI: 'es-mx', rate: 1.15 });
  writeNarrationSettings({ autoplay: true, voiceURI: null, rate: 9 }, storage);
  assert.equal(readNarrationSettings(storage).rate, 1);
});
