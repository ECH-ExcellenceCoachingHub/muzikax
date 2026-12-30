import { getAccessToken, refreshAccessToken, removeAccessToken, saveLoginTokens } from '@/lib/authTokens';
// Helper function to refresh token
// Shared refresh (lib/authTokens); on failure the saved session is cleared
const refreshToken = async (): Promise<string | null> => {
  const token = await refreshAccessToken();
  if (!token) {
    localStorage.removeItem('user');
    removeAccessToken();
  }
  return token;
};

// Helper function to make authenticated request with token refresh
const makeAuthenticatedRequest = async (url: string, options: RequestInit = {}): Promise<Response> => {
  let accessToken = getAccessToken();
  
  if (!accessToken) {
    // Instead of throwing an error, return a response object with status 401
    // This allows calling functions to handle the lack of authentication gracefully
    return new Response(
      JSON.stringify({ message: 'No access token found' }), 
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Add authorization header to options
  const requestOptions = {
    ...options,
    headers: {
      ...options.headers,
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`
    }
  };

  // Make initial request
  let response = await fetch(url, requestOptions);

  // If token is expired, try to refresh it
  if (response.status === 401) {
    console.log('Token might be expired, attempting to refresh...');
    const newToken = await refreshToken();
    
    if (newToken) {
      // Retry the request with new token
      requestOptions.headers = {
        ...requestOptions.headers,
        'Authorization': `Bearer ${newToken}`
      };
      
      response = await fetch(url, requestOptions);
    } else {
      // If token refresh failed, redirect to login
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
  }

  return response;
};

/**
 * Add track to user's favorites
 */
export const addTrackToFavorites = async (trackId: string): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/favorites`, {
      method: 'POST',
      body: JSON.stringify({ trackId })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to add track to favorites');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error adding track to favorites:', error);
    return null;
  }
};

/**
 * Remove track from user's favorites
 */
export const removeTrackFromFavorites = async (trackId: string): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/favorites`, {
      method: 'DELETE',
      body: JSON.stringify({ trackId })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to remove track from favorites');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error removing track from favorites:', error);
    return null;
  }
};

/**
 * Get user's favorite tracks
 */
export const getUserFavorites = async (): Promise<any[]> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/favorites`);

    // If user is not authenticated (401), return empty array
    if (response.status === 401) {
      return [];
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch favorites');
    }

    const data = await response.json();
    return data.favorites;
  } catch (error) {
    console.error('Error fetching favorites:', error);
    // Return empty array instead of throwing error to prevent app crashes
    return [];
  }
};

/**
 * Create a new playlist
 */
export const createPlaylist = async (name: string, description: string = '', isPublic: boolean = true, trackIds: string[] = []): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/playlists`, {
      method: 'POST',
      body: JSON.stringify({ name, description, isPublic, trackIds })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to create playlist');
    }

    const data = await response.json();
    return data.playlist;
  } catch (error) {
    console.error('Error creating playlist:', error);
    return null;
  }
};

/**
 * Add track to playlist
 */
export const addTrackToPlaylist = async (playlistId: string, trackId: string): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/playlists/add-track`, {
      method: 'POST',
      body: JSON.stringify({ playlistId, trackId })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to add track to playlist');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error adding track to playlist:', error);
    return null;
  }
};

/**
 * Get user's playlists
 */
export const getUserPlaylists = async (): Promise<any[]> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/playlists`);

    // If user is not authenticated (401), return empty array
    if (response.status === 401) {
      return [];
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch playlists');
    }

    const data = await response.json();
    return data.playlists;
  } catch (error) {
    console.error('Error fetching playlists:', error);
    // Return empty array instead of throwing error to prevent app crashes
    return [];
  }
};

/**
 * Update user profile
 */
export const updateUserProfile = async (profileData: any): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/profile/me`, {
      method: 'PUT',
      body: JSON.stringify(profileData)
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to update profile');
    }

    const data = await response.json();
    // A password change invalidates the old tokens and returns new ones: keep them
    saveLoginTokens(data);
    return data;
  } catch (error) {
    console.error('Error updating profile:', error);
    return null;
  }
};

