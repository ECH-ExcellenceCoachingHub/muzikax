// Player actions that need no React state: sharing, downloading, proxied audio URLs
import { shareContent } from '../../utils/webShare';
import { apiFetch } from '../../lib/apiClient';
import type { Track } from './types';

// Proxy URL for CloudFront and S3 audio (to bypass CORS)
const AUDIO_PROXY_URL = process.env.NEXT_PUBLIC_AUDIO_PROXY_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

// Helper function to get proxied URL for AWS/CloudFront resources
export const getProxiedUrl = (url: string): string => {
  // Use proxy for CloudFront and S3 URLs to bypass CORS
  if (url.includes('cloudfront.net') || url.includes('amazonaws.com')) {
    return `${AUDIO_PROXY_URL}/api/audio-proxy?url=${encodeURIComponent(url)}`;
  }
  return url;
};

// Share the current track using the modern Web Share API
export const shareTrack = async (currentTrack: Track | null, platform: string) => {
  if (!currentTrack) return;
  
  try {
    const trackUrl = `${window.location.origin}/tracks/${currentTrack.id}`;
    
    // Use the modern Web Share API utility
    const result = await shareContent(platform, currentTrack.title, trackUrl, currentTrack.coverImage);
    
    if (!result.success) {
      throw new Error('Share failed');
    }
    
    // Show appropriate message based on share method
    if (result.method === 'native') {
      console.log('✅ Shared via native Web Share API');
    } else if (result.method === 'copy') {
      console.log('✅ Link copied to clipboard');
    } else {
      console.log(`✅ Shared to ${platform}`);
    }
    
  } catch (error) {
    console.error('Error sharing track:', error);
    // Final fallback - just copy the URL
    try {
      const trackUrl = `${window.location.origin}/tracks/${currentTrack.id}`;
      await navigator.clipboard.writeText(trackUrl);
      console.log('✅ Fallback: Link copied to clipboard');
    } catch (clipboardError) {
      console.error('Failed to copy link:', clipboardError);
    }
  }
};

const fileNameFor = (track: Track) => `${(track.title || 'track').replace(/\s+/g, '_')}.mp3`;

/** Start a download. Audio lives on another domain, where browsers ignore the download
 *  hint and open the file instead: a new tab keeps the app (and playback) where it is. */
const triggerDownload = (url: string, fileName: string) => {
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/** Signed URL of the full audio if the user owns or bought this paid track, else null */
const fullAudioUrlFor = async (track: Track): Promise<string | null> => {
  const trackId = track.id || (track as Track & { _id?: string })._id;
  if (!trackId) return null;
  try {
    const res = await apiFetch(`/api/tracks/${encodeURIComponent(trackId)}/full-audio`);
    if (!res.ok) return null; // 403: not bought yet
    const data = await res.json();
    return typeof data?.audioURL === 'string' ? data.audioURL : null;
  } catch {
    return null; // not signed in: the checkout asks them to sign in
  }
};

/** Open the ITEC Pay checkout (PaymentProvider listens for this event) */
const requestPayment = (track: Track) => {
  window.dispatchEvent(new CustomEvent('requestTrackPayment', {
    detail: {
      trackId: track.id,
      trackTitle: track.title,
      price: track.price,
      audioUrl: track.audioUrl
    }
  }));
};

export const downloadTrack = async (currentTrack: Track | null) => {
  if (!currentTrack) return;

  if (currentTrack.paymentType === 'paid') {
    // The player only has the preview of a paid track: the full file is for owners and buyers
    const fullUrl = await fullAudioUrlFor(currentTrack);
    if (fullUrl) {
      triggerDownload(fullUrl, fileNameFor(currentTrack));
    } else if (currentTrack.price && currentTrack.price > 0) {
      requestPayment(currentTrack);
    } else {
      alert('This track is not for sale at the moment.');
    }
    return;
  }

  triggerDownload(currentTrack.audioUrl, fileNameFor(currentTrack));
};
