/**
 * Declaración del módulo opcional 'openai'.
 * Si el paquete no está instalado, el servicio usa modo simulado.
 */
declare module 'openai' {
  const OpenAI: unknown;
  export default OpenAI;
}
