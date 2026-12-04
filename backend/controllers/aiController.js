const fs = require('fs');
const path = require('path');
const { Complaint, ComplaintImage } = require('../models');
const { verifyImageMagicBytes } = require('../middleware/upload');
const aiClient = require('../services/aiClient');
const { isValidObjectId } = require('../utils/validate');

async function classifyImageEndpoint(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Image file is required.' });
    }
    if (!verifyImageMagicBytes(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Invalid image file signature.' });
    }
    const result = await aiClient.classifyImage(req.file.path);
    // Clean up temporary preview classification file
    fs.unlink(req.file.path, () => {});
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function analyseDescriptionEndpoint(req, res, next) {
  try {
    const { title = '', description = '', address = '' } = req.body;
    if (!description || String(description).trim().length < 3) {
      return res.status(400).json({ success: false, message: 'Description is required.' });
    }
    const result = await aiClient.analyseDescription({ title, description, address });
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function detectDuplicatesEndpoint(req, res, next) {
  try {
    const { title = '', description = '', category = '', latitude, longitude } = req.body;
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ success: false, message: 'Valid latitude and longitude are required.' });
    }

    const candidates = await Complaint.find({ status: { $nin: ['MERGED', 'REJECTED'] } })
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    const result = await aiClient.detectDuplicates({
      title,
      description,
      category,
      latitude: lat,
      longitude: lng,
      candidates: candidates.map((c) => ({
        id: String(c._id),
        complaint_code: c.complaintCode,
        title: c.title,
        description: c.description,
        category: c.categoryId?.name || 'Other Infrastructure Damage',
        latitude: c.latitude,
        longitude: c.longitude,
        created_at: new Date(c.createdAt).toISOString(),
      })),
    });
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function recommendPriorityEndpoint(req, res, next) {
  try {
    const result = await aiClient.recommendPriority(req.body);
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function verifyRepairEndpoint(req, res, next) {
  try {
    const { complaintId, remarks = '' } = req.body;
    if (!complaintId || !isValidObjectId(complaintId)) {
      return res.status(400).json({ success: false, message: 'Valid complaintId is required.' });
    }
    const complaint = await Complaint.findById(complaintId).populate('categoryId', 'name');
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const [beforeImg, afterImg] = await Promise.all([
      ComplaintImage.findOne({ complaintId, imageType: 'ORIGINAL' }).sort({ createdAt: 1 }),
      ComplaintImage.findOne({ complaintId, imageType: 'AFTER_REPAIR' }).sort({ createdAt: -1 }),
    ]);

    if (!beforeImg || !afterImg) {
      return res.status(400).json({ success: false, message: 'Both original and after-repair images are required.' });
    }

    const result = await aiClient.verifyRepair({
      before_image_path: path.resolve(__dirname, '..', beforeImg.filePath.replace(/^\//, '')),
      after_image_path: path.resolve(__dirname, '..', afterImg.filePath.replace(/^\//, '')),
      category: complaint.categoryId?.name || '',
      completion_remarks: remarks,
    });

    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  classifyImageEndpoint,
  analyseDescriptionEndpoint,
  detectDuplicatesEndpoint,
  recommendPriorityEndpoint,
  verifyRepairEndpoint,
};
