// Comments of the track that is playing: loaded whenever the track changes
import { useEffect, useState } from 'react';
import { fetchCommentsForTrack, addCommentToTrack } from '../../services/trackService';
import type { Comment, Track } from './types';

export function useTrackComments(currentTrack: Track | null) {
  const [comments, setComments] = useState<Comment[]>([]);

  // Load comments when currentTrack changes
  useEffect(() => {
    const loadCommentsForTrack = async () => {
      if (currentTrack?.id) {
        try {
          const trackComments = await fetchCommentsForTrack(currentTrack.id);
          // Convert timestamp format if needed
          const formattedComments = trackComments.map((comment: any) => ({
            id: comment._id,
            userId: comment.userId._id || comment.userId,
            username: comment.userId.name || 'Unknown User',
            text: comment.text,
            timestamp: comment.createdAt
          }));
          setComments(formattedComments);
        } catch (error) {
          console.error('Error loading comments:', error);
          setComments([]);
        }
      } else {
        setComments([]);
      }
    };

    loadCommentsForTrack();
  }, [currentTrack?.id]);

  const addComment = async (comment: Omit<Comment, 'id' | 'timestamp'>) => {
    if (!currentTrack?.id) {
      console.error('Cannot add comment: No current track');
      return;
    }

    try {
      // Add comment to backend
      const newComment = await addCommentToTrack(currentTrack.id, comment.text);
      
      // Format the comment to match our frontend structure
      const formattedComment: Comment = {
        id: newComment._id,
        userId: newComment.userId._id || newComment.userId,
        username: newComment.userId.name || comment.username,
        text: newComment.text,
        timestamp: newComment.createdAt
      };
      
      // Update the comments state
      setComments(prev => [...prev, formattedComment]);
    } catch (error: any) {
      console.error('Error adding comment:', error);
      // Fallback to local-only comment if backend fails
      const fallbackComment: Comment = {
        id: Date.now().toString(),
        ...comment,
        timestamp: new Date().toISOString()
      };
      setComments(prev => [...prev, fallbackComment]);
    }
  };

  const removeComment = (commentId: string) => {
    setComments(prev => prev.filter(comment => comment.id !== commentId));
  };

  // New function to load comments from backend
  const loadComments = async (trackId: string) => {
    try {
      const trackComments = await fetchCommentsForTrack(trackId);
      // Convert timestamp format if needed
      const formattedComments = trackComments.map((comment: any) => ({
        id: comment._id,
        userId: comment.userId._id || comment.userId,
        username: comment.userId.name || 'Unknown User',
        text: comment.text,
        timestamp: comment.createdAt
      }));
      setComments(formattedComments);
    } catch (error: any) {
      console.error('Error loading comments:', error);
      setComments([]);
    }
  };

  return { comments, addComment, removeComment, loadComments };
}
