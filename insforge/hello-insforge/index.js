// Health check endpoint for InsForge labs mirror
export default function (request, env, ctx) {
  return new Response(JSON.stringify({
    status: 'ok',
    service: 'insforge-labs-mirror',
    timestamp: new Date().toISOString(),
    version: '0.1.0'
  }), {
    headers: { 'Content-Type': 'application/json' }
  });
};