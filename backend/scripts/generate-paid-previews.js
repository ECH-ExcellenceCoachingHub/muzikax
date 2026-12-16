/**
 * Cut preview clips for existing paid tracks that do not have one yet.
 * Previews are also made on demand, so this only saves the first listeners a wait.
 *
 *   node scripts/generate-paid-previews.js
 *
 * Needs MONGO_URI, AWS credentials and ffmpeg on PATH.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Track = require('../src/models/Track');
const { ensurePreview } = require('../src/utils/trackPreview');

(async () => {
  await connectDB();
  const tracks = await Track.find({
    paymentType: 'paid',
    $or: [{ previewURL: { $exists: false } }, { previewURL: '' }]
  }).select('title audioURL previewURL paymentType');

  console.log(`${tracks.length} paid track(s) without a preview`);
  let ok = 0;
  for (const track of tracks) {
    try {
      await ensurePreview(track);
      ok += 1;
      console.log(`  ✓ ${track.title}`);
    } catch (err) {
      console.log(`  ✗ ${track.title}: ${err.message}`);
    }
  }
  console.log(`Done: ${ok}/${tracks.length} previews created`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
