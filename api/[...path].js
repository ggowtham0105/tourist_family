/**
 * Vercel Serverless Catch-All Proxy for YatraVerse AI FastAPI Backend.
 * Configure BACKEND_API_URL in Vercel Environment Variables (e.g. https://yatraverse-ai-api.onrender.com).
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
      message: 'Set BACKEND_API_URL in Vercel Project Settings -> Environment Variables to connect FastAPI.',
    });
  }

  try {
    const targetUrl = `${backendBase}${req.url}`;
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
