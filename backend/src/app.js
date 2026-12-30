const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const geoip = require('geoip-lite');
const authRoutes = require('./routes/authRoutes');
const trackRoutes = require('./routes/trackRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');
const upgradeRoutes = require('./routes/upgradeRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const creatorRoutes = require('./routes/creatorRoutes');
const albumRoutes = require('./routes/albumRoutes');
const commentRoutes = require('./routes/commentRoutes'); // Add comment routes
const eventRoutes = require('./routes/eventRoutes'); // Add event routes
const { protect } = require('./utils/jwt');
const { updateOwnProfile } = require('./controllers/profileController');
const publicRoutes = require('./routes/publicRoutes');

// Import the new feature routes
const favoriteRoutes = require('./routes/features/favoriteRoutes');
const playlistRoutes = require('./routes/features/playlistRoutes');
const recentlyPlayedRoutes = require('./routes/recentlyPlayedRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const postRoutes = require('./routes/postRoutes');

// Import public playlist routes
const publicPlaylistRoutes = require('./routes/public/playlistRoutes');

// Import WhatsApp routes
const whatsappRoutes = require('./routes/whatsappRoutes');

// Import search routes
const searchRoutes = require('./routes/searchRoutes');

// Import following routes
const followingRoutes = require('./routes/followingRoutes');

// Import report routes
const reportRoutes = require('./routes/reportRoutes');

// Import community feature routes
const communityPostRoutes = require('./routes/communityPostRoutes');
const communityCommentRoutes = require('./routes/communityCommentRoutes');
const circleRoutes = require('./routes/circleRoutes');
const challengeRoutes = require('./routes/challengeRoutes');
const liveRoomRoutes = require('./routes/liveRoomRoutes');

// Import monetization routes
const monetizationRoutes = require('./routes/monetizationRoutes');

// Import notification routes
const notificationRoutes = require('./routes/notificationRoutes');

// Import push notification routes
const pushNotificationRoutes = require('./routes/pushNotificationRoutes');

// Import payment routes
const paymentRoutes = require('./routes/paymentRoutes');

// Import withdrawal routes
const withdrawalRoutes = require('./routes/withdrawalRoutes');

// Import contact message routes
const contactMessageRoutes = require('./routes/contactMessageRoutes');

// Import audio proxy routes
const audioProxyRoutes = require('./routes/audioProxyRoutes');

// Import chart routes
const chartRoutes = require('./routes/chartRoutes');

// Import AI music assistant routes
const aiRoutes = require('./routes/aiRoutes');

// Load env vars
dotenv.config();

// Update geoip-lite database
try {
  geoip.reloadDataSync();
  console.log('GeoIP database updated successfully');
} catch (error) {
  console.error('Failed to update GeoIP database:', error);
}

const app = express();

// Behind Render's load balancer: take the client IP/protocol from X-Forwarded-*.
// Without this req.ip is the proxy's address, so geo stats and per-IP fraud
// checks see every listener as the same machine. TRUST_PROXY = number of proxy hops.
app.set('trust proxy', Number(process.env.TRUST_PROXY || 1));



// Middleware
// Configure helmet with options that allow OAuth flows
app.use(helmet({
  crossOriginOpenerPolicy: {
    policy: 'same-origin-allow-popups'
  },
  crossOriginResourcePolicy: {
    policy: 'cross-origin'
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      frameAncestors: ["'self'"],
      childSrc: ["'self'", "https://accounts.google.com"],
      scriptSrc: ["'self'", "https://accounts.google.com", "https://apis.google.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "https://accounts.google.com", "https://www.googleapis.com"]
    }
  },
  crossOriginEmbedderPolicy: {
    policy: 'unsafe-none'
  }
}));

// Enable CORS for specific origins
const allowedOrigins = process.env.CORS_ORIGIN ? 
  process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()) : 
  [
    'https://muzikax.com',            // Production frontend
    'https://www.muzikax.com',        // Production domain (without trailing slash)
    'https://www.muzikax.com/',       // Production domain (with trailing slash)
    'https://muzikaxbackend.onrender.com', // Production backend
    'https://muzikax.vercel.app',     // Legacy domain
    'http://localhost:3000',          // Local development
    'http://localhost:3001',          // Alternative local development
    'http://localhost:8080',          // Alternative local development
    'https://localhost:3000',         // HTTPS local development
    'https://localhost:3001',         // HTTPS alternative local development
  ];

const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    // Check if origin matches any allowed origins (handle both with and without trailing slashes)
    const isAllowed = allowedOrigins.some(allowedOrigin => {
      // Normalize both origins by removing trailing slashes for comparison
      const normalizedOrigin = origin.replace(/\/+$/, '');
      const normalizedAllowed = allowedOrigin.replace(/\/+$/, '');
      return normalizedOrigin === normalizedAllowed;
    });
    
    if (isAllowed) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked request from origin: ${origin}`);
      callback(null, false); // Don't throw error, just deny the request
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
  exposedHeaders: ['Authorization', 'Content-Range', 'X-Content-Range'],
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-HTTP-Method-Override', 'X-Requested-By']
};
app.use(cors(corsOptions));

// Logged URLs never show secrets: the ITEC Pay webhook carries ?secret=...
morgan.token('url', (req) =>
  (req.originalUrl || req.url).replace(/([?&](?:secret|token|key)=)[^&]*/gi, '$1[redacted]'));
app.use(morgan('dev'));
// Files go straight to S3 or through multer; the largest JSON body is a ~80 KB video thumbnail
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ limit: '2mb', extended: true }));

// Responses that carry a refresh token also set it as an httpOnly cookie
app.use(require('./middleware/refreshCookie').refreshCookie);

// Never send the full audio of paid tracks to people who have not bought them
app.use(require('./middleware/paidAudioGuard'));

// Rate limits on abusable endpoints (see middleware/rateLimits.js)
const limits = require('./middleware/rateLimits');
app.use('/api/auth/login', limits.login);
app.use('/api/auth/google', limits.login);
app.use('/api/auth/register', limits.register);
app.use('/api/auth/forgot-password', limits.passwordReset);
app.use('/api/auth/reset-password', limits.passwordReset);
app.use('/api/auth/2fa/verify', limits.otpVerify);
app.use('/api/auth/2fa/request', limits.otpSend);
app.use('/api/auth/2fa/resend', limits.otpSend);
app.use('/api/auth/refresh-token', limits.refreshToken);
app.use('/api/contact-messages/submit', limits.contact);
app.use('/api/ai', limits.ai);
app.use('/api/tracks/:id/play', limits.plays);
app.use('/api/albums/:id/play', limits.plays);
app.use('/api/upload', limits.uploads);
app.use('/api/payments/request', limits.payments);
app.use('/api/withdrawals/request', limits.withdrawals);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/tracks', trackRoutes);
// DJ mode: recorded mixes + live sets
app.use('/api/dj', require('./routes/djRoutes'));
app.use('/api/users', userRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/playlists', playlistRoutes);
app.use('/api/recently-played', recentlyPlayedRoutes);
app.use('/api/recommendations', recommendationRoutes);

// Public routes: accessible to everyone
app.use('/api/public', publicRoutes);
app.use('/api/public', require('./routes/publicUserRoutes'));
app.use('/api/public/playlists', publicPlaylistRoutes);

app.use('/api/upgrade', upgradeRoutes);
app.use('/api/creator', creatorRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/albums', albumRoutes);
app.use('/api/comments', commentRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/following', followingRoutes);
app.use('/api/reports', reportRoutes);

// Community
app.use('/api/community/posts', communityPostRoutes);
app.use('/api/community/comments', communityCommentRoutes);
app.use('/api/community/circles', circleRoutes);
app.use('/api/community/challenges', challengeRoutes);
app.use('/api/community/liverooms', liveRoomRoutes);
app.use('/api/community/chats', require('./routes/chatRoutes'));

app.use('/api/monetization', monetizationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/push-notifications', pushNotificationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/withdrawals', withdrawalRoutes);
app.use('/api/contact-messages', contactMessageRoutes);
app.use('/api/audio-proxy', audioProxyRoutes);
app.use('/api/charts', chartRoutes);
app.use('/api/ai', aiRoutes);

// Profile update lives here (not in a router) to avoid 404 issues
app.put('/api/profile/me', protect, updateOwnProfile);

// Health check
app.get('/health', (_req, res) => {
  res.status(200).json({
    message: 'OK',
    timestamp: new Date().toISOString(),
    status: 'healthy',
    uptime: process.uptime()
  });
});

// Error handler
app.use((err, _req, res, _next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  res.status(statusCode);
  res.json({
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  });
});

// 404 handler for unmatched routes
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

module.exports = app;