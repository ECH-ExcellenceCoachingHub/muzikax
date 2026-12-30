const express = require('express');
const { addFavorite, removeFavorite, getFavorites } = require('../../controllers/favoritePlaylistController');
const { protect } = require('../../utils/jwt');

console.log('FAVORITE ROUTES FILE LOADED');

const router = express.Router();

console.log('SETTING UP FAVORITE ROUTES');


// User routes for favorites - accessible to authenticated users
router.route('/')
  .post(protect, addFavorite)
  .delete(protect, removeFavorite)
  .get(protect, getFavorites);

module.exports = router;