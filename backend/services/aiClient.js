const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { haversineMeters } = require('../utils/validate');

const aiHttp = axios.create({ proxy: false });
const AI_URL = () => {
  const raw = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';
  if (raw.startsWith('http://') || raw.startsWith('https://')) return raw;
  return raw.includes('.onrender.com') ? `https://${raw}` : `http://${raw}`;
};
const TIMEOUT = () => Number(process.env.AI_REQUEST_TIMEOUT_MS || 15000);

function fallbackClassifyImage() {
  return {
    predicted_category: 'Other Infrastructure Damage',
    confidence: 0.3,
    detected_objects: [],
    suggested_title: 'Infrastructure defect reported (AI offline fallback)',
    analysis_status: 'FALLBACK_AI_UNAVAILABLE',
    model_name: 'Node-Offline-Fallback',
    is_fallback: true,
    citizen_can_override: true,
    perceptual_hash: null,
    visual_severity_hint: 0.5,
    note: 'AI service was unreachable; default category suggested. Please select the exact category.',
  };
}

function fallbackAnalyseDescription(description, title = '', address = '') {
  const lowered = `${title} ${description}`.toLowerCase();
  let problemType = 'Other Infrastructure Damage';
  let suggestedDept = 'Civic Facilities & Footpaths';

  const map = [
    [/pothole|crater|pit/i, 'Potholes', 'Roads & Highways Maintenance'],
    [/road|asphalt|crack|highway/i, 'Road Damage', 'Roads & Highways Maintenance'],
    [/garbage|trash|waste|dump|rubbish/i, 'Garbage Accumulation', 'Solid Waste & Sanitation'],
    [/water|pipe|leak|burst/i, 'Water Leakage', 'Water Supply & Pipelines'],
    [/drain|sewer|clogged|gutter/i, 'Blocked Drainage', 'Stormwater & Drainage'],
    [/light|lamp|dark|bulb/i, 'Broken Streetlights', 'Public Street Lighting'],
    [/footpath|sidewalk|walkway/i, 'Damaged Footpaths', 'Civic Facilities & Footpaths'],
  ];

  for (const [regex, cat, dept] of map) {
    if (regex.test(lowered)) {
      problemType = cat;
      suggestedDept = dept;
      break;
    }
  }

  const urgencyTerms = ['urgent', 'burst', 'flood', 'hospital', 'school', 'danger', 'accident', 'exposed wire'];
  const hits = urgencyTerms.filter((t) => lowered.includes(t));

  return {
    problem_type: problemType,
    main_issue: description.slice(0, 160),
    location_references: address ? [address] : [],
    urgency_indicators: hits,
    urgency_level: hits.length >= 2 ? 'HIGH' : hits.length === 1 ? 'MEDIUM' : 'LOW',
    keywords: hits.length ? hits : ['infrastructure', 'community'],
    suggested_department: suggestedDept,
    structured_summary: `${problemType} reported (${suggestedDept}). Fallback summary generated while AI service offline.`,
    confidence: 0.45,
    model_name: 'Node-NLP-Fallback',
    is_fallback: true,
  };
}

function fallbackRecommendPriority({ category, reportedSeverity = 'MEDIUM', similarCount = 0 }) {
  const catBase = {
    'Water Leakage': 34,
    'Blocked Drainage': 30,
    'Road Damage': 27,
    Potholes: 26,
    'Broken Streetlights': 24,
    'Garbage Accumulation': 21,
    'Damaged Footpaths': 14,
  }[category] || 16;

  const sevScore = { CRITICAL: 24, HIGH: 18, MEDIUM: 11, LOW: 5 }[reportedSeverity] || 11;
  const total = Math.min(100, catBase + sevScore + Math.min(12, similarCount * 4));
  const priority = total >= 74 ? 'CRITICAL' : total >= 54 ? 'HIGH' : total >= 34 ? 'MEDIUM' : 'LOW';

  return {
    recommended_priority: priority,
    score: total,
    max_score: 100,
    factor_breakdown: [
      { factor: 'Category Baseline', points: catBase, max: 34, detail: category },
      { factor: 'Reported Severity', points: sevScore, max: 24, detail: reportedSeverity },
    ],
    model_name: 'Node-Priority-Fallback',
    is_fallback: true,
    disclaimer: 'Fallback priority recommendation. Not an official emergency assessment.',
  };
}

