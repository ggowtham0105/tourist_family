/**
 * Vercel Serverless Function: GET /api/guide
 * Retrieves a saved tourist guide by id and district for shareable links.
 * Proxies to upstream data store if GUIDE_STORAGE_URL or WEBHOOK_URL is configured,
 * or retrieves bundled sample guides for demo/shareable testing.
 */

const fs = require('fs');
const path = require('path');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    return res.status(405).json({
      error: 'Method Not Allowed',
      message: 'Only GET requests are supported on this endpoint.'
    });
  }

  const { id, district } = req.query;

  if (!id) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Query parameter "id" is required to fetch a guide.'
    });
  }

  const storageUrl = process.env.GUIDE_STORAGE_URL;

  // If external storage endpoint is configured, fetch from it
  if (storageUrl) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const targetUrl = new URL(storageUrl);
      targetUrl.searchParams.set('id', id);
      if (district) targetUrl.searchParams.set('district', district);

      const response = await fetch(targetUrl.toString(), {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'NammaTNGuide-StorageProxy/1.0'
        },
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return res.status(response.status).json({
          error: 'Guide Not Found',
          message: `Guide with id "${id}" could not be retrieved from storage.`,
          status: response.status
        });
      }

      const guideData = await response.json();
      return res.status(200).json(guideData);
    } catch (err) {
      if (err.name === 'AbortError') {
        return res.status(504).json({ error: 'Gateway Timeout', message: 'Storage lookup timed out.' });
      }
      return res.status(502).json({ error: 'Storage Error', message: err.message });
    }
  }

  // Fallback: Check local bundled mock_guide.json for testing or sample IDs
  try {
    const mockFilePath = path.join(process.cwd(), 'mock_guide.json');
    if (fs.existsSync(mockFilePath)) {
      const mockRaw = fs.readFileSync(mockFilePath, 'utf8');
      const mockData = JSON.parse(mockRaw);

      if (id === mockData.guide_id || id === 'sample' || id === 'default' || id.startsWith('guide-preview')) {
        if (district && mockData.district !== district.toLowerCase()) {
          mockData.district = district.toLowerCase();
          mockData.district_name_en = district.charAt(0).toUpperCase() + district.slice(1);
        }
        return res.status(200).json(mockData);
      }
    }
  } catch (fsErr) {
    // Ignore and proceed to 404
  }

  return res.status(404).json({
    error: 'Guide Not Found',
    message: `No saved guide found with id "${id}". You can generate a new guide using the planner.`,
    guide_id: id,
    district: district || null
  });
};
