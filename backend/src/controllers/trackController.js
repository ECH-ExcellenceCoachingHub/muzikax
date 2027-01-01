"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleInvalidTrack = exports.getTracksFromFollowedArtists = exports.getTracksByType = exports.getTrendingTracks = exports.getMonthlyPopularTracks = exports.incrementPlayCount = exports.deleteTrack = exports.updateTrack = exports.getTracksByAuthUser = exports.getTracksByCreator = exports.getTracksByCreatorSimple = exports.getTrackById = exports.getAllTracks = exports.uploadTrack = void 0;
const Track_1 = require("../models/Track");
const ListenerGeography_1 = require("../models/ListenerGeography");
const User_1 = require("../models/User");
const geoip = require('geoip-lite');
const { isValidObjectId } = require("mongoose");
const { deleteFromS3, getDownloadSignedUrl, signTrackUrls } = require("../utils/s3");
const redisCache = require('../utils/redisCache');
const { literalPattern } = require('../utils/searchText');

// import User from '../models/User'; // Not used in this controller
// Upload track
const uploadTrack = async (req, res) => {
    try {
        const { title, description, genre, type, audioURL, coverURL, releaseDate, collaborators, copyrightAccepted } = req.body;
        const user = req.user;
        
        // Validate required fields
        if (!title || !audioURL) {
            res.status(400).json({ message: 'Title and audio URL are required' });
            return;
        }
        
        // Validate copyright policy acceptance
        if (copyrightAccepted !== true) {
            res.status(400).json({ message: 'Copyright policy must be accepted' });
            return;
        }
        
        const track = await Track_1.create({
            creatorId: user._id,
            creatorType: user.creatorType,
            title,
            description: description || '',
            genre: genre || 'afrobeat',
            type: type || 'song',
            audioURL,
            coverURL: coverURL || '',
            releaseDate: releaseDate || new Date(),
            collaborators: collaborators || [],
            copyrightAccepted: copyrightAccepted
        });
        
        // Sign track URLs
        const signedTrack = await signTrackUrls(track);
        
        res.status(201).json(signedTrack);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.uploadTrack = uploadTrack;
// Get all tracks
const getAllTracks = async (req, res) => {
    try {
        const page = parseInt(req.query['page']) || 1;
        const limit = parseInt(req.query['limit']) || 0; // 0 means no limit
        const skip = (page - 1) * limit;
        
        // Build the query object
        const query = {};
        
        // IMPORTANT: Filter out private tracks (STEM processing) unless user is owner
        // Only show public tracks OR tracks owned by the current user
        const currentUser = req.user;
        if (currentUser) {
            // If user is logged in, show public tracks + their own private tracks
            query.$or = [
                { isPublic: { $ne: false } }, // Public tracks
                { creatorId: currentUser._id } // User's own tracks (even if private)
            ];
        } else {
            // For anonymous users, only show public tracks
            query.isPublic = { $ne: false };
        }
        
        // Search by title
        if (req.query['search']) {
            query.title = { $regex: literalPattern(req.query['search']), $options: 'i' };
        }
        
        // Filter by type
        if (req.query['type'] && req.query['type'] !== 'all') {
            const typeValue = req.query['type'];
            if (typeValue.toLowerCase() === 'beat') {
                query.type = { $in: ['beat', 'beta'] };
            } else {
                query.type = typeValue.toLowerCase();
            }
        }
        
        // Filter by payment type
        if (req.query['paymentType'] && req.query['paymentType'] !== 'all') {
            query.paymentType = req.query['paymentType'];
        }
        
        // Filter by genre
        if (req.query['genre'] && req.query['genre'] !== 'all') {
            query.genre = req.query['genre'];
        }
        
        // Filter by creator type
        if (req.query['creatorType'] && req.query['creatorType'] !== 'all') {
            // We need to join with User collection to filter by creatorType
            const usersWithCreatorType = await User_1.find({ creatorType: req.query['creatorType'] }).select('_id');
            const userIds = usersWithCreatorType.map(user => user._id);
            query.creatorId = { $in: userIds };
        }
        
        // Date range filtering
        if (req.query['dateFrom'] || req.query['dateTo']) {
            query.createdAt = {};
            if (req.query['dateFrom']) {
                query.createdAt.$gte = new Date(req.query['dateFrom']);
            }
            if (req.query['dateTo']) {
                query.createdAt.$lte = new Date(req.query['dateTo']);
            }
        }
        
        // Play count filtering
        if (req.query['playCountFilter'] && req.query['playCountFilter'] !== 'all') {
            const playFilter = req.query['playCountFilter'];
            switch (playFilter) {
                case 'high':
                    query.plays = { $gt: 1000 };
                    break;
                case 'medium':
                    query.plays = { $gte: 100, $lte: 1000 };
                    break;
                case 'low':
                    query.plays = { $lt: 100 };
                    break;
                case 'new':
                    query.plays = { $lt: 10 };
                    break;
            }
        }
        
        // Like count filtering
        if (req.query['likeCountFilter'] && req.query['likeCountFilter'] !== 'all') {
            const likeFilter = req.query['likeCountFilter'];
            switch (likeFilter) {
                case 'popular':
                    query.likes = { $gt: 100 };
                    break;
                case 'moderate':
                    query.likes = { $gte: 10, $lte: 100 };
                    break;
                case 'low':
                    query.likes = { $lt: 10 };
                    break;
            }
        }
        
        // Build sort object
        let sortObj = {};
        const sortBy = req.query['sortBy'] || 'createdAt';
        const sortOrder = req.query['sortOrder'] || 'desc';
        
        switch (sortBy) {
            case 'plays':
                sortObj.plays = sortOrder === 'desc' ? -1 : 1;
                break;
            case 'likes':
                sortObj.likes = sortOrder === 'desc' ? -1 : 1;
                break;
            case 'title':
                sortObj.title = sortOrder === 'desc' ? -1 : 1;
                break;
            default: // createdAt
                sortObj.createdAt = sortOrder === 'desc' ? -1 : 1;
                break;
        }
        
        // Create cache key (only for simple queries without authentication)
        const cacheKey = !currentUser && limit > 0 && limit <= 50 ? 
            `tracks:all:${page}:${limit}:${sortBy}:${sortOrder}` : null;
        
        // Try cache first for public requests
        if (cacheKey) {
            const cachedData = await redisCache.get(cacheKey);
            if (cachedData) {
                console.log('📦 Cache hit: All tracks');
                return res.json(cachedData);
            }
        }
        
        const trackQuery = Track_1.find(query)
            .populate('creatorId', 'name avatar creatorType')
            .sort(sortObj);
            
        // Only apply skip and limit if limit > 0
        if (limit > 0) {
            trackQuery.skip(skip).limit(limit);
        }
        
        const tracks = await trackQuery;
            
        // Ensure all tracks have proper paymentType values and sign URLs
        const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
            // Convert Mongoose document to plain object to ensure all fields are accessible
            const trackObj = track.toObject ? track.toObject() : track;
            
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            return await signTrackUrls(trackObj);
        }));
        
        const total = await Track_1.countDocuments(query);
        const response = {
            tracks: tracksWithDefaults,
            page,
            pages: Math.ceil(total / limit),
            total
        };
        
        // Cache the response for public requests
        if (cacheKey) {
            await redisCache.set(cacheKey, response, 900); // 15 minutes
        }
        
        res.json(response);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getAllTracks = getAllTracks;
// Get track by ID
const getTrackById = async (req, res) => {
    try {
        const trackId = req.params['id'];
        
        // Validate that we have a track ID
        if (!trackId || trackId === 'undefined') {
            console.error('Invalid track ID received:', trackId);
            res.status(400).json({ message: 'Invalid track ID' });
            return;
        }
        
        const track = await Track_1.findById(trackId)
            .populate('creatorId', 'name avatar whatsappContact');
        if (!track) {
            res.status(404).json({ message: 'Track not found' });
            return;
        }
        
        // Convert Mongoose document to plain object to ensure all fields are accessible
        const trackObj = track.toObject ? track.toObject() : track;
        
        // Ensure paymentType defaults to 'free' if not present
        if (!trackObj.paymentType) {
            trackObj.paymentType = 'free';
        }
        
        // Sign track URLs
        const signedTrack = await signTrackUrls(trackObj);
        
        res.json(signedTrack);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTrackById = getTrackById;
// Get all tracks by creator (without pagination)
const getTracksByCreatorSimple = async (req, res) => {
    try {
        const creatorId = req.params['creatorId'];
        
        if (!creatorId) {
            res.status(400).json({ message: 'Creator ID is required' });
            return;
        }
        
        let actualCreatorId;
        
        // Check if the ID is a valid ObjectId format
        const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(creatorId);
        if (isValidObjectId) {
            // If it's a valid ObjectId, use it directly
            actualCreatorId = creatorId;
        } else {
            // If it's not a valid ObjectId, search for the user by name to get their ObjectId
            const user = await User_1.findOne({ name: creatorId });
            if (!user) {
                res.status(404).json({ message: 'Creator not found' });
                return;
            }
            actualCreatorId = user._id;
        }
        
        const tracks = await Track_1.find({ creatorId: actualCreatorId })
            .sort({ createdAt: -1 })
            .populate('creatorId', 'name avatar');
            
        // Ensure all tracks have proper paymentType values and sign URLs
        const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
            // Convert Mongoose document to plain object to ensure all fields are accessible
            const trackObj = track.toObject ? track.toObject() : track;
            
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            return await signTrackUrls(trackObj);
        }));
        
        res.json(tracksWithDefaults);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTracksByCreatorSimple = getTracksByCreatorSimple;
// Get tracks by creator
const getTracksByCreator = async (req, res) => {
    try {
        const creatorId = req.params['creatorId'];
        
        if (!creatorId) {
            res.status(400).json({ message: 'Creator ID is required' });
            return;
        }
        
        let actualCreatorId;
        
        // Check if the ID is a valid ObjectId format
        const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(creatorId);
        if (isValidObjectId) {
            // If it's a valid ObjectId, use it directly
            actualCreatorId = creatorId;
        } else {
            // If it's not a valid ObjectId, search for the user by name to get their ObjectId
            const user = await User_1.findOne({ name: creatorId });
            if (!user) {
                res.status(404).json({ message: 'Creator not found' });
                return;
            }
            actualCreatorId = user._id;
        }
        
        // Check if pagination parameters are provided
        const pageParam = req.query['page'];
        const limitParam = req.query['limit'];
        // If no pagination parameters, return all tracks
        if (pageParam === undefined && limitParam === undefined) {
            const tracks = await Track_1.find({ creatorId: actualCreatorId })
                .sort({ createdAt: -1 })
                .populate('creatorId', 'name avatar');
                
            // Ensure all tracks have proper paymentType values and sign URLs
            const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
                // Convert Mongoose document to plain object to ensure all fields are accessible
                const trackObj = track.toObject ? track.toObject() : track;
                
                // Ensure paymentType defaults to 'free' if not present
                if (!trackObj.paymentType) {
                    trackObj.paymentType = 'free';
                }
                
                // Sign track URLs
                return await signTrackUrls(trackObj);
            }));
            
            res.json(tracksWithDefaults);
            return;
        }
        // Otherwise, use pagination
        const page = parseInt(pageParam) || 1;
        const limit = parseInt(limitParam) || 10;
        const skip = (page - 1) * limit;
        const tracks = await Track_1.find({ creatorId: actualCreatorId })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('creatorId', 'name avatar');
            
        // Ensure all tracks have proper paymentType values and sign URLs
        const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
            // Convert Mongoose document to plain object to ensure all fields are accessible
            const trackObj = track.toObject ? track.toObject() : track;
            
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            return await signTrackUrls(trackObj);
        }));
        
        const total = await Track_1.countDocuments({ creatorId: actualCreatorId });
        res.json({
            tracks: tracksWithDefaults,
            page,
            pages: Math.ceil(total / limit),
            total
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTracksByCreator = getTracksByCreator;
// Get tracks by authenticated user (for profile page)
const getTracksByAuthUser = async (req, res) => {
    try {
        // Check if pagination parameters are provided
        const pageParam = req.query['page'];
        const limitParam = req.query['limit'];
        // Get creator ID from authenticated user
        const creatorId = req.user._id;
        // If no pagination parameters, return all tracks
        if (pageParam === undefined && limitParam === undefined) {
            const tracks = await Track_1.find({ creatorId })
                .sort({ createdAt: -1 })
                .populate('creatorId', 'name avatar');
                
            // Ensure all tracks have proper paymentType values and sign URLs
            const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
                // Convert Mongoose document to plain object to ensure all fields are accessible
                const trackObj = track.toObject ? track.toObject() : track;
                
                // Ensure paymentType defaults to 'free' if not present
                if (!trackObj.paymentType) {
                    trackObj.paymentType = 'free';
                }
                
                // Sign track URLs
                return await signTrackUrls(trackObj);
            }));
            
            res.json(tracksWithDefaults);
            return;
        }
        // Otherwise, use pagination
        const page = parseInt(pageParam) || 1;
        const limit = parseInt(limitParam) || 10;
        const skip = (page - 1) * limit;
        const tracks = await Track_1.find({ creatorId })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('creatorId', 'name avatar');
            
        // Ensure all tracks have proper paymentType values and sign URLs
        const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
            // Convert Mongoose document to plain object to ensure all fields are accessible
            const trackObj = track.toObject ? track.toObject() : track;
            
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            return await signTrackUrls(trackObj);
        }));
        
        const total = await Track_1.countDocuments({ creatorId });
        res.json({
            tracks: tracksWithDefaults,
            page,
            pages: Math.ceil(total / limit),
            total
        });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTracksByAuthUser = getTracksByAuthUser;
