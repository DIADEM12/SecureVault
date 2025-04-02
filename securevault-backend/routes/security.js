// routes/security.js
const express = require('express');
const router = express.Router();
const securityController = require('../controllers/securityController');
const { authenticateToken } = require('../middleware/authMiddleware'); // Updated import

router.get('/overview', authenticateToken, securityController.getSecurityOverview);
router.get('/events', authenticateToken, securityController.getSecurityEvents);
router.get('/check-breaches', authenticateToken, securityController.checkForBreaches);
router.get('/password-health', authenticateToken, securityController.getPasswordHealth);
router.post('/generate-password', authenticateToken, securityController.generateNewPassword);
router.post('/report-issue', authenticateToken, securityController.reportSecurityIssue);

module.exports = router;