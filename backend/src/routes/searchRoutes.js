const express = require('express');
const { searchAll, suggest } = require('../controllers/searchController');

const router = express.Router();

// Suggestions while typing (names only, small and fast)
router.route('/suggest').get(suggest);

// Search across all content types
router.route('/').get(searchAll);

module.exports = router;
