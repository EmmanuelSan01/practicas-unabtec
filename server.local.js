import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as apiModule from './api/download.js';

const PORT = 3000;

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const server = http.createServer(async (req, res) => {
  const fullUrl = `http://${req.headers.host}${req.url}`;
  const url = new URL(fullUrl);

  // 1. Conectar el endpoint /api/download
  if (url.pathname === '/api/download') {
    const methodHandler = apiModule[req.method];

    // Caso A: Tu archivo usa export function GET(request) / POST(request) (Web API estándar)
    if (typeof methodHandler === 'function') {
      try {
        const buffers = [];
        for await (const chunk of req) buffers.push(chunk);
        const body = buffers.length > 0 ? Buffer.concat(buffers) : undefined;

        const webRequest = new Request(fullUrl, {
          method: req.method,
          headers: req.headers,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : body
        });

        const webResponse = await methodHandler(webRequest);

        res.statusCode = webResponse.status;
        webResponse.headers.forEach((value, key) => res.setHeader(key, value));

        const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
        return res.end(responseBuffer);
      } catch (err) {
        console.error('Error ejecutando api/download.js:', err);
        res.statusCode = 500;
        return res.end('Error interno en la función');
      }
    }

    // Caso B: Exportación nombrada diferente (ej. export function handler).
    // Solo aplica si el módulo no exporta manejadores por método HTTP,
    // para no invocar por error un manejador de otro método.
    const exportaMetodos = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].some((metodo) => typeof apiModule[metodo] === 'function');
    const fallbackHandler = exportaMetodos
      ? null
      : apiModule.handler || Object.values(apiModule).find(fn => typeof fn === 'function');
    if (fallbackHandler) {
      req.query = Object.fromEntries(url.searchParams);
      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (data) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(data));
      };
      return fallbackHandler(req, res);
    }

    res.statusCode = 405;
    return res.end(`Método ${req.method} no exportado en api/download.js`);
  }

  // 2. Servir archivos estáticos (index.html, css, js)
  let filePath = path.join(process.cwd(), url.pathname === '/' ? 'index.html' : url.pathname);
  const ext = path.extname(filePath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Archivo no encontrado');
  }
});

server.listen(PORT, () => {
  console.log(`Servidor local listo en http://localhost:${PORT}`);
});