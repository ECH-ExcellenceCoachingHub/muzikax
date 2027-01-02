import { apiJson } from '../../lib/apiClient';
import type { Vibe } from './types';

/**
 * Like or unlike a post. Updates at once, then settles on the server's
 * numbers; a failed request puts the post back as it was.
 */
export async function toggleLike(vibe: Vibe, onChange: (vibe: Vibe) => void) {
  const next = { ...vibe, liked: !vibe.liked, likes: Math.max(0, vibe.likes + (vibe.liked ? -1 : 1)) };
  onChange(next);
  try {
    const data = await apiJson<{ likes: number; liked: boolean }>(`/api/community/posts/${vibe.id}/like`, { method: 'POST' });
    onChange({ ...next, likes: data.likes, liked: data.liked });
  } catch {
    onChange(vibe);
  }
}

/** Double-tap: like only; a second double-tap never unlikes */
export function likeIfNotLiked(vibe: Vibe, onChange: (vibe: Vibe) => void) {
  if (!vibe.liked) toggleLike(vibe, onChange);
}
