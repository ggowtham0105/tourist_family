/**
 * Local development server mimicking Vercel's rewrites & serverless functions.
 * Run: node dev_server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const generateHandler = require('./api/generate');
const guideHandler = require('./api/guide');

const PORT = process.env.PORT || 3000;

// Load .env file into process.env if present (without overriding existing env vars)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const rawEnv = fs.readFileSync(envPath, 'utf8');
  for (const line of rawEnv.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Helper to emulate Vercel req/res helpers
  const enhanceRes = (response) => {
    response.status = (code) => {
      response.statusCode = code;
      return response;
    };
    response.json = (data) => {
      response.setHeader('Content-Type', 'application/json; charset=UTF-8');
      response.end(JSON.stringify(data));
      return response;
    };
    return response;
  };

  const enhancedRes = enhanceRes(res);

  // 1. API: /api/generate
  if (pathname === '/api/generate') {
    let bodyData = '';
    req.on('data', chunk => { bodyData += chunk; });
    req.on('end', async () => {
      try {
        req.body = bodyData ? JSON.parse(bodyData) : {};
      } catch (e) {
        req.body = bodyData;
      }
      try {
        await generateHandler(req, enhancedRes);
      } catch (err) {
        console.error('API Error:', err);
        enhancedRes.status(500).json({ error: err.message });
      }
    });
    return;
  }

  // 2. API: /api/guide
  if (pathname === '/api/guide') {
    req.query = parsedUrl.query;
    try {
      await guideHandler(req, enhancedRes);
    } catch (err) {
      console.error('API Error:', err);
      enhancedRes.status(500).json({ error: err.message });
    }
    return;
  }

  // 3. Unknown /api/* routes return JSON 404 instead of falling through to index.html
  if (pathname.startsWith('/api/')) {
    enhancedRes.status(404).json({
      error: 'Not Found',
      message: `API endpoint "${pathname}" does not exist.`
    });
    return;
  }

  // 4. Rewrites: /guide/:district/:id -> index.html
  if (pathname.startsWith('/guide/')) {
    const indexPath = path.join(__dirname, 'index.html');
    fs.readFile(indexPath, (err, data) => {
      if (err) {
        res.writeHead(500);
        return res.end('Error loading index.html');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
      res.end(data);
    });
    return;
  }

  // 4. Static Files
  let filePath = path.join(__dirname, pathname === '/' ? 'index.html' : pathname);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(__dirname, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`Namma TN Guide local server running on http://localhost:${PORT}`);
});
