import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();
let remoteRuntime = false;

export function runWithRequestContext(context, fn) {
  return storage.run(context, fn);
}

export function getRequestContext() {
  return storage.getStore() || null;
}

// En el servidor remoto las variables del despliegue incluyen la llave service_role del sitio:
// sin contexto de usuario, una herramienta no debe caer en esa llave.
export function markRemoteRuntime() {
  remoteRuntime = true;
}

export function isRemoteRuntime() {
  return remoteRuntime;
}
