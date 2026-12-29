import { PATHCOM_TOOL_REGISTRY } from './rbacPolicy.js';

const READ_OPERATION = /^(list|get|search|read|analyze|summarize|fetch)_/;

/** Una consulta que salió bien ya está contada en la respuesta: solo se muestran cambios, avisos y confirmaciones. */
export function visibleToolCards(executions = []) {
  return (Array.isArray(executions) ? executions : []).filter(
    (exec) => exec && !(exec.ok && !exec.pending_confirmation && !exec.data?.risk_assessment && READ_OPERATION.test(String(exec.operation || '')))
  );
}

export const toolCardLabel = (exec) => PATHCOM_TOOL_REGISTRY[exec?.tool_name]?.label || 'Acción de Pathcom';
