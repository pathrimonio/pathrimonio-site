// Esquema encadenable: cualquier método devuelve otro esquema. Solo sirve para registrar herramientas.
const chain = () =>
  new Proxy(function schema() {}, {
    get: (_target, prop) => (prop === 'then' ? undefined : () => chain()),
    apply: () => chain()
  });
export const z = new Proxy({}, { get: () => () => chain() });
export default { z };
