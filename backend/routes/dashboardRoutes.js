const express = require('express');
const { getDashboardSummary, getReports } = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/summary', getDashboardSummary);
router.get('/reports', getReports);

module.exports = router;
