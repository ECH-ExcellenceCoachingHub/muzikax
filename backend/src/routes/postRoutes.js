const express = require('express');
const {
  createPost,
  getPosts,
  likePost,
  addCommentToPost,
  getPostComments,
  sharePost,
  getPostStats
} = require('../controllers/postController');
const { protect } = require('../utils/jwt');

console.log('POST ROUTES FILE LOADED');

const router = express.Router();

console.log('SETTING UP POST ROUTES');


// Create a new post (authenticated users only)
router.post('/', protect, (req, res, next) => {
  createPost(req, res).catch(next);
});

// Get all posts (publicly accessible)
router.get('/', (req, res, next) => {
  getPosts(req, res).catch(next);
});

// Like/unlike a post (authenticated users only)
router.post('/:id/like', protect, (req, res, next) => {
  likePost(req, res).catch(next);
});

// Add a comment to a post (authenticated users only)
router.post('/:id/comment', protect, (req, res, next) => {
  console.log('Post ID:', req.params.id);
  addCommentToPost(req, res).catch(next);
});

// Get comments for a post (publicly accessible)
router.get('/:id/comments', (req, res, next) => {
  console.log('Post ID:', req.params.id);
  console.log('Full URL:', req.originalUrl);
  console.log('Params:', req.params);
  getPostComments(req, res).catch(next);
});

// Share a post (authenticated users only)
router.post('/:id/share', protect, (req, res, next) => {
  console.log('Post ID:', req.params.id);
  sharePost(req, res).catch(next);
});

// Get post statistics (publicly accessible)
router.get('/stats', (req, res, next) => {
  getPostStats(req, res).catch(next);
});


module.exports = router;