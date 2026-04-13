// Edge function simplificada para AI Gateway
// Uso directo de OpenRouter API key (sin secrets por ahora)

const OPENROUTER_API_KEY = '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';

export default function (request, env, ctx) {
  const url = new URL(request.url);
  
  if (url.pathname === '/ai/chat' && request.method === 'POST') {
    return handleChat(request);
  }
  
  if (url.pathname === '/ai/models' && request.method === 'GET') {
    return listModels();
  }
  
  if (url.pathname === '/health') {
    return jsonResponse({ 
      status: 'ok', 
      timestamp: new Date().toISOString()
    });
  }
  
  return new Response('Not Found', { status: 404 });
}

async function handleChat(request) {
  try {
    const body = await request.json();
    const { messages, model = 'openai/gpt-4o-mini', temperature = 0.7 } = body;
    
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://insforge.dev',
        'X-Title': 'DobackSoft AI'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: 2000
      })
    });
    
    const data = await response.json();
    return jsonResponse(data);
    
  } catch (error) {
    return jsonResponse({ error: error.message }, 500);
  }
}

async function listModels() {
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: {
        'Authorization': `Bearer ${OPENROUTER_API_KEY}`
      }
    });
    
    const data = await response.json();
    return jsonResponse(data);
    
  } catch (error) {
    return jsonResponse({ error: error.message }, 500);
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}