import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_POINTS, emptyPlanContent } from '../src/lib/plans/planModel.js';
import { planNarrationText } from '../src/lib/plans/planNarration.js';
import { splitForSpeech, toSpeechText } from '../src/lib/pathcom/narration.js';

const completePlan = () => ({
  id: 'PLAN-1',
  title: 'Avisos por correo',
  status: 'in_review',
  version: 2,
  content: {
    problem: { statement: 'Nadie se entera de los reclamos', affected: 'Administradores' },
    expected_result: { statement: 'Un aviso por reclamo', measure: 'Correos enviados' },
    scope: { includes: 'Reclamos nuevos', excludes: 'Mensajes de texto' },
    context: { storyIds: ['HU-1'], interfaceIds: [], dataModelIds: ['DM-9'], flowIds: [], ruleIds: [], notes: '' },
    acceptance_criteria: ['El correo llega en un minuto', '  '],
    technical_decision: { chosen: 'Una cola', discarded: 'Envío directo', reason: 'Reintentos' },
    risks: { level: 'critico', summary: 'Correos repetidos' },
    data_security: { detail: 'Usa la tabla agent_tasks', not_applicable: false },
    tests: ['Envío de prueba'],
    release: { deploy: 'Publicar en Vercel', rollback: 'Volver a la versión anterior' },
    open_questions: [{ question: '¿Quién recibe el aviso?', answer: 'Los administradores' }]
  }
});

test('la narración recorre los once puntos en orden, con el estado al inicio', () => {
  const text = planNarrationText(completePlan(), {
    projectLabel: 'Portal',
    workspace: { stories: [{ id: 'HU-1', title: 'Recibir avisos' }] }
  });
  assert.match(text, /^Plan: Avisos por correo\nProyecto: Portal\nEstado: En revisión, versión 2\nPunto 1, Problema\n/);
  const positions = PLAN_POINTS.map((point, i) => text.indexOf(`Punto ${i + 1}, ${point.label}`));
  assert.ok(positions.every((p, i) => p > (i ? positions[i - 1] : 0)));
  assert.match(text, /Historias: HU-1: Recibir avisos\nTablas: DM-9/);
  assert.match(text, /Nivel de riesgo: crítico/);
  assert.match(text, /Pregunta: ¿Quién recibe el aviso\?\nRespuesta: Los administradores\nFin del plan$/);
  assert.doesNotMatch(text, /Falta/);
});

test('un plan incompleto dice qué falta, y no lee campos vacíos', () => {
  const text = planNarrationText({ title: 'Nuevo', status: 'draft', version: 1, content: emptyPlanContent(), review_note: 'Explica el problema' });
  assert.match(text, /Devuelto con esta nota: Explica el problema/);
  assert.match(text, /Falta completar 10 puntos: Problema,/);
  assert.match(text, /Punto 1, Problema\nFalta: qué problema se resuelve y a quién afecta\n/);
  assert.match(text, /Sin preguntas abiertas/);
  assert.doesNotThrow(() => planNarrationText({ title: 'Sin contenido', status: 'draft', content: null }));
  assert.equal(planNarrationText(null), '');
});

test('un plan largo se lee entero, sin el recorte de las respuestas de Pathcom', () => {
  const plan = completePlan();
  plan.content.tests = Array.from({ length: 120 }, (_, i) => `Comprobar el caso número ${i + 1} de la lista`);
  const text = planNarrationText(plan);
  const spoken = toSpeechText(text, Infinity);
  assert.ok(spoken.length > 2400);
  assert.match(spoken, /caso número 120.*Fin del plan\.$/);
  assert.match(toSpeechText(text), /El resto está en pantalla\.$/);
  assert.ok(splitForSpeech(spoken).every((chunk) => chunk.length <= 220));
});

test('los nombres técnicos con guion bajo se leen como palabras separadas', () => {
  assert.equal(toSpeechText('Usa agent_tasks y _cursiva_'), 'Usa agent tasks y cursiva.');
});
