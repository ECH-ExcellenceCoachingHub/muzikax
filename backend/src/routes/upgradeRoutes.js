const express = require('express');
const { upgradeToCreator } = require('../controllers/upgradeController');
const { protect } = require('../utils/jwt');

console.log('UPGRADE ROUTES FILE LOADED');

const router = express.Router();

console.log('SETTING UP UPGRADE ROUTES');


// Simple test route without authentication
router.get('/test', (_req, res) => {
  res.json({ message: 'Upgrade routes are working' });
});

// User route for upgrading to creator (no admin required)
router.route('/to-creator')
  .put((req, res, next) => {
    console.log('Request headers:', req.headers);
    
    // Check if authorization header exists
    if (!req.headers.authorization) {
      console.log('No authorization header found');
      return res.status(401).json({ message: 'Authorization header missing' });
    }
    
    protect(req, res, (err) => {
      if (err) {
        console.log('Protect middleware error:', err);
        return next(err);
      }
      console.log('Protect middleware passed, calling upgradeToCreator');
      console.log('User in request:', req.user);
      upgradeToCreator(req, res);
      // Return undefined to satisfy JavaScript
      return undefined;
    });
    // Return undefined to satisfy JavaScript
    return undefined;
  }); // Users can upgrade themselves

module.exports = router;