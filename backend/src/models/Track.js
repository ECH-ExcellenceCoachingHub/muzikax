"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const mongoose_1 = __importStar(require("mongoose"));
const TrackSchema = new mongoose_1.Schema({
    creatorId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    creatorType: {
        type: String,
        enum: ['artist', 'dj', 'producer'],
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    description: {
        type: String,
        default: ''
    },
    audioURL: {
        type: String,
        required: true
    },
    audioVariants: {
        low: { type: String, default: '' },    // 96kbps ogg
        medium: { type: String, default: '' }, // 160kbps ogg
        high: { type: String, default: '' },   // 320kbps ogg
        m4a: { type: String, default: '' }     // aac
    },
    // Where a paid track's audio was before it moved to private storage
    // (utils/paidAudioStorage.js). Kept so the move can be undone; never sent to clients.
    originalAudioURL: { type: String, select: false },
    originalAudioVariants: {
        type: { low: String, medium: String, high: String, m4a: String },
        select: false
    },
    // Short clip of a paid track that anyone may hear (see utils/trackPreview.js).
    // The full audioURL is only given to the owner, admins and buyers.
    previewURL: {
        type: String,
        default: ''
    },
    // Listeners' players report tracks that fail to play. Reports only flag the
    // track for an admin; they never delete it (that endpoint is public).
    playbackErrorReports: {
        type: Number,
        default: 0
    },
    lastPlaybackErrorAt: {
        type: Date
    },
    coverURL: {
        type: String,
        default: ''
    },
    genre: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['song', 'beat', 'mix'],
        required: true
    },
    paymentType: {
        type: String,
        enum: ['free', 'paid'],
        default: 'free'
    },
    price: {
        type: Number,
        default: 0
    },
    currency: {
        type: String,
        default: 'RWF'
    },
    plays: {
        type: Number,
        default: 0
    },
    uniquePlays: {
        type: Number,
        default: 0
    },
    likes: {
        type: Number,
        default: 0
    },
    shares: {
        type: Number,
        default: 0
    },
    reposts: {
        type: Number,
        default: 0
    },
    playlistAdditions: {
        type: Number,
        default: 0
    },
    comments: [{
            type: mongoose_1.Schema.Types.ObjectId,
            ref: 'Comment'
        }],
    albumId: {
        type: mongoose_1.Schema.Types.ObjectId,
        ref: 'Album'
    },
    releaseDate: {
        type: Date,
        required: false
    },
    collaborators: [{
        type: String
    }],
    copyrightAccepted: {
        type: Boolean,
        required: true,
        default: false
    },
    // STEM separation fields
    hasStems: {
        type: Boolean,
        default: false
    },
    stemProcessingStatus: {
        type: String,
        enum: ['pending', 'processing', 'completed', 'failed'],
        default: 'pending'
    },
    stemProgress: {
        type: Number,
        default: 0,
        min: 0,
        max: 100
    },
    isPublic: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});
// Indexes for better query performance
TrackSchema.index({ creatorId: 1 });
TrackSchema.index({ genre: 1 });
TrackSchema.index({ type: 1 });
TrackSchema.index({ albumId: 1 });
TrackSchema.index({ createdAt: -1 }); // For sorting by newest
TrackSchema.index({ plays: -1 }); // For chart queries
TrackSchema.index({ likes: -1 }); // For chart queries
TrackSchema.index({ shares: -1 }); // For chart queries

// STEM processing indexes
TrackSchema.index({ hasStems: 1 });
TrackSchema.index({ stemProcessingStatus: 1 });
TrackSchema.index({ isPublic: 1 });

// Cut the preview of a paid track in the background once it is saved
// (lazy require: utils/trackPreview requires this model)
TrackSchema.post('save', function (doc) {
    try {
        require('../utils/trackPreview').queuePreview(doc);
    }
    catch (err) {
        console.warn('Could not queue track preview:', err.message);
    }
});
// Price or audio may have changed: the paid-audio guard reloads its list of paid tracks
const invalidatePaidAudioCache = () => {
    try {
        require('../middleware/paidAudioGuard').invalidatePaidTracks();
    }
    catch (err) { /* guard not loaded (scripts) */ }
};
// ---- Audio URLs must point at storage we trust ----
// The server fetches these URLs (streaming, previews, stems). A free-form value would let
// a creator make it fetch internal services, or, before this check, read server files.
const { AUDIO_URL_MESSAGE, isBadAudioUrl, assertAudioUpdateAllowed } = require('../utils/audioUrlAllowlist');
TrackSchema.path('audioURL').validate((value) => !isBadAudioUrl(value), AUDIO_URL_MESSAGE);
for (const key of ['low', 'medium', 'high', 'm4a']) {
    TrackSchema.path(`audioVariants.${key}`).validate((value) => !isBadAudioUrl(value), AUDIO_URL_MESSAGE);
}
// Updates skip schema validators unless runValidators is set: check them here too
TrackSchema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], function () {
    assertAudioUpdateAllowed(this.getUpdate());
});

const PAID_AUDIO_FIELDS = ['paymentType', 'price', 'audioURL', 'audioVariants'];
TrackSchema.pre('save', function () {
    // Remember before saving whether price/audio changed (isModified is reset afterwards)
    this.$locals.paidAudioChanged = this.isNew || PAID_AUDIO_FIELDS.some((f) => this.isModified(f));
});
TrackSchema.post('save', function (doc) {
    if (doc.$locals && doc.$locals.paidAudioChanged) {
        invalidatePaidAudioCache();
        queuePrivateAudio([doc._id]);
    }
});
// Paid tracks keep their full audio in private storage only (utils/paidAudioStorage.js)
function queuePrivateAudio(ids) {
    try {
        const { queueMoveToPrivate } = require('../utils/paidAudioStorage');
        ids.forEach(queueMoveToPrivate);
    }
    catch (err) {
        console.warn('Could not queue private audio move:', err.message);
    }
}
TrackSchema.post(['findOneAndUpdate', 'updateOne', 'updateMany'], function () {
    // Only updates that touch price or audio (not play counts, likes...)
    const update = this.getUpdate() || {};
    const touched = [update, update.$set || {}, update.$unset || {}]
        .some((u) => Object.keys(u).some((k) => PAID_AUDIO_FIELDS.some((f) => k === f || k.startsWith(`${f}.`))));
    if (touched) {
        invalidatePaidAudioCache();
        // Find the paid tracks this update touched and make sure their audio is private
        this.model.find({ ...this.getFilter(), paymentType: 'paid' }).select('_id').lean()
            .then((docs) => queuePrivateAudio(docs.map((d) => d._id)))
            .catch(() => { });
    }
});
TrackSchema.index({ paymentType: 1 });
const TrackModel = mongoose_1.default.model('Track', TrackSchema);
module.exports = TrackModel;