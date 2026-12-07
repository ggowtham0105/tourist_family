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

// Set default CrewAI automation credentials
process.env.WEBHOOK_URL = process.env.WEBHOOK_URL || 'https://namma-tn-guide-tourist-guide-generator-v1-1-10ae4218.crewai.com';
process.env.BEARER_TOKEN = process.env.BEARER_TOKEN || '73e786169942';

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

  // 3. Rewrites: /guide/:district/:id -> index.html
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
