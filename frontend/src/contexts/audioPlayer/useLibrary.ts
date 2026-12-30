// The signed-in user's favorites and playlists: loaded once, kept in sync with the backend
import { useEffect, useState } from 'react';
import { getAccessToken } from '../../lib/authTokens';
import {
  getUserFavorites,
  getUserPlaylists,
  addTrackToFavorites,
  removeTrackFromFavorites,
  createPlaylist as createPlaylistService
} from '../../services/userService';
import type { Playlist, Track } from './types';

export function useLibrary() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [favorites, setFavorites] = useState<Track[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(true);

  // Load favorites and playlists from backend on mount
  useEffect(() => {
    const loadUserData = async () => {
      try {
        // Check if user is authenticated by checking for access token
        const accessToken = getAccessToken();
        if (!accessToken) {
          console.log('No access token found, skipping user data load');
          setFavoritesLoading(false);
          return;
        }
        
        // Load favorites
        const userFavorites = await getUserFavorites();
        setFavorites(userFavorites);
        setFavoritesLoading(false);
        
        // Dispatch a custom event to notify that favorites have been loaded
        window.dispatchEvent(new CustomEvent('favoritesLoaded'));
        
        // Load playlists
        const userPlaylists = await getUserPlaylists();
        // Map the playlists to ensure each has a unique id
        const mappedPlaylists = userPlaylists.map((playlist: any) => ({
          ...playlist,
          id: playlist._id || playlist.id, // Use _id if available, otherwise use id
          tracks: playlist.tracks?.map((track: any) => ({
            ...track,
            id: track._id || track.id // Use _id if available, otherwise use id
          })) || []
        }));
        setPlaylists(mappedPlaylists);
      } catch (error) {
        console.error('Error loading user data:', error);
        setFavoritesLoading(false);
      }
    };
    
    loadUserData();
  }, []);

  const createPlaylist = async (name: string) => {
    try {
      const newPlaylist = await createPlaylistService(name);
      
      // Add the new playlist to the playlists array
      setPlaylists(prev => [...prev, newPlaylist]);
      
      // Dispatch a custom event to notify that a playlist has been created
      window.dispatchEvent(new CustomEvent('playlistCreated', { detail: newPlaylist }));
    } catch (error: any) {
      console.error('Error creating playlist:', error);
    }
  };

  const addToFavorites = (track: Track) => {
    // Check if track already exists in favorites
    const existsInFavorites = favorites.some(t => t.id === track.id);
    
    if (!existsInFavorites) {
      setFavorites(prev => [...prev, track]);
      
      // Also add to user's favorites in backend
      addTrackToFavorites(track.id)
        .then((result: any) => {
          if (result) {
            console.log('Track added to favorites');
            
            // Dispatch a custom event to notify that favorites have been updated
            window.dispatchEvent(new CustomEvent('favoritesUpdated'));
            
            // Also dispatch a specific event for analytics updates
            window.dispatchEvent(new CustomEvent('analyticsUpdated'));
          } else {
            console.log('Failed to add track to favorites - user may not be authenticated');
          }
        })
        .catch((error: any) => {
          console.error('Error adding track to favorites:', error);
        });
    }
  };

  const removeFromFavorites = (trackId: string) => {
    setFavorites(prev => prev.filter(track => track.id !== trackId));
    
    // Also remove from user's favorites in backend
    removeTrackFromFavorites(trackId)
      .then((result: any) => {
        if (result) {
          console.log('Track removed from favorites');
          
          // Dispatch a custom event to notify that favorites have been updated
          window.dispatchEvent(new CustomEvent('favoritesUpdated'));
          
          // Also dispatch a specific event for analytics updates
          window.dispatchEvent(new CustomEvent('analyticsUpdated'));
        } else {
          console.log('Failed to remove track from favorites - user may not be authenticated');
        }
      })
      .catch((error: any) => {
        console.error('Error removing track from favorites:', error);
      });
  };

  // Function to clear all favorites (useful for removing mock/test data)
  const clearAllFavorites = async () => {
    // First clear the local state
    setFavorites([]);
    
    // Then remove all favorites from the backend
    try {
      // Get the current favorites to remove them individually
      const currentFavorites = [...favorites];
      
      // Remove each favorite track from the backend
      for (const track of currentFavorites) {
        await removeTrackFromFavorites(track.id);
      }
      
      console.log(`Removed ${currentFavorites.length} tracks from favorites`);
    } catch (error) {
      console.error('Error removing favorites from backend:', error);
      // If backend removal fails, at least we cleared the local state
    }
    
    // Also notify that favorites have been updated
    window.dispatchEvent(new CustomEvent('favoritesUpdated'));
  };

  return {
    playlists,
    favorites,
    favoritesLoading,
    createPlaylist,
    addToFavorites,
    removeFromFavorites,
    clearAllFavorites
  };
}