// Update track
const updateTrack = async (req, res) => {
    try {
        const { title, genre, coverURL, description, releaseDate, collaborators, copyrightAccepted } = req.body;
        const track = await Track_1.findById(req.params['id']);
        if (!track) {
            res.status(404).json({ message: 'Track not found' });
            return;
        }
        // Check if user is the creator
        // Handle both cases: when creatorId is populated (object) or not (ObjectId)
        const trackOwnerId = track.creatorId && typeof track.creatorId === 'object' && '_id' in track.creatorId ? 
            track.creatorId._id.toString() : 
            track.creatorId.toString();
        
        if (trackOwnerId !== req.user._id.toString()) {
            res.status(401).json({ 
                message: 'You are not authorized to edit this track.',
                trackOwnerId,
                userId: req.user._id.toString()
            });
            return;
        }
        // Update fields if provided
        if (title !== undefined)
            track.title = title;
        if (genre !== undefined)
            track.genre = genre;
        if (coverURL !== undefined)
            track.coverURL = coverURL;
        if (description !== undefined)
            track.description = description;
        if (releaseDate !== undefined)
            track.releaseDate = releaseDate;
        if (collaborators !== undefined)
            track.collaborators = collaborators;
        if (copyrightAccepted !== undefined)
            track.copyrightAccepted = copyrightAccepted;
        const updatedTrack = await track.save();
        
        // Sign track URLs
        const signedTrack = await signTrackUrls(updatedTrack);
        
        res.json(signedTrack);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.updateTrack = updateTrack;
// Delete track
const deleteTrack = async (req, res) => {
    try {
        const track = await Track_1.findById(req.params['id']);
        if (!track) {
            res.status(404).json({ message: 'Track not found' });
            return;
        }
        // Check if user is the creator or admin
        // Handle both cases: when creatorId is populated (object) or not (ObjectId)
        const trackOwnerId = track.creatorId && typeof track.creatorId === 'object' && '_id' in track.creatorId ? 
            track.creatorId._id.toString() : 
            track.creatorId.toString();
        
        if (trackOwnerId !== req.user._id.toString() &&
            req.user.role !== 'admin') {
            res.status(401).json({ 
                message: 'You are not authorized to delete this track.',
                trackOwnerId,
                userId: req.user._id.toString()
            });
            return;
        }
        // Get the creator ID for notification
        const creatorId = track.creatorId && typeof track.creatorId === 'object' ? 
            track.creatorId._id : 
            track.creatorId;
        
        // Get reason from request body or query if admin
        const reason = req.body?.reason || req.query?.reason || 'No reason provided';
        
        // Delete files from S3 if they exist
        if (track.audioURL) await deleteFromS3(track.audioURL);
        if (track.coverURL) await deleteFromS3(track.coverURL);

        // Delete the track
        await track.deleteOne();
        
        // If deleted by admin, create a notification for the creator
        if (req.user.role === 'admin') {
            const { createTrackDeletionNotification } = require('./notificationController');
            await createTrackDeletionNotification(track._id, creatorId, req.user._id, reason);
        }
        
        res.json({ message: 'Track removed' });
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.deleteTrack = deleteTrack;
// Increment play count
const incrementPlayCount = async (req, res) => {
    try {
        // Validate track ID parameter
        const trackId = req.params['id'];
        if (!trackId || trackId === 'undefined') {
            console.error('Invalid track ID received:', trackId);
            return res.status(400).json({ 
                message: 'Invalid track ID',
                error: 'Track ID is required and must be a valid ObjectId'
            });
        }
        
        // Apply fraud detection
        const { validatePlay } = require('../utils/fraudDetection');
        const validation = validatePlay(req, req.query.duration ? parseInt(req.query.duration) : 0);
        
        // Always increment total plays (includes repeats)
        const track = await Track_1.findByIdAndUpdate(trackId, { $inc: { plays: 1 } }, { new: true });
        if (!track) {
            res.status(404).json({ message: 'Track not found' });
            return;
        }

        // Update earnings for the creator if they are monetized
        try {
            const { updateEarnings } = require('./monetizationController');
            await updateEarnings(track.creatorId, validation.shouldCount ? 1 : 0);
        } catch (earningsError) {
            console.error('Error updating earnings:', earningsError);
            // Don't fail the play count update if earnings update fails
        }

        // Capture IP address and store geography data
        const ipAddress = req.ip || req.connection.remoteAddress || "";
        const cleanIpAddress = ipAddress.replace("::ffff:", "");
        if (cleanIpAddress && validation.shouldCount !== false) {
            // Get geography data from IP
            const geo = geoip.lookup(cleanIpAddress);
            if (geo) {
                // Store geography data
                await ListenerGeography_1.create({
                    trackId: track._id,
                    creatorId: track.creatorId,
                    ipAddress: cleanIpAddress,
                    country: geo.country,
                    region: geo.region,
                    city: geo.city,
                    latitude: geo.ll[0],
                    longitude: geo.ll[1],
                    timestamp: new Date()
                });
            }
        }

        // Track play history for monthly analytics
        const now = new Date();
        const PlayHistory = require('../models/PlayHistory');
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        // Check if this listener has already played this track today BEFORE creating the record
        let isFirstPlayToday = false;
        if (validation.shouldCount !== false) {
            const existingPlay = await PlayHistory.findOne({
                trackId: track._id,
                timestamp: { $gte: today },
                $or: [
                    { userId: req.user ? req.user._id : null },
                    { ipAddress: cleanIpAddress }
                ]
            }).sort({ timestamp: -1 });
            
            isFirstPlayToday = !existingPlay;
        }
        
        try {
            await PlayHistory.create({
                trackId: track._id,
                userId: req.user ? req.user._id : null,
                ipAddress: cleanIpAddress || ipAddress,
                userAgent: req.get('User-Agent'),
                timestamp: now,
                year: now.getFullYear(),
                month: now.getMonth() + 1, // JavaScript months are 0-indexed
                isValidated: !validation.filtered,
                isSuspicious: validation.isSuspicious
            });
        } catch (playHistoryError) {
            console.error('Error recording play history:', playHistoryError);
            // Don't fail the main play count update if play history fails
        }
        
        // Log to daily stats and track unique plays if valid
        if (validation.shouldCount !== false) {
            const DailyStats = require('../models/DailyStats');
            
            // Update track with unique plays (only increment once per day per listener)
            if (isFirstPlayToday) {
                await Track_1.findByIdAndUpdate(track._id, { $inc: { uniquePlays: 1 } });
            }
            
            await DailyStats.findOneAndUpdate(
                { trackId: track._id, date: today },
                {
                    $inc: { plays: 1, uniqueListeners: isFirstPlayToday ? 1 : 0 },
                    $setOnInsert: { trackId: track._id, date: today }
                },
                { upsert: true, new: true }
            );
        }
        
        // Sign track URLs
        const signedTrack = await signTrackUrls(track);
        
        res.json({
            ...signedTrack,
            playValidation: {
                shouldCount: validation.shouldCount !== false,
                isSuspicious: validation.isSuspicious,
                filtered: validation.filtered,
                reason: validation.reason || 'Valid play'
            }
        });
    }
    catch (error) {
        console.error('Error incrementing play count:', error);
        res.status(500).json({ message: error.message });
    }
};
exports.incrementPlayCount = incrementPlayCount;

// Get tracks sorted by monthly plays for current month
const getMonthlyPopularTracks = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 20;
        
        // Try cache first
        const cachedData = await redisCache.getCachedMonthlyPopular(limit);
        if (cachedData) {
            console.log('📦 Cache hit: Monthly popular tracks');
            return res.json(cachedData);
        }
        
        console.log('💾 Cache miss: Fetching from database');
        
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth() + 1; // JavaScript months are 0-indexed
        
        const PlayHistory = require('../models/PlayHistory');
        
        // First, get all tracks and their basic info
        const allTracks = await Track_1.find({
            type: { $in: ['song', 'beat', 'mix'] }
        })
        .populate('creatorId', 'name')
        .lean();
        
        // Get play history for current month
        const monthlyPlayCounts = await PlayHistory.aggregate([
            {
                $match: {
                    year: currentYear,
                    month: currentMonth
                }
            },
            {
                $group: {
                    _id: "$trackId",
                    playCount: { $sum: 1 },
                    uniqueListeners: { $addToSet: "$ipAddress" }
                }
            }
        ]);
        
        // Combine track data with monthly play counts
        const tracksWithScores = allTracks.map(track => {
            const playData = monthlyPlayCounts.find(item => item._id.toString() === track._id.toString());
            const monthlyPlays = playData ? playData.playCount : 0;
            const uniqueListeners = playData ? playData.uniqueListeners.length : 0;
            
            // Calculate a score that combines:
            // 1. Monthly plays (primary factor)
            // 2. Overall plays (secondary factor)
            // 3. Recency bonus (newer tracks get a boost)
            const createdAt = new Date(track.createdAt);
            const daysOld = (now - createdAt) / (1000 * 60 * 60 * 24);
            
            // Recency bonus: newer tracks get higher scores
            // Tracks from this month get a significant boost
            let recencyBonus = 0;
            if (daysOld <= 30) {
                recencyBonus = 1000; // Strong boost for very new tracks
            } else if (daysOld <= 90) {
                recencyBonus = 500;  // Moderate boost for recent tracks
            } else if (daysOld <= 180) {
                recencyBonus = 100;  // Small boost for somewhat recent tracks
            }
            
            // Main scoring formula
            const score = (monthlyPlays * 100) + (track.plays * 0.1) + recencyBonus;
            
            return {
                ...track,
                monthlyPlays: monthlyPlays,
                uniqueListeners: uniqueListeners,
                score: score,
                daysOld: daysOld
            };
        });
        
        // Sort by score (highest first) and limit results
        tracksWithScores.sort((a, b) => b.score - a.score);
        const topTracks = tracksWithScores.slice(0, limit);
        
        // Sign track URLs
        const signedTopTracks = await Promise.all(topTracks.map(track => signTrackUrls(track)));
        
        // Cache the result
        await redisCache.cacheMonthlyPopular(limit, signedTopTracks);
        
        res.json(signedTopTracks);
    } catch (error) {
        console.error('Error getting monthly popular tracks:', error);
        res.status(500).json({ message: error.message });
    }
};

exports.getMonthlyPopularTracks = getMonthlyPopularTracks;
// Get trending tracks
const getTrendingTracks = async (req, res) => {
        try {
            const limitParam = req.query['limit'];
            const limit = limitParam !== undefined ? parseInt(limitParam) : 10;
            const sortBy = req.query['sortBy'] || 'plays'; // Default to popularity
            
            // Create cache key params
            const cacheParams = { limit, sortBy };
            
            // Try cache first
            const cachedData = await redisCache.getCachedTrending(cacheParams);
            if (cachedData) {
                console.log('📦 Cache hit: Trending tracks');
                return res.json(cachedData);
            }
            
            console.log('💾 Cache miss: Fetching from database');
            
            // Build sort object based on query parameter
            let sortOptions = {};
            if (sortBy === 'newest' || sortBy === 'recent') {
                sortOptions = { createdAt: -1 }; // Sort by newest first
            } else if (sortBy === 'likes') {
                sortOptions = { likes: -1, createdAt: -1 }; // Sort by likes, then recency
            } else {
                sortOptions = { plays: -1, createdAt: -1 }; // Default: sort by plays, then recency
            }
            
            // Filter out beat and beta type tracks from trending (case-insensitive)
            const query = Track_1.find({
                type: { $nin: ['beat', 'BEAT', 'Beat', 'beta', 'BETA', 'Beta'] }  // Case-insensitive exclusion of types
            })
                .sort(sortOptions);
            
            // Only apply limit if limit > 0
            if (limit > 0) {
                query.limit(limit);
            }
            
            const tracks = await query.populate('creatorId', 'name avatar');
                
            // Ensure all tracks have proper paymentType values and sign URLs
            const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
                // Convert Mongoose document to plain object to ensure all fields are accessible
                const trackObj = track.toObject ? track.toObject() : track;
                
                // Ensure paymentType defaults to 'free' if not present
                if (!trackObj.paymentType) {
                    trackObj.paymentType = 'free';
                }
                
                // Sign track URLs
                return await signTrackUrls(trackObj);
            }));
            
            // Cache the result
            await redisCache.cacheTrending(cacheParams, tracksWithDefaults);
            
            res.json(tracksWithDefaults);
        }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTrendingTracks = getTrendingTracks;

