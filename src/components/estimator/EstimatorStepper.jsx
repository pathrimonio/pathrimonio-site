import React from 'react';
import RouteLine from '../ui/RouteLine';

export const ESTIMATOR_STEPS = [
  { num: 1, title: 'Tu Negocio' },
  { num: 2, title: 'Roles y Equipo' },
  { num: 3, title: 'Canales y Clientes' },
  { num: 4, title: 'Modalidad y Envío' }
];

function stepState(num, activeStep) {
  if (num < activeStep) return 'done';
  if (num === activeStep) return 'active';
  return num === activeStep + 1 ? 'next' : 'todo';
}

export default function EstimatorStepper({ activeStep, onStepClick }) {
  const stops = ESTIMATOR_STEPS.map((step) => ({
    id: step.num,
    label: step.title,
    caption: `Paso ${step.num} de ${ESTIMATOR_STEPS.length}`,
    state: stepState(step.num, activeStep)
  }));

  return (
    <div className="mb-8">
      <RouteLine label="Pasos del cotizador" line="amber" stops={stops} onSelect={(stop) => onStepClick(stop.id)} />
    </div>
  );
}
