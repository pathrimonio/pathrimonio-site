import React, { useMemo } from 'react';
import NarrationBrief from '../narration/NarrationBrief';
import { flowBrief, flowBriefText, flowNarrationText } from '../../../lib/flows/flowNarration';

/** «Por revisar» solo se escucha: en pantalla ya está la lista completa justo debajo. */
export default function FlowBrief({ flow, maps }) {
  const narration = useMemo(
    () => ({ lines: flowBrief(flow, maps).filter((line) => line.id !== 'review'), briefText: flowBriefText(flow, maps), fullText: flowNarrationText(flow, maps) }),
    [flow, maps]
  );
  return <NarrationBrief narration={narration} groupLabel="Narración del proceso" />;
}
