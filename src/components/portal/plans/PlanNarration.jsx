import React, { useMemo } from 'react';
import NarrationControls from '../narration/NarrationControls';
import { planNarrationText } from '../../../lib/plans/planNarration';

export default function PlanNarration({ plan, projectLabel, workspace }) {
  const contentKey = useMemo(() => JSON.stringify([plan.title, plan.content]), [plan.title, plan.content]);
  return (
    <NarrationControls
      groupLabel="Narración del plan"
      contentKey={contentKey}
      scripts={[{ id: plan.id, label: 'Narrar plan', getText: () => planNarrationText(plan, { workspace, projectLabel }) }]}
    />
  );
}
