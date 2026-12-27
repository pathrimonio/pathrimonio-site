import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFlow } from '../src/lib/flows/flowModel.js';
import { flowBrief, flowBriefText, flowNarrationText } from '../src/lib/flows/flowNarration.js';

const maps = {
  actors: new Map([['A1', { name: 'Dueño' }], ['A2', { name: 'Estratega' }]]),
  rules: new Map([['R1', { code: 'RN-001', name: 'Límite de rechazos', statement: 'Tras tres rechazos se edita a mano' }]]),
  interfaces: new Map([['I1', { title: 'Editor de marca' }]])
};

const flow = (overrides = {}) =>
  normalizeFlow({
    id: 'F1',
    code: 'FS-001',
    kind: 'software',
    name: 'Alta de marca',
    objective: 'Que el dueño apruebe su marca. Texto secundario que alarga el objetivo.',
    triggerEvent: 'El dueño entra a su cuenta',
    expectedOutcome: 'Marca aprobada',
    ownerActorId: 'A2',
    status: 'implemented',
    version: 2,
    steps: [
      { id: 'S1', type: 'start', label: 'Entra', next: [{ to: 'S2' }] },
      { id: 'S2', type: 'system', label: 'Propone la marca', actorId: 'A2', description: 'Paleta y tipografías', next: [{ to: 'S3', label: 'Continuar' }] },
      { id: 'S3', type: 'decision', label: '¿Aprueba?', actorId: 'A1', ruleIds: ['R1'], interfaceId: 'I1', next: [{ to: 'S5', label: 'Sí' }, { to: 'S4', label: 'No' }] },
      { id: 'S4', type: 'task', label: 'Pide cambios', actorId: 'A1', next: [{ to: 'S2' }] },
      { id: 'S5', type: 'end', label: 'Marca aprobada' }
    ],
    ...overrides
  });

test('el resumen da recorrido, participantes, decisiones, reglas y lo pendiente', () => {
  const brief = Object.fromEntries(flowBrief(flow(), maps).map((line) => [line.id, line.text]));
  assert.deepEqual(brief, {
    path: '5 pasos: 1 de personas, 1 automático y 1 decisión',
    people: 'Estratega y Dueño',
    decisions: '¿Aprueba?',
    rules: 'Límite de rechazos',
    review: 'Nada pendiente'
  });
});

test('el resumen hablado usa solo la primera frase del objetivo y recorta las listas largas', () => {
  const text = flowBriefText(flow(), maps);
  assert.match(text, /^Flujo de software: Alta de marca\nPara qué: Que el dueño apruebe su marca\.\nEmpieza cuando: El dueño entra a su cuenta\nTermina con: Marca aprobada\n/);
  const decisions = Array.from({ length: 5 }, (_, i) => ({ id: `D${i}`, type: 'decision', label: `Duda ${i + 1}` }));
  assert.match(flowBriefText(flow({ steps: decisions }), maps), /Se decide: Duda 1, Duda 2, Duda 3 y 2 más/);
  const long = flowBriefText(flow({ objective: 'palabra '.repeat(80) }), maps).split('\n')[1];
  assert.ok(long.length < 240 && long.endsWith('palabra…'));
});

test('la frase de relleno de Formalia no se lee como objetivo', () => {
  assert.doesNotMatch(flowBriefText(flow({ objective: 'Proceso de Ventas mapeado en Formalia.' }), maps), /Para qué|Formalia/);
});

test('lo pendiente empieza por lo más importante', () => {
  const steps = [
    { id: 'S1', type: 'start', label: 'Inicio', next: [{ to: 'S2' }] },
    { id: 'S2', type: 'task', label: 'Cobrar', next: [] }
  ];
  const review = flowBrief(flow({ steps }), maps).find((line) => line.id === 'review').text;
  assert.match(review, /^\d puntos\. El más importante: Falta al menos un paso de Fin\./);
});

test('el guion completo recorre los pasos y explica ramas y saltos', () => {
  const text = flowNarrationText(flow(), maps);
  assert.match(text, /Paso 2, Sistema: Propone la marca\nResponsable: Estratega\nPaleta y tipografías\nPaso 3/);
  assert.match(text, /Pantalla: Editor de marca\nRegla: Límite de rechazos: Tras tres rechazos se edita a mano\n/);
  assert.match(text, /Si es «Sí»: sigue el paso 5, Marca aprobada\nSi es «No»: sigue el paso 4, Pide cambios/);
  assert.match(text, /Paso 4, Tarea: Pide cambios\nResponsable: Dueño\nDespués sigue el paso 2, Propone la marca/);
  assert.match(text, /Paso 5, Fin: Marca aprobada\nFin del proceso$/);
});

test('un paso automático con dos salidas también explica sus ramas', () => {
  const steps = [
    { id: 'S1', type: 'system', label: 'Validar', next: [{ to: 'S2', label: 'Aprobado' }, { to: 'S9', label: '' }] },
    { id: 'S2', type: 'end', label: 'Publicado' }
  ];
  const text = flowNarrationText(flow({ steps }), {});
  assert.match(text, /Si es «Aprobado»: sigue el paso 2, Publicado\nOtra salida, sin nombre: sigue un paso que ya no existe/);
  assert.match(flowBriefText(flow({ steps }), {}), /Participan: el sistema/);
  assert.doesNotThrow(() => flowNarrationText(normalizeFlow({})));
});
