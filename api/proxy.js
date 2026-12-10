/**
 * Vercel Serverless Proxy for YatraVerse AI FastAPI Backend.
 * Set BACKEND_API_URL in Vercel Project Settings -> Environment Variables
 * (for example: https://yatraverse-ai-api.onrender.com).
 */

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-ID');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const backendBase = (process.env.BACKEND_API_URL || '').replace(/\/+$/, '');
  if (!backendBase) {
    return res.status(503).json({
      error: 'Backend API Unconfigured',
      message: 'Backend API URL is not configured on Vercel. Set BACKEND_API_URL in Vercel Environment Variables to your FastAPI service URL.',
    });
  }

  try {
    const reqUrl = new URL(req.url, 'http://localhost');
    const subPath = (reqUrl.searchParams.get('__path') || '').replace(/^\/+/, '');
    reqUrl.searchParams.delete('__path');
    const qs = reqUrl.searchParams.toString();
    const targetUrl = `${backendBase}/api/${subPath}${qs ? `?${qs}` : ''}`;

    const headers = {
      'Content-Type': req.headers['content-type'] || 'application/json',
    };
    if (req.headers.authorization) {
      headers['Authorization'] = req.headers.authorization;
    }

    const fetchOpts = {
      method: req.method,
      headers,
      signal: AbortSignal.timeout(28000),
    };
    if (!['GET', 'HEAD'].includes(req.method) && req.body !== undefined) {
      fetchOpts.body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    }

    const upstream = await fetch(targetUrl, fetchOpts);
    const contentType = upstream.headers.get('content-type') || 'application/json';
    res.setHeader('Content-Type', contentType);
    const bodyText = await upstream.text();
    return res.status(upstream.status).send(bodyText);
  } catch (err) {
    return res.status(502).json({
      error: 'Upstream Backend Unavailable',
      message: err.message || 'Failed to reach FastAPI backend.',
    });
  }
};