// Get tracks by type (for specific type sections like beats)
const getTracksByType = async (req, res) => {
    try {
        const type = req.query.type;
        const limit = parseInt(req.query.limit) || 0; // 0 means no limit
        
        if (!type) {
            res.status(400).json({ message: 'Type parameter is required' });
            return;
        }
        
        // Try cache first (only if limit > 0)
        if (limit > 0) {
            const cachedData = await redisCache.getCachedTracksByType(type, limit);
            if (cachedData) {
                console.log(`📦 Cache hit: Tracks by type ${type}`);
                return res.json(cachedData);
            }
            console.log(`💾 Cache miss: Fetching ${type} tracks from database`);
        }
        
        // Handle the case where 'beat' should return both 'beat' and 'beta' types
        let query = {};
        if (type.toLowerCase() === 'beat') {
            query = { type: { $in: ['beat', 'beta'] } };
        } else {
            query = { type: type.toLowerCase() }; // Exact match
        }
        
        const trackQuery = Track_1.find(query)
            .sort({ plays: -1, createdAt: -1 })
            .populate('creatorId', 'name avatar whatsappContact');
            
        // Only apply limit if limit > 0
        if (limit > 0) {
            trackQuery.limit(limit);
        }
        
        const tracks = await trackQuery;
            
        // Ensure all tracks have proper paymentType values and sign URLs
        const tracksWithDefaults = await Promise.all(tracks.map(async (track) => {
            // Convert Mongoose document to plain object to ensure all fields are accessible
            const trackObj = track.toObject ? track.toObject() : track;
            
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            return await signTrackUrls(trackObj);
        }));
        
        // Cache the result (only if limit > 0)
        if (limit > 0) {
            await redisCache.cacheTracksByType(type, limit, tracksWithDefaults);
        }
        
        res.json(tracksWithDefaults);
    }
    catch (error) {
        res.status(500).json({ message: error.message });
    }
};
exports.getTracksByType = getTracksByType;

