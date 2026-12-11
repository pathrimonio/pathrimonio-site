// Hook de módulos solo para pruebas: si una dependencia de npm no está instalada (por ejemplo en CI
// sin `npm install`), la reemplaza por un stub para poder importar el servidor MCP y su registro.
const STUBBED = new Set(['zod', 'plantuml-encoder', 'playwright-core', 'typescript', '@supabase/supabase-js']);

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND' && STUBBED.has(specifier)) {
      return { url: new URL(`./stubs/${specifier.replace(/[@/]/g, '_')}.mjs`, import.meta.url).href, shortCircuit: true };
    }
    throw error;
  }
}
