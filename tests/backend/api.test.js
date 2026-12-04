const path = require('node:path');
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const zlib = require('node:zlib');
const mongoose = require('mongoose');
const request = require('supertest');

const { connectDB } = require('../../backend/config/db');
const { createApp } = require('../../backend/app');
const { evaluateEscalations } = require('../../backend/services/escalationJob');
const {
  Department,
  Category,
  User,
  Complaint,
  EscalationRule,
  Notification,
} = require('../../backend/models');
const bcrypt = require('bcrypt');

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/civicfix_test_db';

function makeValidPngBuffer() {
  const w = 16, h = 16;
  const raw = Buffer.alloc((w * 3 + 1) * h, 100);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let crc = -1;
    for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ buf[i]) & 0xff];
    return (crc ^ -1) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

let app;
let deptRoads;
let catPothole;

test.before(async () => {
  await connectDB(TEST_MONGO_URI);
  await mongoose.connection.db.dropDatabase();

  deptRoads = await Department.create({
    name: 'Roads & Highways Maintenance',
    code: 'ROADS',
    contactEmail: 'roads@civicfix.local',
    escalationEmail: 'roads-dir@civicfix.local',
  });
  catPothole = await Category.create({
    name: 'Potholes',
    slug: 'potholes',
    defaultDepartmentId: deptRoads._id,
    defaultPriority: 'HIGH',
    slaHours: 48,
  });
  await EscalationRule.create({
    name: 'Test Intake Escalation',
    triggerStatus: 'SUBMITTED',
    thresholdHours: 1,
    escalationLevel: 1,
    targetRole: 'ADMIN',
    isActive: true,
  });

  const hash = await bcrypt.hash('TestPass@123', 10);
  await User.insertMany([
    { fullName: 'Admin User', email: 'admin@test.local', passwordHash: hash, role: 'ADMIN' },
    { fullName: 'Municipal Lead', email: 'municipal@test.local', passwordHash: hash, role: 'MUNICIPAL_AUTHORITY', departmentId: deptRoads._id },
    { fullName: 'Worker One', email: 'worker@test.local', passwordHash: hash, role: 'FIELD_WORKER', departmentId: deptRoads._id },
    { fullName: 'Verifier One', email: 'verifier@test.local', passwordHash: hash, role: 'VERIFICATION_OFFICER' },
  ]);

  app = createApp();
});

test.after(async () => {
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
});

