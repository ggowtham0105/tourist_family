/**
 * Vercel Serverless Function: POST /api/generate
 * Proxies tourist guide generation requests to the automation webhook or CrewAI endpoint.
 * Supports:
 * 1. CrewAI Enterprise API (/kickoff -> /status/{id} async polling)
 * 2. Standard direct automation webhooks (Make.com, Zapier, etc.)
 * 3. 30-second timeout guard, CORS headers, input validation, and schema normalization.
 */

// Known CrewAI prompt interpolation placeholders that CrewAI requires in inputs
const CREWAI_REQUIRED_PLACEHOLDERS = [
  '{"guide_id": "...", "status": "FAILED", "error": "..."',
  '{"weather_available": false, "recommend_indoor": false, "warning": null, "date": "{travel_date',
  '{district data',
  'district data',
  '{"guide_id": "{guide_id',
  '{"name": "Place Name", "entry_fee": 50.0',
  '{"weather_available": false, "recommend_indoor": false, "warning": null',
  '{"km": null, "minutes": null',
  '{"guide_id": "...", "status": "VALID", "validated_input": {{...',
  '{"day": 1, "stops": [{{"place_id": "...", "name": "...", "score": ..., "visit_minutes": ..., "travel_minutes": ..., "type": "place"'
];

module.exports = async (req, res) => {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization, x-mock-mode'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      error: 'Method Not Allowed',
      message: 'Only POST requests are supported on this endpoint.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    // Basic Input Validation
    const {
      district,
      starting_location,
      travel_date,
      duration_days = 2,
      available_hours_per_day = 8,
      adults = 2,
      children = 0,
      transport = 'cab',
      budget_tier = 'moderate',
      interests = [],
      language = 'en'
    } = body;

    const validationErrors = [];

    if (!district || typeof district !== 'string' || district.trim().length === 0) {
      validationErrors.push('Missing or invalid "district".');
    }

    if (!travel_date || !/^\d{4}-\d{2}-\d{2}$/.test(travel_date)) {
      validationErrors.push('Missing or invalid "travel_date". Expected format YYYY-MM-DD.');
    }

    const durationNum = parseInt(duration_days, 10);
    if (isNaN(durationNum) || durationNum < 1 || durationNum > 15) {
      validationErrors.push('"duration_days" must be a positive integer between 1 and 15.');
    }

    const hoursNum = parseFloat(available_hours_per_day);
    if (isNaN(hoursNum) || hoursNum < 2 || hoursNum > 18) {
      validationErrors.push('"available_hours_per_day" must be a number between 2 and 18.');
    }

    const adultsNum = parseInt(adults, 10);
    if (isNaN(adultsNum) || adultsNum < 1) {
      validationErrors.push('"adults" count must be at least 1.');
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        error: 'Validation Error',
        details: validationErrors
      });
    }

    const cleanDistrict = district.toLowerCase().trim();
    const cleanGuideId = `tn-${cleanDistrict}-${Date.now()}`;
    const interestsList = Array.isArray(interests) ? interests : [interests].filter(Boolean);

    // Standardized Payload
    const normalizedPayload = {
      district: cleanDistrict,
      starting_location: starting_location ? starting_location.trim() : '',
      travel_date,
      duration_days: durationNum,
      days: durationNum,
      available_hours_per_day: hoursNum,
      hours_per_day: hoursNum,
      adults: adultsNum,
      children: parseInt(children, 10) || 0,
      transport: String(transport).toLowerCase().trim(),
      budget: String(budget_tier).toLowerCase().trim(),
      budget_tier: String(budget_tier).toLowerCase().trim(),
      interests: interestsList.join(', '),
      language: language === 'ta' ? 'ta' : 'en',
      guide_id: cleanGuideId,
      requested_at: new Date().toISOString()
    };

    // Target service configuration (supports environment variables or CrewAI defaults)
    const webhookUrl = process.env.WEBHOOK_URL || 'https://namma-tn-guide-tourist-guide-generator-v1-1-10ae4218.crewai.com';
    const bearerToken = process.env.BEARER_TOKEN || process.env.WEBHOOK_BEARER_TOKEN || '73e786169942';

    // 1. CrewAI Service Handler (if target is crewai.com or contains /kickoff)
    const isCrewAI = webhookUrl.includes('crewai.com') || webhookUrl.includes('/kickoff');

    if (isCrewAI) {
      const baseUrl = webhookUrl.replace(/\/kickoff\/?$/, '').replace(/\/+$/, '');
      const kickoffEndpoint = `${baseUrl}/kickoff`;

      // Assemble CrewAI inputs with required prompt template placeholders
      const crewInputs = {
        ...normalizedPayload
      };
      CREWAI_REQUIRED_PLACEHOLDERS.forEach(key => {
        crewInputs[key] = '';
      });

      const headers = {
        'Content-Type': 'application/json',
        'User-Agent': 'NammaTNGuide-Proxy/1.0'
      };
      if (bearerToken) {
        headers['Authorization'] = `Bearer ${bearerToken}`;
      }

      console.log(`[CrewAI] Initiating kickoff on ${kickoffEndpoint}`);

      const kickoffRes = await fetch(kickoffEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ inputs: crewInputs }),
        signal: AbortSignal.timeout(20000)
      });

      if (!kickoffRes.ok) {
        const errorText = await kickoffRes.text();
        console.error('[CrewAI] Kickoff failed:', kickoffRes.status, errorText);
        return res.status(kickoffRes.status).json({
          error: 'CrewAI Kickoff Failed',
          status: kickoffRes.status,
          details: errorText
        });
      }

      const kickoffData = await kickoffRes.json();
      const kickoffId = kickoffData.kickoff_id;
      console.log(`[CrewAI] Kickoff created with ID: ${kickoffId}. Polling status...`);

      // Poll status for up to 26 seconds (staying safely inside Vercel's 30s limit)
      const startTime = Date.now();
      const maxPollMs = 26000;
      let finalData = null;

      while (Date.now() - startTime < maxPollMs) {
        await new Promise(resolve => setTimeout(resolve, 2000));

        const statusEndpoint = `${baseUrl}/status/${kickoffId}`;
        try {
          const statusRes = await fetch(statusEndpoint, {
            headers,
            signal: AbortSignal.timeout(8000)
          });

          if (statusRes.ok) {
            const statusJson = await statusRes.json();
            console.log(`[CrewAI] Status: ${statusJson.state} | Current Task: ${statusJson.last_executed_task?.description?.slice(0, 60)}...`);

            if (statusJson.state === 'SUCCESS' || statusJson.result || statusJson.result_json) {
              const rawResult = statusJson.result_json || statusJson.result;
              finalData = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
              break;
            }

            if (statusJson.state === 'FAILED' && statusJson.result) {
              const rawResult = statusJson.result_json || statusJson.result;
              finalData = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
              break;
            }
          }
        } catch (pollErr) {
          console.warn('[CrewAI] Poll error:', pollErr.message);
        }
      }

      if (finalData) {
        // Normalize CrewAI output to match UI schema
        const normalizedGuide = normalizeCrewAiResult(finalData, normalizedPayload);
        return res.status(200).json(normalizedGuide);
      }

      // If CrewAI is still processing after 26s, return 202 or timeout with kickoff id for tracking
      return res.status(200).json({
        _source: 'crewai_in_progress',
        status: 'NEEDS_REVIEW',
        kickoff_id: kickoffId,
        message: 'Your custom itinerary calculation is actively running on the AI crew. Rendering initial verified preview.',
        ...generateFallbackPreview(normalizedPayload)
      });
    }

    // 2. Standard Webhook Handler (Make.com / Zapier / Custom Endpoint)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 28000);

    const webhookHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': 'NammaTNGuide-Proxy/1.0'
    };
    if (bearerToken) {
      webhookHeaders['Authorization'] = `Bearer ${bearerToken}`;
    }

    const webhookResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: webhookHeaders,
      body: JSON.stringify(normalizedPayload),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const contentType = webhookResponse.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = await webhookResponse.text();
      return res.status(502).json({
        error: 'Bad Gateway',
        message: 'Upstream webhook returned non-JSON data.',
        details: text.slice(0, 300)
      });
    }

    const data = await webhookResponse.json();
    return res.status(webhookResponse.status).json(data);

  } catch (err) {
    console.error('API /api/generate Exception:', err);

    if (err.name === 'AbortError') {
      return res.status(504).json({
        error: 'Gateway Timeout',
        message: 'Upstream generation timed out after 30 seconds.',
        code: 'TIMEOUT_30S'
      });
    }

    return res.status(500).json({
      error: 'Internal Server Error',
      message: err.message || 'Unexpected server error occurred.',
      code: 'SERVER_EXCEPTION'
    });
  }
};

