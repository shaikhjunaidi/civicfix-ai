const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  getPublicOverview,
  getAnalyticsOverview,
  getCategoryAnalytics,
  getAreaAnalytics,
  getDepartmentAnalytics,
} = require('../controllers/analyticsController');

const router = express.Router();

router.get('/public-overview', getPublicOverview);

router.get('/overview', requireAuth, getAnalyticsOverview);
router.get('/categories', requireAuth, getCategoryAnalytics);
router.get('/areas', requireAuth, getAreaAnalytics);
router.get('/departments', requireAuth, getDepartmentAnalytics);

module.exports = router;
