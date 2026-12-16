require('dotenv').config();
// Refuse to start without real JWT secrets (no guessable fallback)
require('./src/utils/jwt').assertJwtSecrets();
const app = require('./src/app');
const connectDB = require('./src/config/db');

const startServer = async () => {
  try {
    await connectDB();
    const PORT = process.env.PORT || 5000;
    
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();