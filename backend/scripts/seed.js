const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const { connectDB } = require('../config/db');
const {
  Department,
  Category,
  User,
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  EscalationRule,
  AiAnalysisResult,
  Assignment,
  Notification,
} = require('../models');

// Generate clean valid RGB PNG files for seeded complaint photos (no external assets needed)
function createSamplePng(filePath, bgRgb, accentRgb, drawBox = true) {
  const width = 320;
  const height = 240;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 3 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      const inCenter = drawBox && x > 95 && x < 225 && y > 85 && y < 185;
      const color = inCenter ? accentRgb : bgRgb;
      raw[px] = color[0];
      raw[px + 1] = color[1];
      raw[px + 2] = color[2];
    }
  }

  function crc32(buf) {
    let crc = -1;
    for (let i = 0; i < buf.length; i++) {
      crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
    }
    return (crc ^ -1) >>> 0;
  }
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlib.deflateSync(raw);
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
  return png.length;
}

async function seedDatabase({ exitOnComplete = true, skipConnect = false } = {}) {
  if (!skipConnect) {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/civicfix_db';
    await connectDB(uri);
  }

  await Promise.all([
    Department.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
    Complaint.deleteMany({}),
    ComplaintImage.deleteMany({}),
    ComplaintUpdate.deleteMany({}),
    EscalationRule.deleteMany({}),
    AiAnalysisResult.deleteMany({}),
    Assignment.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const departments = await Department.insertMany([
    {
      name: 'Roads & Highways Maintenance',
      code: 'ROADS',
      description: 'Potholes, asphalt resurfacing, road cracks, and curb repair.',
      contactEmail: 'roads@civicfix.local',
      escalationEmail: 'roads-director@civicfix.local',
    },
    {
      name: 'Solid Waste & Sanitation',
      code: 'SANITATION',
      description: 'Garbage accumulation, illegal dumping, overflowing bins, and street sweeping.',
      contactEmail: 'sanitation@civicfix.local',
      escalationEmail: 'sanitation-director@civicfix.local',
    },
    {
      name: 'Water Supply & Pipelines',
      code: 'WATER',
      description: 'Water main breaks, pipeline leaks, valve damage, and pressure loss.',
      contactEmail: 'water@civicfix.local',
      escalationEmail: 'water-director@civicfix.local',
    },
    {
      name: 'Stormwater & Drainage',
      code: 'DRAINAGE',
      description: 'Blocked storm drains, sewer backups, culvert clearing, and flood mitigation.',
      contactEmail: 'drainage@civicfix.local',
      escalationEmail: 'drainage-director@civicfix.local',
    },
    {
      name: 'Public Street Lighting',
      code: 'LIGHTING',
      description: 'Broken streetlights, dark intersections, damaged poles, and electrical faults.',
      contactEmail: 'lighting@civicfix.local',
      escalationEmail: 'lighting-director@civicfix.local',
    },
    {
      name: 'Civic Facilities & Footpaths',
      code: 'FACILITIES',
      description: 'Damaged footpaths, sidewalks, public benches, railings, and park structures.',
      contactEmail: 'facilities@civicfix.local',
      escalationEmail: 'facilities-director@civicfix.local',
    },
  ]);

  const deptByCode = Object.fromEntries(departments.map((d) => [d.code, d]));

  const categories = await Category.insertMany([
    { name: 'Potholes', slug: 'potholes', description: 'Road surface depressions and asphalt cavities.', defaultDepartmentId: deptByCode.ROADS._id, defaultPriority: 'HIGH', slaHours: 48, iconName: 'construction' },
    { name: 'Road Damage', slug: 'road-damage', description: 'Cracked pavement, washed-out lanes, and sinkholes.', defaultDepartmentId: deptByCode.ROADS._id, defaultPriority: 'HIGH', slaHours: 48, iconName: 'road' },
    { name: 'Garbage Accumulation', slug: 'garbage-accumulation', description: 'Uncollected waste piles and overflowing bins.', defaultDepartmentId: deptByCode.SANITATION._id, defaultPriority: 'MEDIUM', slaHours: 36, iconName: 'trash-2' },
    { name: 'Water Leakage', slug: 'water-leakage', description: 'Burst supply pipes and continuous water runoff.', defaultDepartmentId: deptByCode.WATER._id, defaultPriority: 'CRITICAL', slaHours: 24, iconName: 'droplets' },
    { name: 'Blocked Drainage', slug: 'blocked-drainage', description: 'Clogged storm grates and overflowing gutters.', defaultDepartmentId: deptByCode.DRAINAGE._id, defaultPriority: 'HIGH', slaHours: 36, iconName: 'waves' },
    { name: 'Broken Streetlights', slug: 'broken-streetlights', description: 'Non-functional street lamps and pole faults.', defaultDepartmentId: deptByCode.LIGHTING._id, defaultPriority: 'MEDIUM', slaHours: 48, iconName: 'lightbulb-off' },
    { name: 'Damaged Footpaths', slug: 'damaged-footpaths', description: 'Broken sidewalk slabs and uneven paving.', defaultDepartmentId: deptByCode.FACILITIES._id, defaultPriority: 'LOW', slaHours: 96, iconName: 'footprints' },
    { name: 'Other Infrastructure Damage', slug: 'other-infrastructure-damage', description: 'Damaged public railings, benches, or shelters.', defaultDepartmentId: deptByCode.FACILITIES._id, defaultPriority: 'MEDIUM', slaHours: 72, iconName: 'wrench' },
  ]);

  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  await EscalationRule.insertMany([
    { name: 'Unassigned Intake Escalation', triggerStatus: 'SUBMITTED', thresholdHours: 12, escalationLevel: 1, targetRole: 'ADMIN', isActive: true },
    { name: 'Pending Review Delay', triggerStatus: 'UNDER_REVIEW', thresholdHours: 24, escalationLevel: 1, targetRole: 'ADMIN', isActive: true },
    { name: 'Department Assignment Delay', triggerStatus: 'APPROVED', thresholdHours: 24, escalationLevel: 1, targetRole: 'MUNICIPAL_AUTHORITY', isActive: true },
    { name: 'Field Dispatch SLA Breach', triggerStatus: 'ASSIGNED', thresholdHours: 36, escalationLevel: 2, targetRole: 'ADMIN', isActive: true },
    { name: 'Active Repair Overdue Escalation', triggerStatus: 'IN_PROGRESS', thresholdHours: 72, escalationLevel: 2, targetRole: 'ADMIN', isActive: true },
    { name: 'Verification Backlog Alert', triggerStatus: 'AWAITING_VERIFICATION', thresholdHours: 24, escalationLevel: 1, targetRole: 'ADMIN', isActive: true },
  ]);

  const passwordHash = await bcrypt.hash('CivicFix@2026', 10);

  const users = await User.insertMany([
    { fullName: 'Aarav Sharma', email: 'citizen@civicfix.local', passwordHash, phone: '+91-98101-11220', role: 'CITIZEN' },
    { fullName: 'Priya Nair', email: 'citizen2@civicfix.local', passwordHash, phone: '+91-98202-22331', role: 'CITIZEN' },
    { fullName: 'Vikram Deshmukh (Admin)', email: 'admin@civicfix.local', passwordHash, phone: '+91-98111-00100', role: 'ADMIN' },
    { fullName: 'Rajesh Kulkarni (Roads Dept)', email: 'municipal@civicfix.local', passwordHash, phone: '+91-98111-00110', role: 'MUNICIPAL_AUTHORITY', departmentId: deptByCode.ROADS._id },
    { fullName: 'Meenakshi Iyer (Water Dept)', email: 'water.lead@civicfix.local', passwordHash, phone: '+91-98111-00111', role: 'MUNICIPAL_AUTHORITY', departmentId: deptByCode.WATER._id },
    { fullName: 'Suresh Yadav (Field Crew)', email: 'worker@civicfix.local', passwordHash, phone: '+91-98111-00120', role: 'FIELD_WORKER', departmentId: deptByCode.ROADS._id, isAvailableWorker: true },
    { fullName: 'Kavita Verma (Water Crew)', email: 'worker.water@civicfix.local', passwordHash, phone: '+91-98111-00121', role: 'FIELD_WORKER', departmentId: deptByCode.WATER._id, isAvailableWorker: true },
    { fullName: 'Arjun Menon (Inspector)', email: 'verifier@civicfix.local', passwordHash, phone: '+91-98111-00130', role: 'VERIFICATION_OFFICER' },
  ]);

  const userByEmail = Object.fromEntries(users.map((u) => [u.email, u]));

  const uploadDir = path.resolve(__dirname, '../uploads');
  if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

  const potholeImgSize = createSamplePng(path.join(uploadDir, 'seed-pothole-before.png'), [110, 114, 118], [32, 34, 38], true);
  const potholeRepairedSize = createSamplePng(path.join(uploadDir, 'seed-pothole-after.png'), [112, 116, 120], [108, 112, 115], true);
  const waterLeakSize = createSamplePng(path.join(uploadDir, 'seed-water-leak.png'), [105, 112, 118], [45, 130, 210], true);
  const garbageSize = createSamplePng(path.join(uploadDir, 'seed-garbage.png'), [125, 122, 115], [160, 95, 45], true);

  const now = Date.now();
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000);

  const seededComplaints = await Complaint.insertMany([
    {
      complaintCode: 'CFX-2026-0001-101',
      citizenId: userByEmail['citizen@civicfix.local']._id,
      categoryId: catBySlug['potholes']._id,
      title: 'Deep asphalt pothole near Connaught Place Outer Circle',
      description: 'Large crater pothole on Janpath Marg near Connaught Place Outer Circle causing traffic slowdown urgently.',
      latitude: 28.6315,
      longitude: 77.2167,
      location: { type: 'Point', coordinates: [77.2167, 28.6315] },
      address: '14 Janpath Marg, Connaught Place, New Delhi',
      publicAreaLabel: 'Connaught Place, New Delhi',
      reportedSeverity: 'HIGH',
      aiPredictedCategory: 'Potholes',
      aiConfidence: 0.84,
      aiSummary: 'Potholes reported near Connaught Place. Recommended routing: Roads & Highways Maintenance.',
      priority: 'HIGH',
      status: 'AWAITING_VERIFICATION',
      assignedDepartmentId: deptByCode.ROADS._id,
      assignedWorkerId: userByEmail['worker@civicfix.local']._id,
      resolutionDeadline: new Date(now + 18 * 3600 * 1000),
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(2),
    },
    {
      complaintCode: 'CFX-2026-0002-102',
      citizenId: userByEmail['citizen@civicfix.local']._id,
      categoryId: catBySlug['water-leakage']._id,
      title: 'Major water main burst outside AIIMS Hospital gate',
      description: 'Clean water pipeline burst and flooding the service lane outside AIIMS Gate 2 since morning.',
      latitude: 28.5672,
      longitude: 77.21,
      location: { type: 'Point', coordinates: [77.21, 28.5672] },
      address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi',
      publicAreaLabel: 'Ansari Nagar, New Delhi',
      reportedSeverity: 'CRITICAL',
      aiPredictedCategory: 'Water Leakage',
      aiConfidence: 0.91,
      aiSummary: 'Water Leakage reported near AIIMS Hospital. Urgency cues detected: burst, flooding, hospital.',
      priority: 'CRITICAL',
      status: 'IN_PROGRESS',
      assignedDepartmentId: deptByCode.WATER._id,
      assignedWorkerId: userByEmail['worker.water@civicfix.local']._id,
      resolutionDeadline: new Date(now + 10 * 3600 * 1000),
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(3),
    },
    {
      complaintCode: 'CFX-2026-0003-103',
      citizenId: userByEmail['citizen2@civicfix.local']._id,
      categoryId: catBySlug['garbage-accumulation']._id,
      title: 'Overflowing waste dump beside Karol Bagh school lane',
      description: 'Uncollected garbage bags piled for four days blocking the pedestrian footpath near Karol Bagh Senior School.',
      latitude: 28.6517,
      longitude: 77.1905,
      location: { type: 'Point', coordinates: [77.1905, 28.6517] },
      address: '22 Pusa Road, Karol Bagh, New Delhi',
      publicAreaLabel: 'Karol Bagh, New Delhi',
      reportedSeverity: 'MEDIUM',
      aiPredictedCategory: 'Garbage Accumulation',
      aiConfidence: 0.79,
      aiSummary: 'Garbage Accumulation reported near Karol Bagh School.',
      priority: 'HIGH',
      status: 'SUBMITTED',
      assignedDepartmentId: deptByCode.SANITATION._id,
      resolutionDeadline: new Date(now + 24 * 3600 * 1000),
      createdAt: hoursAgo(16),
      updatedAt: hoursAgo(16),
    },
    {
      complaintCode: 'CFX-2026-0004-104',
      citizenId: userByEmail['citizen@civicfix.local']._id,
      categoryId: catBySlug['potholes']._id,
      title: 'Resurfaced pothole outside New Delhi Railway Station',
      description: 'Damaged road depression at Ajmeri Gate taxi bay repaired and cleared.',
      latitude: 28.6428,
      longitude: 77.2195,
      location: { type: 'Point', coordinates: [77.2195, 28.6428] },
      address: 'Ajmeri Gate, Paharganj, New Delhi',
      publicAreaLabel: 'Paharganj, New Delhi',
      reportedSeverity: 'HIGH',
      aiPredictedCategory: 'Potholes',
      aiConfidence: 0.87,
      aiSummary: 'Potholes reported at New Delhi Railway Station.',
      priority: 'HIGH',
      status: 'RESOLVED',
      assignedDepartmentId: deptByCode.ROADS._id,
      assignedWorkerId: userByEmail['worker@civicfix.local']._id,
      resolutionDeadline: hoursAgo(5),
      resolvedAt: hoursAgo(8),
      createdAt: hoursAgo(42),
      updatedAt: hoursAgo(8),
    },
  ]);

  await ComplaintImage.insertMany([
    { complaintId: seededComplaints[0]._id, uploadedBy: userByEmail['citizen@civicfix.local']._id, imageType: 'ORIGINAL', filePath: '/uploads/seed-pothole-before.png', originalFilename: 'pothole-before.png', mimeType: 'image/png', fileSizeBytes: potholeImgSize },
    { complaintId: seededComplaints[0]._id, uploadedBy: userByEmail['worker@civicfix.local']._id, imageType: 'AFTER_REPAIR', filePath: '/uploads/seed-pothole-after.png', originalFilename: 'pothole-after.png', mimeType: 'image/png', fileSizeBytes: potholeRepairedSize },
    { complaintId: seededComplaints[1]._id, uploadedBy: userByEmail['citizen@civicfix.local']._id, imageType: 'ORIGINAL', filePath: '/uploads/seed-water-leak.png', originalFilename: 'water-leak.png', mimeType: 'image/png', fileSizeBytes: waterLeakSize },
    { complaintId: seededComplaints[2]._id, uploadedBy: userByEmail['citizen2@civicfix.local']._id, imageType: 'ORIGINAL', filePath: '/uploads/seed-garbage.png', originalFilename: 'garbage.png', mimeType: 'image/png', fileSizeBytes: garbageSize },
    { complaintId: seededComplaints[3]._id, uploadedBy: userByEmail['citizen@civicfix.local']._id, imageType: 'ORIGINAL', filePath: '/uploads/seed-pothole-before.png', originalFilename: 'station-before.png', mimeType: 'image/png', fileSizeBytes: potholeImgSize },
    { complaintId: seededComplaints[3]._id, uploadedBy: userByEmail['worker@civicfix.local']._id, imageType: 'AFTER_REPAIR', filePath: '/uploads/seed-pothole-after.png', originalFilename: 'station-after.png', mimeType: 'image/png', fileSizeBytes: potholeRepairedSize },
  ]);

  await ComplaintUpdate.insertMany([
    { complaintId: seededComplaints[0]._id, updatedBy: userByEmail['citizen@civicfix.local']._id, previousStatus: null, newStatus: 'SUBMITTED', comment: 'Initial citizen submission.' },
    { complaintId: seededComplaints[0]._id, updatedBy: userByEmail['admin@civicfix.local']._id, previousStatus: 'SUBMITTED', newStatus: 'ASSIGNED', comment: 'Routed to Roads & Highways crew.' },
    { complaintId: seededComplaints[0]._id, updatedBy: userByEmail['worker@civicfix.local']._id, previousStatus: 'ASSIGNED', newStatus: 'AWAITING_VERIFICATION', comment: 'Patched pothole with hot-mix asphalt and compacted surface.' },
    { complaintId: seededComplaints[1]._id, updatedBy: userByEmail['citizen@civicfix.local']._id, previousStatus: null, newStatus: 'SUBMITTED', comment: 'Urgent water main burst reported.' },
    { complaintId: seededComplaints[1]._id, updatedBy: userByEmail['worker.water@civicfix.local']._id, previousStatus: 'ASSIGNED', newStatus: 'IN_PROGRESS', comment: 'Shut off main isolation valve and excavating pipe joint.' },
    { complaintId: seededComplaints[3]._id, updatedBy: userByEmail['verifier@civicfix.local']._id, previousStatus: 'AWAITING_VERIFICATION', newStatus: 'RESOLVED', comment: 'Surface restoration verified.' },
  ]);

  await Notification.insertMany([
    { userId: userByEmail['verifier@civicfix.local']._id, complaintId: seededComplaints[0]._id, title: 'Ready for Verification: CFX-2026-0001-101', message: 'Connaught Place pothole repair awaits officer inspection.', type: 'VERIFICATION' },
    { userId: userByEmail['admin@civicfix.local']._id, complaintId: seededComplaints[2]._id, title: 'New Intake: CFX-2026-0003-103', message: 'Garbage accumulation reported near Karol Bagh, New Delhi.', type: 'STATUS' },
  ]);

  console.log('[CivicFix] MongoDB seeded successfully with departments, categories, escalation rules, 8 users, and 4 sample complaints.');
  if (exitOnComplete) process.exit(0);
}

async function seedIfEmpty() {
  const deptCount = await Department.countDocuments();
  if (deptCount > 0) return false;
  await seedDatabase({ exitOnComplete: false, skipConnect: true });
  return true;
}

if (require.main === module) {
  seedDatabase().catch((err) => {
    console.error('[CivicFix Seed Error]', err);
    process.exit(1);
  });
}

module.exports = { seedDatabase, seedIfEmpty };
