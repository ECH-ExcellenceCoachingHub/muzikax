"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
var mongoose_1 = require("mongoose");
var UserSchema = new mongoose_1.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true, // This creates the unique index
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true,
        minlength: 6
    },
    // Bumped when the password changes: tokens issued before that stop working
    tokenVersion: {
        type: Number,
        default: 0
    },
    role: {
        type: String,
        enum: ['fan', 'creator', 'admin'],
        default: 'fan'
    },
    creatorType: {
        type: String,
        enum: ['artist', 'dj', 'producer', null],
        default: null
    },
    avatar: {
        type: String,
        default: ''
    },
    bio: {
        type: String,
        default: ''
    },
    genres: {
        type: [String],
        default: []
    },
    socials: {
        facebook: String,
        twitter: String,
        instagram: String,
        youtube: String,
        soundcloud: String
    },
    followersCount: {
        type: Number,
        default: 0
    },
    favorites: {
        type: [mongoose_1.Schema.Types.ObjectId],
        ref: 'Track',
        default: []
    },
    playlists: {
        type: [mongoose_1.Schema.Types.ObjectId],
        ref: 'Playlist',
        default: []
    },
    recentlyPlayed: {
        type: [{
                trackId: {
                    type: mongoose_1.Schema.Types.ObjectId,
                    ref: 'Track',
                    required: true
                },
                playedAt: {
                    type: Date,
                    default: Date.now
                }
            }],
        default: []
    },
    following: {
        type: [mongoose_1.Schema.Types.ObjectId],
        ref: 'User',
        default: []
    },
    whatsappContact: {
        type: String,
        default: ''
    },
    googleId: {
        type: String,
        default: null
    },
    // Two-Factor Authentication fields
    is2FAEnabled: {
        type: Boolean,
        default: false
    },
    twoFactorSecret: {
        type: String,
        select: false // Don't return this field by default
    },
    // Password reset fields
    resetPasswordToken: {
        type: String,
        select: false
    },
    resetPasswordExpires: {
        type: Date,
        select: false
    },
    // Notification preferences
    emailNotifications: {
        newTrackFromFollowing: {
            type: Boolean,
            default: true
        },
        newPlaylist: {
            type: Boolean,
            default: true
        },
        trendingOfWeek: {
            type: Boolean,
            default: true
        },
        recommendedArtists: {
            type: Boolean,
            default: true
        },
        accountUpdates: {
            type: Boolean,
            default: true
        }
    },
    lastEmailSent: {
        newTrack: Date,
        playlist: Date,
        trending: Date,
        recommendations: Date
    }
}, {
    timestamps: true,
    suppressReservedKeysWarning: true
});
// Email already has unique: true which creates the index automatically
module.exports = mongoose_1.default.model('User', UserSchema);
