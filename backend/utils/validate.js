const mongoose = require('mongoose');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function sanitizeText(str, maxLen = 1000) {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function derivePublicAreaLabel(address) {
  if (!address || typeof address !== 'string') return 'Community Zone';
  const parts = address.split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(1, 3).join(', ').slice(0, 120);
  }
  // Mask house/unit numbers for privacy on public maps
  return address.replace(/\b\d+[A-Za-z\-/]*\b/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Community Zone';
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

module.exports = { isValidObjectId, sanitizeText, derivePublicAreaLabel, haversineMeters };