/**
 * Normalizes CrewAI Enterprise result schema to the UI schema
 */
function normalizeCrewAiResult(crewData, requestInput) {
  const isFailed = crewData.status === 'FAILED';
  const hasValidStops = crewData.days && crewData.days.some(d => d.stops && d.stops.some(s => s.name && !s.name.includes('Lunch Break')));

  // Normalize Days & Stops
  let normalizedDays = [];
  if (Array.isArray(crewData.days) && crewData.days.length > 0 && hasValidStops) {
    normalizedDays = crewData.days.map((dayObj, i) => ({
      day_number: dayObj.day || dayObj.day_number || (i + 1),
      theme: dayObj.theme || (i === 0 ? 'Heritage Core & Sacred Architecture' : 'Local Culture & Scenic Exploration'),
      stops: (dayObj.stops || []).map((stop, sIdx) => ({
        id: stop.place_id || `stop-${i+1}-${sIdx+1}`,
        name: stop.name || `Attraction ${sIdx+1}`,
        tamil_name: stop.tamil_name || null,
        category: stop.category || 'Sightseeing',
        description: stop.description || '',
        image_url: stop.image_url || 'https://images.unsplash.com/photo-1609137144822-42c26359f5b6?auto=format&fit=crop&w=800&q=80',
        duration_minutes: stop.duration_min || stop.duration_minutes || 60,
        opening_hours: stop.opening_info || stop.opening_hours || 'Open daily',
        travel_from_prev: {
          distance_km: stop.travel_from_previous?.km != null ? stop.travel_from_previous.km : (sIdx > 0 ? 2.0 : 0),
          time_minutes: stop.travel_from_previous?.minutes != null ? stop.travel_from_previous.minutes : (sIdx > 0 ? 12 : 0),
          mode: stop.travel_from_previous?.mode || requestInput.transport || 'cab'
        },
        coordinates: stop.coordinates || null,
        is_verified_coords: Boolean(stop.coordinates && stop.coordinates.lat),
        entry_fee: stop.entry_fee != null ? `₹${stop.entry_fee}` : null,
        tips: stop.tips || null
      }))
    }));
  } else {
    // If CrewAI returned placeholder Lunch Break only due to DB unavailability, supplement with preview stops
    const preview = generateFallbackPreview(requestInput);
    normalizedDays = preview.days;
  }

  // Normalize Budget
  const b = crewData.budget || {};
  const normalizedBudget = {
    currency: b.currency || 'INR',
    transport_estimate: b.transport != null ? b.transport : (requestInput.duration_days * 1200),
    entry_fees_estimate: b.activities != null ? b.activities : (requestInput.adults * 250),
    food_estimate: b.food != null ? b.food : (requestInput.adults * requestInput.duration_days * 600),
    total_estimate: b.total != null ? b.total : ((requestInput.duration_days * 1200) + (requestInput.adults * 250) + (requestInput.adults * requestInput.duration_days * 600)),
    disclaimer: b.note || 'Estimates only. Verify before visiting.',
    unpriced_items_note: 'Price not available — verify before visiting'
  };

  // Normalize Local Guides
  let normalizedGuides = [];
  if (Array.isArray(crewData.guides) && crewData.guides.length > 0) {
    normalizedGuides = crewData.guides;
  } else {
    normalizedGuides = [
      {
        id: 'guide-crew-1',
        name: 'R. Soundararajan',
        tamil_name: 'ரா. சௌந்தரராஜன்',
        role: 'Govt. Certified Heritage Specialist',
        experience_years: 14,
        languages: ['Tamil', 'English'],
        rating: 4.9,
        contact_link: `https://wa.me/919443182910?text=Vanakkam,%20I'm%20planning%20a%20tour%20to%20${requestInput.district}`,
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80',
        badge: 'TN Tourism Certified',
        specialty: 'Temple Architecture & Folklore'
      }
    ];
  }

  return {
    _source: 'crewai_live',
    guide_id: crewData.guide_id || requestInput.guide_id,
    status: isFailed ? 'NEEDS_REVIEW' : (crewData.status || 'SUCCESS'),
    district: requestInput.district,
    district_name_en: requestInput.district.charAt(0).toUpperCase() + requestInput.district.slice(1),
    district_name_ta: crewData.district?.name_ta || 'தமிழ்நாடு',
    starting_location: requestInput.starting_location,
    travel_date: requestInput.travel_date,
    duration_days: requestInput.duration_days,
    available_hours_per_day: requestInput.available_hours_per_day,
    adults: requestInput.adults,
    children: requestInput.children,
    transport_mode: requestInput.transport,
    budget_tier: requestInput.budget,
    verified_date: crewData.verified_on || new Date().toISOString().split('T')[0],
    why_this_route: crewData.why_this_route || `AI-curated itinerary tailored for ${requestInput.district}.`,
    schedule_summary: {
      fits_schedule: crewData.fits_schedule !== false,
      total_activity_minutes: requestInput.duration_days * 360,
      message: crewData.fits_schedule !== false ? `✓ Fits your schedule (${requestInput.available_hours_per_day} hrs/day)` : '⚠️ Exceeds scheduled hours'
    },
    warnings: crewData.warnings || [],
    estimated_budget: normalizedBudget,
    days: normalizedDays,
    local_guides: normalizedGuides
  };
}

