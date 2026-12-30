// Types shared by the audio player context and its hooks
import type { RefObject } from 'react';

export type LoopMode = 'none' | 'one' | 'all';

export interface Track {
  id: string;
  title: string;
  artist: string;
  coverImage: string;
  audioUrl: string;
  audioURL?: string; // Alternative property name for audio URL
  duration?: number; // in seconds
  creatorId?: string; // Add creator ID for linking to artist profile
  albumId?: string; // Add album ID for album playback logic
  plays?: number; // Add plays property to track play counts
  likes?: number; // Add likes property to track like counts
  type?: 'song' | 'beat' | 'mix'; // Add type field to distinguish beats
  paymentType?: 'free' | 'paid'; // Add payment type for beats
  price?: number; // Add price for paid beats
  currency?: string; // Add currency for paid beats
  creatorWhatsapp?: string; // Add creator's WhatsApp contact for beats
  description?: string; // Add track description
  collaborators?: string[]; // Add collaborators array
}
export interface Playlist {
  id: string;
  name: string;
  tracks: Track[];
}

export interface Comment {
  id: string;
  userId: string;
  username: string;
  text: string;
  timestamp: string;
}

export interface AudioPlayerContextType {
  currentTrack: Track | null;
  isPlaying: boolean;
  isMinimized: boolean;
  playlist: Track[];
  playlists: Playlist[];
  favorites: Track[];
  favoritesLoading: boolean;
  comments: Comment[];
  volume: number;
  playbackRate: number;
  queue: Track[]; // Queue for upcoming tracks
  currentPlaylistName: string; // Name of the current playlist being played
  setCurrentPlaylistName: (name: string) => void; // Function to set current playlist name
  playTrack: (track: Track, contextPlaylist?: Track[], albumContext?: { albumId: string, tracks: Track[] }) => void;
  playNextTrack: (isExplicit?: boolean) => Promise<void>;
  playPreviousTrack: (isExplicit?: boolean) => void;
  pauseTrack: () => void;
  stopTrack: () => void;
  togglePlayPause: () => void;
  toggleMinimize: () => void;
  minimizeAndGoBack: () => void;
  closePlayer: () => void;
  setProgress: (progress: number) => void;
  progress: number;
  duration: number;
  addToPlaylist: (track: Track) => void;
  removeFromPlaylist: (trackId: string) => void;
  createPlaylist: (name: string) => void;
  addToFavorites: (track: Track) => void;
  removeFromFavorites: (trackId: string) => void;
  setCurrentPlaylist: (tracks: Track[]) => void;
  shufflePlaylist: () => void; // Add shufflePlaylist function
  shuffleQueue: () => void; // Add shuffleQueue function
  toggleLoop: () => void;
  loopMode: LoopMode;
  currentTrackIndex: number;
  audioRef: RefObject<HTMLAudioElement | null>;
  // Queue management functions
  addToQueue: (track: Track) => void;
  removeFromQueue: (trackId: string) => void;
  clearQueue: () => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  playFromQueue: (trackId: string) => void;
  addAlbumToQueue: (albumTracks: Track[]) => void;
  addRecommendationsToQueue: (limit?: number) => Promise<number>;
  addComment: (comment: Omit<Comment, 'id' | 'timestamp'>) => void;
  removeComment: (commentId: string) => void;
  loadComments: (trackId: string) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  shareTrack: (platform: string) => void;
  downloadTrack: () => void; // Add downloadTrack function
  clearAllFavorites: () => void; // Add function to clear all favorites
  isSoloPlayerOpen: boolean; // Add isSoloPlayerOpen property
  setIsSoloPlayerOpen: (isOpen: boolean) => void; // Add setIsSoloPlayerOpen function
  // Music visualization properties
  audioAnalyser: AnalyserNode | null;
  audioContext: AudioContext | null;
  frequencyData: Uint8Array | null;
}