async function classifyImage(filePath) {
  try {
    const absPath = path.resolve(filePath);
    if (!fs.existsSync(absPath)) return fallbackClassifyImage();
    const params = new URLSearchParams();
    params.append('image_path', absPath);
    const res = await aiHttp.post(`${AI_URL()}/ai/classify-image`, params, {
      timeout: TIMEOUT(),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    return res.data;
  } catch {
    return fallbackClassifyImage();
  }
}

async function analyseDescription({ title, description, address }) {
  try {
    const res = await aiHttp.post(
      `${AI_URL()}/ai/analyse-description`,
      { title, description, address },
      { timeout: TIMEOUT() }
    );
    return res.data;
  } catch {
    return fallbackAnalyseDescription(description, title, address);
  }
}

async function detectDuplicates(payload) {
  try {
    const res = await aiHttp.post(`${AI_URL()}/ai/detect-duplicates`, payload, {
      timeout: TIMEOUT(),
    });
    return res.data;
  } catch {
    // Fallback geographic + category match
    const matches = (payload.candidates || [])
      .map((c) => {
        const dist = haversineMeters(payload.latitude, payload.longitude, c.latitude, c.longitude);
        if (dist > (payload.max_distance_meters || 350)) return null;
        const catMatch = c.category?.toLowerCase() === payload.category?.toLowerCase() ? 1 : 0.25;
        const geoScore = Math.max(0, 1 - dist / 350);
        const overall = Number((0.55 * geoScore + 0.45 * catMatch).toFixed(4));
        if (overall < 0.45) return null;
        return {
          candidate_id: String(c.id),
          complaint_code: c.complaint_code,
          title: c.title,
          category: c.category,
          geo_distance_meters: Number(dist.toFixed(2)),
          text_similarity: 0,
          image_similarity: null,
          overall_score: overall,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.overall_score - a.overall_score)
      .slice(0, 5);

    return {
      matches,
      checked_candidates: (payload.candidates || []).length,
      model_name: 'Node-Haversine-Fallback',
      is_fallback: true,
      auto_rejected: false,
    };
  }
}

async function recommendPriority(payload) {
  try {
    const res = await aiHttp.post(`${AI_URL()}/ai/recommend-priority`, payload, {
      timeout: TIMEOUT(),
    });
    return res.data;
  } catch {
    return fallbackRecommendPriority({
      category: payload.category,
      reportedSeverity: payload.reported_severity,
      similarCount: payload.similar_count,
    });
  }
}

async function verifyRepair(payload) {
  try {
    const res = await aiHttp.post(`${AI_URL()}/ai/verify-repair`, payload, {
      timeout: TIMEOUT(),
    });
    return res.data;
  } catch {
    return {
      recommendation: 'FURTHER_INSPECTION_REQUIRED',
      similarity_score: 0.5,
      metrics: { fallback: true },
      explanation: 'AI verification service unavailable. Verification officer must inspect before and after photos manually.',
      model_name: 'Node-Verification-Fallback',
      is_fallback: true,
      requires_human_decision: true,
    };
  }
}

async function predictiveAnalytics(complaints) {
  try {
    const res = await aiHttp.post(
      `${AI_URL()}/ai/predictive-analytics`,
      { complaints },
      { timeout: TIMEOUT() }
    );
    return res.data;
  } catch {
    return {
      mode: 'DESCRIPTIVE_FALLBACK',
      sufficient_for_ml: false,
      total_analyzed: complaints.length,
      avg_resolution_hours: null,
      hotspots: [],
      category_hotspots: { potholes: [], garbage: [], water_leakage: [], drainage: [] },
      department_unresolved: [],
      volume_trend: { direction: 'FALLBACK', slope_per_period: 0, forecast_next_period: null, periods: [] },
      increasing_areas: [],
      note: 'AI analytics service offline; showing basic database metrics.',
    };
  }
}

module.exports = {
  classifyImage,
  analyseDescription,
  detectDuplicates,
  recommendPriority,
  verifyRepair,
  predictiveAnalytics,
};
