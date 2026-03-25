import { createProxyMiddleware } from 'http-proxy-middleware';

// setupProxy.js es un artefacto CRA — no lo usa Vite. Puerto fijo documentado en CLAUDE.md.
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://localhost:9998';

export default function (app) {
  app.use(
    '/api',
    createProxyMiddleware({
      target: BACKEND_URL,
      changeOrigin: true,
      pathRewrite: {
        '^/api': '/api'
      },
      onProxyReq: (_proxyReq, _req, _res) => {
        // Proxy request logging removed — use network devtools instead
      },
      onProxyRes: (_proxyRes, _req, _res) => {
        // Proxy response logging removed — use network devtools instead
      }
    })
  );
} 