// Get tracks from creators that the user follows
const getTracksFromFollowedArtists = async (req, res) => {
    console.log('--- TRACK FOLLOWING ENDPOINT HIT ---');
    console.log('Request headers:', req.headers);
    console.log('Request query:', req.query);
    try {
        if (!req.user) {
            console.log('Error: req.user is missing in getTracksFromFollowedArtists');
            res.status(401).json({ message: 'User not authenticated' });
            return;
        }

        const userId = req.user._id;
        console.log(`User ID from request: ${userId}`);
        const limit = parseInt(req.query.limit) || 20;
        console.log(`Limit: ${limit}`);
        
        // Use a direct require to be absolutely sure we're getting the model
        const User = require('../models/User');
        console.log('User model loaded');
        
        const user = await User.findById(userId).select('following').lean();
        console.log('User fetched from DB');
        console.log('User following:', user?.following);
        
        if (!user || !user.following || !Array.isArray(user.following) || user.following.length === 0) {
            console.log(`User ${userId} has no followed artists or following is not an array`);
            res.json([]);
            return;
        }
        
        console.log(`Fetching tracks for following: ${user.following.length} artists`);
        console.log('Following IDs:', user.following);
        
        // Use a direct require to be absolutely sure we're getting the model
        const Track = require('../models/Track');
        console.log('Track model loaded');
        
        // Find tracks by creators in the following list
        const tracks = await Track.find({
            creatorId: { $in: user.following }
        })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('creatorId', 'name avatar')
        .lean();
        
        console.log(`Found ${tracks.length} tracks from followed artists`);
        if (tracks.length > 0) {
            console.log('Sample track:', tracks[0]);
        }
        
        // Sign track URLs
        const signedTracks = await Promise.all(tracks.map(async (trackObj) => {
            // Ensure paymentType defaults to 'free' if not present
            if (!trackObj.paymentType) {
                trackObj.paymentType = 'free';
            }
            
            // Sign track URLs
            try {
                return await signTrackUrls(trackObj);
            } catch (err) {
                console.error(`Error signing track URLs for track ${trackObj._id}:`, err);
                return trackObj;
            }
        }));
        
        console.log('All tracks signed, sending response');
        res.json(signedTracks);
    } catch (error) {
        console.error('FATAL ERROR in getTracksFromFollowedArtists:', error);
        res.status(500).json({ 
            message: 'Server error: GET_FOLLOWED_TRACKS_FAILED', 
            error: error.message,
            stack: error.stack
        });
    }
};
exports.getTracksFromFollowedArtists = getTracksFromFollowedArtists;

// Handle playback error and remove invalid tracks
const handleInvalidTrack = async (req, res) => {
    // Public endpoint called by the web player when a track fails to play.
    // It used to delete the track whenever a URL check failed, so anyone (or a
    // passing network glitch) could remove tracks. Now it only flags the track
    // so an admin can review it; deleting is done through DELETE /api/tracks/:id.
    try {
        const { id: trackId } = req.params;
        if (!isValidObjectId(trackId)) {
            res.status(400).json({ message: 'Invalid track ID' });
            return;
        }
        const track = await Track_1.findByIdAndUpdate(trackId, {
            $inc: { playbackErrorReports: 1 },
            $set: { lastPlaybackErrorAt: new Date() }
        }, { new: true }).select('title playbackErrorReports');
        if (!track) {
            res.status(404).json({ message: 'Track not found' });
            return;
        }
        res.json({
            message: 'Playback problem reported for review',
            trackTitle: track.title,
            removed: false,
            flagged: true
        });
    } catch (error) {
        console.error('Invalid track report error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
};
exports.handleInvalidTrack = handleInvalidTrack;

//# sourceMappingURL=trackController.js.map