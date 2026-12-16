const express = require('express');
const multer = require('multer');
const { uploadTrack, protect } = require('../controllers/uploadController');
const { creator } = require('../utils/jwt');
const { getSignedUrl, proxyUpload } = require('../controllers/s3UploadController');
const { uploadFile } = require('../controllers/uploadCloudFrontController');

const router = express.Router();

// Multer storage for proxy uploads (memory storage).
// Files are held in RAM, so cap the size: without a limit one request could
// exhaust the server's memory. 300 MB covers a ~2h DJ mix at 320 kbps.
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 300);
const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 20 }
});

// Turn multer's size error into a clear 413 instead of a generic 500
const singleFile = (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large (max ${MAX_UPLOAD_MB} MB)`
        : err.message;
      return res.status(status).json({ message });
    }
    if (err) return next(err);
    next();
  });
};

// Get signed URL for S3 upload
router.route('/signed-url').post(protect, getSignedUrl);

// Proxy upload for S3 Express (bypass CORS)
router.route('/proxy-upload').post(protect, singleFile, proxyUpload);

// CloudFront upload route (login required: it writes to our S3 bucket)
router.route('/upload-cloudfront').post(protect, singleFile, uploadFile);

// Protected routes - only creators can upload tracks
router.route('/track').post(protect, creator, uploadTrack);

module.exports = router;