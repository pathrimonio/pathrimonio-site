import React, { useMemo } from 'react';
import NarrationBrief from '../narration/NarrationBrief';
import { planNarration } from '../../../lib/plans/planNarration';

export default function PlanNarration({ plan, projectLabel, workspace, verification }) {
  const narration = useMemo(
    () => planNarration(plan, { workspace, projectLabel, verification }),
    [plan, workspace, projectLabel, verification]
  );
  return <NarrationBrief narration={narration} groupLabel="Narración del plan" fullLabel="Narrar plan" />;
}
