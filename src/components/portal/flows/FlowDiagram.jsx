import React, { useEffect, useMemo, useState } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { STEP_TYPES } from '../../../lib/flows/flowModel';
import { computeFlowLayout } from '../../../lib/flows/flowLayout';
import { STEP_STYLE } from './flowUi';
import Icon from '../../ui/Icon';

const CHANGE_MARK = {
  added: { label: 'Nuevo', className: 'ring-2 ring-ok' },
  changed: { label: 'Cambia', className: 'ring-2 ring-info' },
  removed: { label: 'Se quita', className: 'ring-2 ring-error opacity-70' }
};

function StepNode({ data }) {
  const change = CHANGE_MARK[data.change];
  const style = STEP_STYLE[data.step.type];
  const isDecision = data.step.type === 'decision';
  return (
    <div
      className={`w-[210px] px-3 py-2 border-2 ${isDecision ? 'rounded-lg border-dashed' : 'rounded-xl'} ${style.className} ${
        data.selected ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container-lowest' : change?.className || ''
      } `}
    >
      <Handle type="target" position={Position.Top} className="!bg-outline-variant !w-2 !h-2 !border-0" />
      <div className="flex items-center gap-1.5">
        <Icon name={style.icon} className="text-[15px]" />
        <span className="font-space text-xs uppercase tracking-wider opacity-80">{STEP_TYPES[data.step.type].label}</span>
        {change && <span className="ml-auto rounded-full bg-ground px-1.5 text-xs font-semibold text-ink">{change.label}</span>}
        {data.issueCount > 0 && (
          <span className="ml-auto px-1 rounded bg-error/20 text-error font-mono text-xs" title="Problemas en este paso">
            {data.issueCount}
          </span>
        )}
      </div>
      <div className="font-inter text-xs font-semibold text-ink leading-snug mt-0.5 break-words">
        {data.step.label || 'Sin nombre'}
      </div>
      {(data.actorName || data.interfaceTitle || data.tableCount > 0 || data.ruleCount > 0) && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {data.actorName && <Chip icon="badge" text={data.actorName} />}
          {data.interfaceTitle && <Chip icon="devices" text={data.interfaceTitle} />}
          {data.tableCount > 0 && <Chip icon="database" text={String(data.tableCount)} />}
          {data.ruleCount > 0 && <Chip icon="gavel" text={String(data.ruleCount)} />}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} className="!bg-outline-variant !w-2 !h-2 !border-0" />
      <Handle id="loop-out" type="source" position={Position.Right} className="!opacity-0" />
      <Handle id="loop-in" type="target" position={Position.Right} style={{ top: '30%' }} className="!opacity-0" />
    </div>
  );
}

function Chip({ icon, text }) {
  return (
    <span className="inline-flex items-center gap-0.5 max-w-full px-1 py-0.5 rounded bg-ground text-xs text-on-surface-variant truncate">
      <Icon name={icon} className="text-xs" />
      <span className="truncate">{text}</span>
    </span>
  );
}

const NODE_TYPES = { step: StepNode };

function FlowDiagramInner({ flow, actorsById, interfacesById, issuesByStep, selectedStepId, onSelectStep, changesByStep = null }) {
  const [isClientMounted, setIsClientMounted] = useState(false);
  useEffect(() => setIsClientMounted(true), []);

  const { nodes, edges } = useMemo(() => {
    const positions = computeFlowLayout(flow);
    const stepIds = new Set(flow.steps.map((s) => s.id));
    return {
      nodes: flow.steps.map((step) => ({
        id: step.id,
        type: 'step',
        position: positions.get(step.id),
        draggable: false,
        data: {
          step,
          selected: step.id === selectedStepId,
          actorName: actorsById.get(step.actorId)?.name || null,
          interfaceTitle: interfacesById.get(step.interfaceId)?.title || null,
          tableCount: step.dataModelIds.length,
          ruleCount: step.ruleIds.length,
          issueCount: issuesByStep.get(step.id)?.length || 0,
          change: changesByStep?.get(step.id) || null
        }
      })),
      edges: flow.steps.flatMap((step) =>
        step.next
          .filter((edge) => stepIds.has(edge.to))
          .map((edge, index) => {
            // Un retorno (corrección, reintento) sube en el diagrama: se dibuja por el lateral para no taparse con la ida.
            const isLoop = positions.get(edge.to).y <= positions.get(step.id).y;
            const stroke = isLoop ? 'var(--warn)' : 'var(--muted)';
            return {
            id: `${step.id}->${edge.to}-${index}`,
            source: step.id,
            target: edge.to,
            ...(isLoop ? { sourceHandle: 'loop-out', targetHandle: 'loop-in', pathOptions: { offset: 40 } } : {}),
            label: edge.label || undefined,
            type: 'smoothstep',
            markerEnd: { type: MarkerType.ArrowClosed, color: stroke },
            style: { stroke, strokeWidth: 1.5, ...(isLoop ? { strokeDasharray: '5 4' } : {}) },
            labelStyle: { fill: 'var(--ink)', fontSize: 11, fontWeight: 600 },
            labelBgStyle: { fill: 'var(--raised)' },
            labelBgPadding: [6, 3],
            labelBgBorderRadius: 4
            };
          })
      )
    };
  }, [flow, actorsById, interfacesById, issuesByStep, selectedStepId, changesByStep]);

  if (!isClientMounted) {
    return (
      <div className="w-full h-full flex items-center justify-center text-xs font-space text-on-surface-variant">
        Cargando diagrama ({flow.steps.length} pasos)...
      </div>
    );
  }

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      onNodeClick={(_ev, node) => onSelectStep?.(node.id === selectedStepId ? null : node.id)}
      onPaneClick={() => onSelectStep?.(null)}
      nodesConnectable={false}
      fitView
      fitViewOptions={{ padding: 0.18 }}
      minZoom={0.2}
      maxZoom={1.5}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant="dots" gap={22} size={1.2} color="rgba(255,255,255,0.12)" />
      <Controls
        showInteractive={false}
        className="!bg-surface-container !border-outline-variant !rounded-xl overflow-hidden [&>button]:!bg-surface-container [&>button]:!text-ink [&>button]:!border-outline-variant"
      />
    </ReactFlow>
  );
}

export default function FlowDiagram(props) {
  return (
    <ReactFlowProvider key={props.flow.id}>
      <FlowDiagramInner {...props} />
    </ReactFlowProvider>
  );
}