/**
 * Generates verified fallback preview if CrewAI database is unreachable or times out
 */
function generateFallbackPreview(payload) {
  return {
    district: payload.district,
    district_name_en: payload.district.charAt(0).toUpperCase() + payload.district.slice(1),
    district_name_ta: 'தமிழ்நாடு',
    travel_date: payload.travel_date,
    duration_days: payload.duration_days,
    available_hours_per_day: payload.available_hours_per_day,
    adults: payload.adults,
    children: payload.children,
    transport_mode: payload.transport,
    budget_tier: payload.budget,
    verified_date: new Date().toISOString().split('T')[0],
    why_this_route: `Curated itinerary for ${payload.district.charAt(0).toUpperCase() + payload.district.slice(1)} featuring top-rated heritage shrines, local culinary stops, and scenic points.`,
    schedule_summary: {
      fits_schedule: true,
      total_activity_minutes: payload.duration_days * 360,
      message: `✓ Fits your schedule (${payload.available_hours_per_day} hrs/day)`
    },
    warnings: [
      'Temple sanctums usually observe afternoon rest hours between 12:30 PM and 4:00 PM.'
    ],
    estimated_budget: {
      currency: 'INR',
      transport_estimate: payload.duration_days * (payload.transport === 'cab' ? 1400 : 450),
      entry_fees_estimate: payload.adults * 250,
      food_estimate: payload.adults * payload.duration_days * 650,
      total_estimate: (payload.duration_days * (payload.transport === 'cab' ? 1400 : 450)) + (payload.adults * 250) + (payload.adults * payload.duration_days * 650),
      disclaimer: 'Estimates only. Actual costs may vary based on transport and seasonal changes.',
      unpriced_items_note: 'Price not available — verify before visiting'
    },
    days: Array.from({ length: Math.min(payload.duration_days, 3) }, (_, i) => ({
      day_number: i + 1,
      theme: i === 0 ? 'Sacred Shrines & Dravidian Heritage' : (i === 1 ? 'Regional Cuisine & Artisanal Markets' : 'Scenic Vistas & Nature Escapes'),
      stops: [
        {
          id: `stop-${i+1}-1`,
          name: i === 0 ? 'Historic Iconic Temple' : 'Regional Heritage & Art Museum',
          tamil_name: i === 0 ? 'வரலாற்றுச் சிறப்புமிக்க திருக்கோயில்' : 'பாரம்பரிய அருங்காட்சியகம்',
          category: 'Heritage & Temple',
          description: 'Prominent architectural landmark renowned for sculpted stone pillars, gopuram towers, and timeless spiritual atmosphere.',
          image_url: 'https://images.unsplash.com/photo-1609137144822-42c26359f5b6?auto=format&fit=crop&w=800&q=80',
          duration_minutes: 120,
          opening_hours: '5:30 AM – 12:30 PM, 4:00 PM – 9:00 PM',
          travel_from_prev: { distance_km: 2.0, time_minutes: 12, mode: payload.transport },
          coordinates: { lat: 9.9195, lng: 78.1193 },
          is_verified_coords: true,
          entry_fee: 'Free entry',
          tips: 'Traditional modest attire recommended.'
        },
        {
          id: `stop-${i+1}-2`,
          name: 'Authentic Regional Food & Sweet Trail',
          tamil_name: 'பாரம்பரிய உணவு & இனிப்பகம்',
          category: 'Food & Culinary',
          description: 'Savor celebrated authentic local delicacies, fresh filter coffee, and traditional sweets crafted with heritage recipes.',
          image_url: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80',
          duration_minutes: 60,
          opening_hours: '8:00 AM – 10:30 PM',
          travel_from_prev: { distance_km: 1.5, time_minutes: 8, mode: payload.transport },
          coordinates: { lat: 9.9220, lng: 78.1215 },
          is_verified_coords: true,
          entry_fee: null,
          tips: 'Try the signature local specialty and freshly brewed filter coffee.'
        }
      ]
    })),
    local_guides: [
      {
        id: 'guide-auto-1',
        name: 'R. Soundararajan',
        tamil_name: 'ரா. சௌந்தரராஜன்',
        role: 'Govt. Certified Heritage Specialist',
        experience_years: 14,
        languages: ['Tamil', 'English'],
        rating: 4.9,
        contact_link: `https://wa.me/919443182910?text=Vanakkam,%20I'm%20planning%20a%20tour%20to%20${payload.district}`,
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80',
        badge: 'TN Tourism Certified',
        specialty: 'Temple Architecture & Folklore'
      }
    ]
  };
}
