const express = require('express');
const {
  getAdminAnalytics,
  getSystemStatus,
  searchUsers,
  getPlatformStats,
  getUserStats,
  getContentStats,
  getUserById,
  updateUserRole,
  deleteUser,
  getGeographicDistribution,
  getPlayHistory,
  getHomepageContent,
  updateHomepageContent,
  reorderSlides,
  addSlide,
  updateSlide,
  deleteSlide
} = require('../controllers/adminController');

// Import admin playlist routes
const adminPlaylistRoutes = require('./admin/playlistRoutes');
const { protect, admin } = require('../utils/jwt');

console.log('Loading admin routes...');

const router = express.Router();


// Add logging for each route

// Get homepage content (PUBLIC - no auth required) - MUST be BEFORE protect middleware
router.route('/homepage')
  .get((_req, res) => {
    getHomepageContent(_req, res);
  });

// All other admin routes require authentication and admin role
console.log('Applying protect and admin middleware to protected routes...');
router.use(protect, (req, res, next) => {
  console.log('Protect middleware passed for protected routes');
  admin(req, res, next);
});

// Read-only configuration / health overview (settings page, charts page)
router.get('/system-status', getSystemStatus);

// Get admin dashboard analytics
router.route('/analytics')
  .get((_req, res) => {
    getAdminAnalytics(_req, res);
  });

// Search users with filters
router.route('/users/search')
  .get((_req, res) => {
    searchUsers(_req, res);
  });

// Get platform statistics
router.route('/platform-stats')
  .get((_req, res) => {
    getPlatformStats(_req, res);
  });

// Get user statistics
router.route('/user-stats')
  .get((_req, res) => {
    getUserStats(_req, res);
  });

// Get content statistics
router.route('/content-stats')
  .get((_req, res) => {
    getContentStats(_req, res);
  });

// Get user by ID
router.route('/users/:id')
  .get((req, res) => {
    getUserById(req, res);
  })
  .put((req, res) => {
    updateUserRole(req, res);
  })
  .delete((req, res) => {
    deleteUser(req, res);
  });

// Get geographic distribution of listeners
router.route('/geographic-distribution')
  .get((req, res) => {
    getGeographicDistribution(req, res);
  });

// Get play history over time
router.route('/play-history')
  .get((req, res) => {
    getPlayHistory(req, res);
  });

// Homepage content management routes (protected - admin only)
router.route('/homepage')
  .put((req, res) => {
    updateHomepageContent(req, res);
  });

router.route('/homepage/reorder')
  .put((req, res) => {
    reorderSlides(req, res);
  });

router.route('/homepage/slides')
  .post((req, res) => {
    addSlide(req, res);
  });

router.route('/homepage/slides/:slideId')
  .put((req, res) => {
    updateSlide(req, res);
  })
  .delete((req, res) => {
    deleteSlide(req, res);
  });

// Admin playlist management routes
router.use('/playlists', adminPlaylistRoutes);


module.exports = router;