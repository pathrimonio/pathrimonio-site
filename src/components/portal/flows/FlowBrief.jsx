import React, { useMemo } from 'react';
import NarrationBrief from '../narration/NarrationBrief';
import { flowBrief, flowBriefText, flowNarrationText } from '../../../lib/flows/flowNarration';

export default function FlowBrief({ flow, maps }) {
  const narration = useMemo(
    () => ({ lines: flowBrief(flow, maps), briefText: flowBriefText(flow, maps), fullText: flowNarrationText(flow, maps) }),
    [flow, maps]
  );
  return <NarrationBrief narration={narration} groupLabel="Narración del proceso" />;
}
