const bcrypt = require('bcrypt');
const { User, Notification } = require('../models');
const { sanitizeText } = require('../utils/validate');
const { logAudit } = require('../utils/audit');

async function register(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.fullName, 120);
    const email = sanitizeText(req.body.email, 160).toLowerCase();
    const password = String(req.body.password || '');
    const phone = sanitizeText(req.body.phone || '', 30);

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ success: false, message: 'Full name must be at least 2 characters.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Valid email address is required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Public registration strictly creates CITIZEN accounts only
    const user = await User.create({
      fullName,
      email,
      passwordHash,
      phone,
      role: 'CITIZEN',
    });

    req.session.userId = user._id.toString();
    await logAudit({
      actorId: user._id,
      action: 'CITIZEN_REGISTERED',
      entityType: 'User',
      entityId: user._id,
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = sanitizeText(req.body.email, 160).toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email }).populate('departmentId', 'name code');
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    req.session.userId = user._id.toString();
    await logAudit({
      actorId: user._id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

function logout(req, res) {
  if (!req.session) {
    return res.json({ success: true, message: 'Logged out.' });
  }
  req.session.destroy(() => {
    res.clearCookie('civicfix.sid');
    return res.json({ success: true, message: 'Logged out successfully.' });
  });
}

async function me(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated.' });
    }
    const unreadNotifications = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
    });
    return res.json({
      success: true,
      user: req.user.toSafeJSON(),
      unreadNotifications,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, logout, me };
