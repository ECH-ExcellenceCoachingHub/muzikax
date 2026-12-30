'use client'
import { canRefresh, clearAuthTokens, getAccessToken, refreshAccessToken } from '@/lib/authTokens';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { updateUserProfile, updateUserWhatsAppContact, getUserWhatsAppContact } from '@/services/userService'

interface User {
  id: string
  name: string
  email: string
  role: 'fan' | 'creator' | 'admin'
  creatorType?: 'artist' | 'dj' | 'producer'
  avatar?: string
  bio?: string
  genres?: string[]
  followersCount?: number
  followingCount?: number
  following?: any[]
  whatsappContact?: string // Add WhatsApp contact field
}

interface AuthContextType {
  user: User | null
  login: (userData: User) => void
  logout: () => void
  upgradeToCreator: (creatorType: 'artist' | 'dj' | 'producer') => Promise<boolean>
  updateProfile: (updatedData: Partial<User>) => Promise<boolean>
  updateWhatsAppContact: (whatsappContact: string) => Promise<boolean>
  fetchUserProfile: () => Promise<boolean>
  isAuthenticated: boolean
  userRole: 'fan' | 'creator' | 'admin' | null
  isLoading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Check if we're in the browser before accessing localStorage
    if (typeof window !== 'undefined') {
      const storedUser = localStorage.getItem('user')
      const accessToken = getAccessToken()
      console.log('AuthProvider - storedUser:', storedUser);
      console.log('AuthProvider - accessToken exists:', !!accessToken);
      
      // If we have both user and token, set user immediately but keep loading until profile refresh completes
      if (storedUser && accessToken) {
        try {
          const parsedUser = JSON.parse(storedUser)
          console.log('AuthProvider - parsedUser:', parsedUser);
          console.log('AuthProvider - parsedUser.role:', parsedUser?.role);
          console.log('AuthProvider - parsedUser.creatorType:', parsedUser?.creatorType);
          
          // Ensure whatsappContact is a string, not an object
          if (parsedUser && parsedUser.whatsappContact) {
            if (typeof parsedUser.whatsappContact === 'object' && parsedUser.whatsappContact !== null) {
              // If it's an object, extract the actual WhatsApp number
              parsedUser.whatsappContact = parsedUser.whatsappContact.whatsappContact || '';
            }
          }
          
          setUser(parsedUser)
          
          // Always fetch complete user profile on page load to ensure data is fresh
          // This is critical for creator role verification
          console.log('AuthProvider - Fetching fresh user profile...');
          fetchUserProfile()
            .then(success => {
              if (success) {
                console.log('AuthProvider - Profile refreshed successfully');
              } else {
                console.warn('AuthProvider - Failed to refresh profile, using cached data');
                // Set loading to false if refresh failed but we have cached user
                setIsLoading(false);
              }
            })
            .catch(error => {
              console.error('AuthProvider - Error during profile refresh:', error);
              // Set loading to false on error but keep cached user
              setIsLoading(false);
            });
        } catch (error) {
          console.error('Error parsing user data:', error)
          setIsLoading(false);
        }
      } else {
        // No stored user or token, stop loading immediately
        console.log('AuthProvider - No stored user/token found');
        setIsLoading(false);
      }
    } else {
      // On the server, just set loading to false
      console.log('AuthProvider - Server-side rendering, skipping initialization');
      setIsLoading(false);
    }
  }, [])

  const login = (userData: User) => {
    console.log('AuthProvider - login called with:', userData);
    setUser(userData)
    // Check if we're in the browser before accessing localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('user', JSON.stringify(userData))
      // Trigger a profile refresh to ensure data is up-to-date
      fetchUserProfile().then(success => {
        console.log('AuthProvider - Profile refreshed after login:', success);
      });
    }
  }

  // Function to fetch and update the complete user profile
  const fetchUserProfile = async (): Promise<boolean> => {
    // Check if we're in the browser before accessing localStorage
    if (typeof window === 'undefined') {
      console.log('Not running in browser, skipping fetchUserProfile');
      return false;
    }
    
    try {
      const accessToken = getAccessToken();
      
      if (!accessToken) {
        console.error('No access token found');
        return false;
      }
      
      console.log('fetchUserProfile - Starting profile fetch with token:', accessToken.substring(0, 20) + '...');
      
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        }
      });
      
      console.log('fetchUserProfile - Response status:', response.status);
      
      if (!response.ok) {
        if (response.status === 401) {
          console.error('Authentication failed: Token invalid or expired');
          console.log('Solution: Clearing stored tokens and redirecting to login...');
          
          // Clear invalid tokens from localStorage
          if (typeof window !== 'undefined') {
            clearAuthTokens();
            localStorage.removeItem('user');
          }
          
          // Redirect to login after a short delay
          setTimeout(() => {
            if (typeof window !== 'undefined') {
              window.location.href = '/login';
            }
          }, 1000);
          
          setIsLoading(false);
          return false;
        }
        
        // For other errors, try token refresh
        const refreshToken = canRefresh();
        if (refreshToken) {
          const newAccessToken = await refreshAccessToken();
          
          if (newAccessToken) {
            const refreshData = { accessToken: newAccessToken };
            
            // Retry the profile request with new token
            const retryResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`, {
              method: 'GET',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${refreshData.accessToken}`
              }
            });
            
            if (!retryResponse.ok) {
              console.error('Failed to fetch user profile after token refresh');
              setIsLoading(false);
              return false;
            }
            
            const updatedUserData = await retryResponse.json();
            
            // Ensure whatsappContact is a string, not an object
            let whatsappContactValue = updatedUserData.whatsappContact || '';
            if (typeof whatsappContactValue === 'object' && whatsappContactValue !== null) {
              // If it's an object, extract the actual WhatsApp number
              whatsappContactValue = (whatsappContactValue as any).whatsappContact || '';
            }
            
            const completeUser = {
              ...updatedUserData,
              id: updatedUserData._id,
              whatsappContact: whatsappContactValue
            };
            
            console.log('fetchUserProfile - Profile refreshed successfully (after token refresh):', completeUser);
            setUser(completeUser);
            localStorage.setItem('user', JSON.stringify(completeUser));
            setIsLoading(false);
            return true;
          }
        }
        
        console.error('Failed to fetch user profile:', response.status);
        setIsLoading(false);
        return false;
      }
      
      const updatedUserData = await response.json();
      console.log('fetchUserProfile - Raw user data from API:', updatedUserData);
      
      // Ensure whatsappContact is a string, not an object
      let whatsappContactValue = updatedUserData.whatsappContact || '';
      if (typeof whatsappContactValue === 'object' && whatsappContactValue !== null) {
        // If it's an object, extract the actual WhatsApp number
        whatsappContactValue = (whatsappContactValue as any).whatsappContact || '';
      }
      
      const completeUser = {
        ...updatedUserData,
        id: updatedUserData._id,
        whatsappContact: whatsappContactValue
      };
      
      console.log('fetchUserProfile - Complete user object set:', completeUser);
      console.log('fetchUserProfile - User role:', completeUser.role);
      console.log('fetchUserProfile - User creatorType:', completeUser.creatorType);
      console.log('fetchUserProfile - User followersCount:', completeUser.followersCount);
      console.log('fetchUserProfile - User followingCount:', completeUser.followingCount);
      
      setUser(completeUser);
      localStorage.setItem('user', JSON.stringify(completeUser));
      setIsLoading(false);
      return true;
    } catch (error) {
      console.error('Error in fetchUserProfile:', error);
      setIsLoading(false);
      return false;
    }
  };

  const logout = () => {
    console.log('AuthProvider - logout called');
    setUser(null);
    // Check if we're in the browser before accessing localStorage
    if (typeof window !== 'undefined') {
      localStorage.removeItem('user');
      clearAuthTokens();
      // Redirect to login page
      window.location.href = '/login';
    }
  };

  const upgradeToCreator = async (creatorType: 'artist' | 'dj' | 'producer'): Promise<boolean> => {
    // Check if we're in the browser before accessing localStorage
    if (typeof window === 'undefined') {
      console.log('Not running in browser, cannot upgrade user');
      return false;
    }
    
    if (!user) {
      console.error('No user found for upgrade');
      return false;
    }

    try {
      console.log('Attempting to upgrade to creator:', { creatorType });
      
      let accessToken = getAccessToken();
      
      if (!accessToken) {
        console.error('No access token found');
        alert('Authentication error. Please log in again.');
        logout(); // Clear user data and redirect to login
        return false;
      }

      let response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/upgrade/to-creator`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({ creatorType })
      });

      console.log('Upgrade response status:', response.status);

      if (response.status === 401) {
        console.log('Token might be expired, attempting to refresh...');
        
        const refreshToken = canRefresh();
        if (refreshToken) {
          const newAccessToken = await refreshAccessToken();
          
          if (newAccessToken) {
            const refreshData = { accessToken: newAccessToken };
            
            accessToken = refreshData.accessToken;
            response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/upgrade/to-creator`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`
              },
              body: JSON.stringify({ creatorType })
            });
          } else {
            console.error('Token refresh failed');
            alert('Session expired. Please log in again.');
            logout();
            return false;
          }
        } else {
          console.error('No refresh token found');
          alert('Session expired. Please log in again.');
          logout();
          return false;
        }
      }

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Failed to upgrade to creator:', errorData.message);
        
        alert(`Upgrade failed: ${errorData.message || 'Unknown error'}`);
        return false;
      }

      const updatedUserData = await response.json();
      console.log('Upgrade successful:', updatedUserData);
      
      setUser(updatedUserData);
      localStorage.setItem('user', JSON.stringify(updatedUserData));
      
      return true;
    } catch (error) {
      console.error('Error upgrading to creator:', error);
      alert('An error occurred while upgrading your account. Please try again.');
      return false;
    }
  };

  const updateProfile = async (updatedData: Partial<User>): Promise<boolean> => {
    // Check if we're in the browser before accessing localStorage
    if (typeof window === 'undefined') {
      console.log('Not running in browser, cannot update profile');
      return false;
    }
    
    if (!user) {
      console.error('No user found for profile update');
      return false;
    }

    try {
      // Send update request to backend
      const updatedUser = await updateUserProfile(updatedData);
      
      if (!updatedUser) {
        console.error('Failed to update profile on backend');
        // Check if it's an authentication issue
        const accessToken = getAccessToken();
        if (!accessToken) {
          logout();
        }
        return false;
      }

      // Ensure whatsappContact is a string, not an object
      let whatsappContactValue = updatedUser.whatsappContact || '';
      if (typeof whatsappContactValue === 'object' && whatsappContactValue !== null) {
        // If it's an object, extract the actual WhatsApp number
        whatsappContactValue = (whatsappContactValue as any).whatsappContact || '';
      }

      // Update local state and localStorage with the response from backend
      const newUser = {
        ...user,
        ...updatedData,
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        creatorType: updatedUser.creatorType,
        avatar: updatedUser.avatar,
        bio: updatedUser.bio,
        genres: updatedUser.genres,
        followersCount: updatedUser.followersCount,
        whatsappContact: whatsappContactValue // Ensure it's a string
      };

      setUser(newUser);
      
      localStorage.setItem('user', JSON.stringify(newUser));
      
      return true;
    } catch (error) {
      console.error('Error updating profile:', error);
      return false;
    }
  }

  const updateWhatsAppContact = async (whatsappContact: string): Promise<boolean> => {
    // Check if we're in the browser before accessing localStorage
    if (typeof window === 'undefined') {
      console.log('Not running in browser, cannot update WhatsApp contact');
      return false;
    }
    
    if (!user) {
      console.log('No user found for WhatsApp contact update');
      return false;
    }

    try {
      // Call the update function
      const updatedUser = await updateUserWhatsAppContact(whatsappContact);

      if (!updatedUser) {
        console.log('Failed to update WhatsApp contact on backend');
        return false;
      }

      // Extract the whatsappContact from the response and ensure it's a string
      let updatedWhatsAppContact = updatedUser.whatsappContact || '';
      if (typeof updatedWhatsAppContact === 'object' && updatedWhatsAppContact !== null) {
        // If it's an object, extract the actual WhatsApp number
        updatedWhatsAppContact = (updatedWhatsAppContact as any).whatsappContact || '';
      }

      // Update local state and localStorage with the response from backend
      const newUser = {
        ...user,
        whatsappContact: updatedWhatsAppContact
      };

      setUser(newUser);

      localStorage.setItem('user', JSON.stringify(newUser));

      return true;
    } catch (error) {
      console.error('Error updating WhatsApp contact:', error);
      return false;
    }
  }

  const isAuthenticated = !!user
  const userRole = user?.role || null

  return (
    <AuthContext.Provider value={{ user, login, logout, upgradeToCreator, updateProfile, updateWhatsAppContact, fetchUserProfile, isAuthenticated, userRole, isLoading }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}