test('End-to-end CivicFix workflow: Auth, RBAC, Submission, AI, Assignment, Worker, Verification, Merge, Escalation', async () => {
  const citizenAgent = request.agent(app);
  const citizen2Agent = request.agent(app);
  const adminAgent = request.agent(app);
  const municipalAgent = request.agent(app);
  const workerAgent = request.agent(app);
  const verifierAgent = request.agent(app);

  // 1. Citizen registration
  const regRes = await citizenAgent.post('/api/auth/register').send({
    fullName: 'Sara Ali',
    email: 'sara@test.local',
    password: 'Password@123',
    phone: '555-1234',
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.user.role, 'CITIZEN');

  // Register second citizen for privacy isolation check
  const reg2Res = await citizen2Agent.post('/api/auth/register').send({
    fullName: 'Omar Farooq',
    email: 'omar@test.local',
    password: 'Password@123',
  });
  assert.equal(reg2Res.status, 201);

  // 2. Invalid login handling
  const badLogin = await request(app).post('/api/auth/login').send({
    email: 'sara@test.local',
    password: 'WrongPassword',
  });
  assert.equal(badLogin.status, 401);

  // Login staff roles
  assert.equal((await adminAgent.post('/api/auth/login').send({ email: 'admin@test.local', password: 'TestPass@123' })).status, 200);
  assert.equal((await municipalAgent.post('/api/auth/login').send({ email: 'municipal@test.local', password: 'TestPass@123' })).status, 200);
  assert.equal((await workerAgent.post('/api/auth/login').send({ email: 'worker@test.local', password: 'TestPass@123' })).status, 200);
  assert.equal((await verifierAgent.post('/api/auth/login').send({ email: 'verifier@test.local', password: 'TestPass@123' })).status, 200);

  // 3. RBAC enforcement: citizen cannot access admin dashboard
  const rbacDeny = await citizenAgent.get('/api/admin/dashboard');
  assert.equal(rbacDeny.status, 403);

  // 4. Complaint submission + image upload + location recording + AI analysis
  const pngBuf = makeValidPngBuffer();
  const submitRes = await citizenAgent
    .post('/api/complaints')
    .field('title', 'Deep pothole near Central Hospital')
    .field('description', 'Urgent crater pothole outside Central Hospital blocking ambulance lane.')
    .field('address', '42 Sri Aurobindo Marg, Ansari Nagar, New Delhi')
    .field('latitude', '28.5672')
    .field('longitude', '77.2100')
    .field('reportedSeverity', 'HIGH')
    .field('categoryId', String(catPothole._id))
    .attach('image', pngBuf, { filename: 'pothole.png', contentType: 'image/png' });

  assert.equal(submitRes.status, 201);
  const complaintId = submitRes.body.complaint._id;
  assert.ok(submitRes.body.complaint.complaintCode.startsWith('CFX-'));
  assert.ok(submitRes.body.ai.priorityRecommendation.recommended_priority);

  // Privacy check: citizen2 cannot view citizen1's private complaint detail
  const privCheck = await citizen2Agent.get(`/api/complaints/${complaintId}`);
  assert.equal(privCheck.status, 403);

  // 5. Second nearby complaint triggers duplicate detection (never auto-rejected)
  const submit2Res = await citizen2Agent
    .post('/api/complaints')
    .field('title', 'Same pothole outside Central Hospital')
    .field('description', 'Large pothole outside Central Hospital blocking traffic.')
    .field('address', '44 Sri Aurobindo Marg, Ansari Nagar, New Delhi')
    .field('latitude', '28.5673')
    .field('longitude', '77.2101')
    .field('reportedSeverity', 'MEDIUM')
    .field('categoryId', String(catPothole._id))
    .attach('image', pngBuf, { filename: 'pothole2.png', contentType: 'image/png' });
  assert.equal(submit2Res.status, 201);
  const dupComplaintId = submit2Res.body.complaint._id;
  assert.ok(submit2Res.body.ai.potentialDuplicates.length >= 1);

  // 6. Admin merges duplicate into primary while retaining history
  const mergeRes = await adminAgent.post(`/api/admin/complaints/${dupComplaintId}/merge`).send({
    targetComplaintId: complaintId,
    notes: 'Confirmed same pothole',
  });
  assert.equal(mergeRes.status, 200);
  assert.equal(mergeRes.body.source.status, 'MERGED');

  // 7. Admin approves and assigns to Roads dept, then Municipal assigns field worker
  const approveRes = await adminAgent.post(`/api/admin/complaints/${complaintId}/approve`).send({
    departmentId: String(deptRoads._id),
    priority: 'CRITICAL',
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.body.complaint.status, 'APPROVED');

  const workersList = await municipalAgent.get('/api/municipal/dashboard');
  assert.equal(workersList.status, 200);
  const workerId = workersList.body.workers[0]._id;

  const assignRes = await municipalAgent.post(`/api/municipal/complaints/${complaintId}/assign-worker`).send({
    workerId: String(workerId),
    notes: 'Dispatching patching crew',
  });
  assert.equal(assignRes.status, 200);
  assert.equal(assignRes.body.complaint.status, 'ASSIGNED');

  // 8. Field worker views assigned tasks, updates status, and uploads completion photo
  const tasksRes = await workerAgent.get('/api/worker/tasks');
  assert.equal(tasksRes.status, 200);
  assert.equal(tasksRes.body.tasks.length, 1);

  const progRes = await workerAgent.patch(`/api/worker/tasks/${complaintId}/status`).send({
    status: 'IN_PROGRESS',
    remarks: 'Crew arrived on site.',
  });
  assert.equal(progRes.status, 200);
  assert.equal(progRes.body.complaint.status, 'IN_PROGRESS');

  const compRes = await workerAgent
    .post(`/api/worker/tasks/${complaintId}/completion`)
    .field('remarks', 'Pothole patched and compacted with fresh asphalt.')
    .attach('image', pngBuf, { filename: 'repaired.png', contentType: 'image/png' });
  assert.equal(compRes.status, 200);
  assert.equal(compRes.body.complaint.status, 'AWAITING_VERIFICATION');

  // 9. Verification officer rejects first (returns for rework), worker resubmits, officer approves
  const pendingRes = await verifierAgent.get('/api/verification/pending');
  assert.equal(pendingRes.status, 200);
  assert.equal(pendingRes.body.pending.length, 1);

  const rejVer = await verifierAgent.post(`/api/verification/${complaintId}/reject`).send({
    remarks: 'Edge sealing needs another layer.',
  });
  assert.equal(rejVer.status, 200);
  assert.equal(rejVer.body.complaint.status, 'RETURNED_FOR_REWORK');

  const compRes2 = await workerAgent
    .post(`/api/worker/tasks/${complaintId}/completion`)
    .field('remarks', 'Resealed edges and compacted road surface.')
    .attach('image', pngBuf, { filename: 'repaired2.png', contentType: 'image/png' });
  assert.equal(compRes2.status, 200);

  const appVer = await verifierAgent.post(`/api/verification/${complaintId}/approve`).send({
    remarks: 'Surface level and verified.',
  });
  assert.equal(appVer.status, 200);
  assert.equal(appVer.body.complaint.status, 'RESOLVED');

  // 10. Citizen submits feedback & reopen test
  const fbRes = await citizenAgent.post(`/api/complaints/${complaintId}/feedback`).send({
    rating: 5,
    comment: 'Great repair work!',
    isReopenRequested: false,
  });
  assert.equal(fbRes.status, 201);

  // 11. Escalation engine check on stale SUBMITTED complaint
  const stale = await Complaint.create({
    complaintCode: 'CFX-TEST-STALE',
    citizenId: regRes.body.user.id,
    categoryId: catPothole._id,
    title: 'Stale unassigned road crack',
    description: 'Road crack sitting untouched for 3 hours.',
    latitude: 28.64,
    longitude: 77.22,
    location: { type: 'Point', coordinates: [77.22, 28.64] },
    address: '99 Paharganj Road, New Delhi',
    publicAreaLabel: 'Paharganj, New Delhi',
    status: 'SUBMITTED',
    updatedAt: new Date(Date.now() - 3 * 3600 * 1000),
  });
  // Force backdated updatedAt via raw update
  await Complaint.collection.updateOne(
    { _id: stale._id },
    { $set: { updatedAt: new Date(Date.now() - 3 * 3600 * 1000) } }
  );
  const escResult = await evaluateEscalations();
  assert.ok(escResult.escalatedCount >= 1);
  const updatedStale = await Complaint.findById(stale._id);
  assert.equal(updatedStale.isOverdue, true);
  assert.equal(updatedStale.status, 'ESCALATED');

  // 12. Dashboard statistics reflect live DB records
  const adminDash = await adminAgent.get('/api/admin/dashboard');
  assert.equal(adminDash.status, 200);
  assert.ok(adminDash.body.stats.totalComplaints >= 3);
  assert.equal(adminDash.body.stats.resolvedComplaints, 1);

  const pubStats = await request(app).get('/api/analytics/public-overview');
  assert.equal(pubStats.status, 200);
  assert.ok(pubStats.body.mapPoints.length >= 1);
  // Ensure no citizen private email or exact street number leaks on public mapPoints
  assert.equal(pubStats.body.mapPoints[0].citizenId, undefined);
  assert.equal(pubStats.body.mapPoints[0].address, undefined);
});
