import { createProxyMiddleware } from 'http-proxy-middleware';

export default function (app) {
  app.use(
    '/api',
    createProxyMiddleware({
      target: 'http://localhost:9998',
      changeOrigin: true,
      pathRewrite: {
        '^/api': '/api'
      },
      onProxyReq: (proxyReq, req, _res) => {
        console.log('Proxy request:', {
          method: req.method,
          url: req.url,
          target: 'http://localhost:9998'
        });
      },
      onProxyRes: (proxyRes, req, _res) => {
        console.log('Proxy response:', {
          status: proxyRes.statusCode,
          url: req.url
        });
      }
    })
  );
} 