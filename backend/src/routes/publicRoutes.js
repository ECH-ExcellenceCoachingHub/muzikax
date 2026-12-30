const express = require('express');
const { 
  getPublicCreators,
  getPublicCreatorProfile,
  getPublicCreatorStats
} = require('../controllers/publicController');

console.log('PUBLIC ROUTES FILE LOADED');

const router = express.Router();

console.log('SETTING UP PUBLIC ROUTES');


// Health check for public routes
router.get('/health', (_req, res) => {
  res.json({ message: 'Public routes are working' });
});

// Public endpoints for creators - no authentication required
router.get('/creators', (req, res, next) => {
  getPublicCreators(req, res).catch(next);
});

router.get('/creators/:id', (req, res, next) => {
  getPublicCreatorProfile(req, res).catch(next);
});

router.get('/creators/:id/stats', (req, res, next) => {
  getPublicCreatorStats(req, res).catch(next);
});

module.exports = router;