/**
 * Update user's WhatsApp contact
 */
export const updateUserWhatsAppContact = async (whatsappContact: string): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/whatsapp/contact`, {
      method: 'PUT',
      body: JSON.stringify({ whatsappContact })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to update WhatsApp contact');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error updating WhatsApp contact:', error);
    return null;
  }
};

/**
 * Get user's WhatsApp contact
 */
export const getUserWhatsAppContact = async (): Promise<string> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/whatsapp/contact`, {
      method: 'GET'
    });

    // If user is not authenticated (401), return empty string
    if (response.status === 401) {
      return '';
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch WhatsApp contact');
    }

    const data = await response.json();
    return data.whatsappContact || '';
  } catch (error) {
    console.error('Error fetching WhatsApp contact:', error);
    return '';
  }
};

/**
 * Delete a playlist
 */
export const deletePlaylist = async (playlistId: string): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/playlists/${playlistId}`, {
      method: 'DELETE'
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to delete playlist');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error deleting playlist:', error);
    return null;
  }
};

/**
 * Update playlist metadata
 */
export const updatePlaylistMetadata = async (playlistId: string, name?: string, description?: string, isPublic?: boolean): Promise<any> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/playlists/${playlistId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name, description, isPublic })
    });

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to update playlist metadata');
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Error updating playlist metadata:', error);
    return null;
  }
};

/**
 * Get current user profile
 */
export const getUserProfile = async (): Promise<any | null> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`);

    // If user is not authenticated (401), return null
    if (response.status === 401) {
      return null;
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch user profile');
    }

    const data = await response.json();
    return {
      ...data,
      id: data._id,
      whatsappContact: typeof data.whatsappContact === 'object' && data.whatsappContact !== null 
        ? data.whatsappContact.whatsappContact || '' 
        : data.whatsappContact || ''
    };
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return null;
  }
};

/**
 * Get user's followers
 */
export const getUserFollowers = async (userId: string): Promise<any[]> => {
  try {
    if (!userId) {
      return [];
    }

    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/users/${userId}/followers`);

    // If user is not authenticated (401), return empty array
    if (response.status === 401) {
      return [];
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch followers');
    }

    const data = await response.json();
    return data.followers || [];
  } catch (error) {
    console.error('Error fetching followers:', error);
    return [];
  }
};

/**
 * Get users that the user is following
 */
export const getUserFollowing = async (userId: string): Promise<any[]> => {
  try {
    if (!userId) {
      return [];
    }

    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/users/${userId}/following`);

    // If user is not authenticated (401), return empty array
    if (response.status === 401) {
      return [];
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch following');
    }

    const data = await response.json();
    return data.following || [];
  } catch (error) {
    console.error('Error fetching following:', error);
    return [];
  }
};

/**
 * Get creator's tracks
 */
export const getCreatorTracks = async (): Promise<any[]> => {
  try {
    const response = await makeAuthenticatedRequest(`${process.env.NEXT_PUBLIC_API_URL}/api/tracks/creator`);

    // If user is not authenticated (401), return empty array
    if (response.status === 401) {
      return [];
    }

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch tracks');
    }

    const data = await response.json();
    // Handle both array and object responses
    return Array.isArray(data) ? data : (data.tracks || []);
  } catch (error) {
    console.error('Error fetching tracks:', error);
    return [];
  }
};

/**
 * Get public playlist by ID (for viewing other users' playlists)
 */
export const getPublicPlaylist = async (playlistId: string): Promise<any | null> => {
  try {
    const accessToken = getAccessToken();
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/public/playlists/${playlistId}`, {
      method: 'GET',
      headers
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to fetch playlist');
    }

    const data = await response.json();
    return data.playlist || data;
  } catch (error) {
    console.error('Error fetching public playlist:', error);
    return null;
  }
};
