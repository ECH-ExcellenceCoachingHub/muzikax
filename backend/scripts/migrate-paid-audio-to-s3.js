/**
 * Move the full audio of existing paid tracks into the private S3 bucket.
 *
 *   node scripts/migrate-paid-audio-to-s3.js            dry run: lists what would move
 *   node scripts/migrate-paid-audio-to-s3.js --apply    copies the files and updates the tracks
 *   node scripts/migrate-paid-audio-to-s3.js --undo     points tracks back at their original URLs
 *
 * New paid tracks are moved automatically when saved (see utils/paidAudioStorage.js).
 * The original files on Uploadcare/Drive are NOT deleted: remove them there once you have
 * checked the tracks play, or they stay downloadable by anyone who has the old link.
 */
const path = require('path');
process.chdir(path.join(__dirname, '..'));
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const Track = require('../src/models/Track');
const { publicAudioOf, moveToPrivateStorage } = require('../src/utils/paidAudioStorage');

const mode = process.argv.includes('--apply') ? 'apply' : process.argv.includes('--undo') ? 'undo' : 'dry-run';

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  if (mode === 'undo') {
    const moved = await Track.find({ originalAudioURL: { $exists: true, $ne: null } })
      .select('+originalAudioURL +originalAudioVariants title').lean();
    for (const t of moved) {
      const set = { audioURL: t.originalAudioURL };
      for (const [key, url] of Object.entries(t.originalAudioVariants || {})) if (url) set[`audioVariants.${key}`] = url;
      await Track.updateOne({ _id: t._id }, { $set: set, $unset: { originalAudioURL: 1, originalAudioVariants: 1 } });
      console.log(`restored  ${t._id}  ${t.title}`);
    }
    console.log(`${moved.length} track(s) restored`);
    return;
  }

  const paid = await Track.find({ paymentType: 'paid' }).select('title audioURL audioVariants').lean();
  const todo = paid.map((t) => ({ t, pending: publicAudioOf(t) })).filter((x) => x.pending.length);
  console.log(`${paid.length} paid track(s), ${todo.length} with public audio (${mode})`);

  let ok = 0;
  let failed = 0;
  for (const { t, pending } of todo) {
    const label = `${t._id}  ${t.title}`;
    if (mode === 'dry-run') {
      console.log(`would move  ${label}: ${pending.map((p) => `${p.field} (${new URL(p.url).hostname})`).join(', ')}`);
      continue;
    }
    try {
      const r = await moveToPrivateStorage(t._id);
      if (r.moved.length) {
        ok++;
        const mb = (r.moved.reduce((s, m) => s + m.bytes, 0) / 1048576).toFixed(1);
        console.log(`moved      ${label}: ${r.moved.map((m) => m.field).join(', ')} (${mb} MB)`);
      } else {
        console.log(`skipped    ${label}: ${r.skipped}`);
      }
    } catch (err) {
      failed++;
      console.error(`FAILED     ${label}: ${err.message}`);
    }
  }
  if (mode === 'apply') console.log(`done: ${ok} moved, ${failed} failed`);
  else console.log('Dry run only. Run with --apply to move them.');
})()
  .catch((err) => { console.error('Migration error:', err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
