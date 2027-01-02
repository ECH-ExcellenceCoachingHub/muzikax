// Shapes of community posts as the backend sends them
// (backend/src/utils/communityPostFormat.js).

/** A MuzikaX track attached to a post. No audio URL: it is loaded on play. */
export interface RelatedTrack {
  id: string;
  title: string;
  coverURL: string;
  type: 'song' | 'beat' | 'mix';
  genre: string;
  paymentType: 'free' | 'paid';
  artist: string;
  artistId: string | null;
}

export interface CommunityComment {
  id?: string;
  _id?: string;
  text: string;
  createdAt: string;
  userName?: string;
  userAvatar?: string;
  userId?: { _id?: string; name?: string; avatar?: string } | string;
}

export interface Vibe {
  id: string;
  userId: { _id?: string; name?: string; avatar?: string } | string | null;
  userName: string;
  userAvatar?: string;
  userRole?: string;
  content: string;
  mediaUrl?: string;
  mediaThumbnail?: string;
  postType: 'text' | 'image' | 'video' | 'audio';
  relatedTrack?: RelatedTrack | null;
  likes: number;
  liked: boolean;
  comments: number;
  shares: number;
  createdAt: string;
}

/** The author's user id whether or not the backend populated it */
export const authorIdOf = (vibe: Pick<Vibe, 'userId'>): string => {
  const u = vibe.userId;
  if (!u) return '';
  return typeof u === 'object' ? String(u._id || '') : String(u);
};

/** Creators (artists, DJs, producers) post with their creator type as role */
export const isCreatorPost = (vibe: Pick<Vibe, 'userRole'>) =>
  !!vibe.userRole && vibe.userRole.toLowerCase() !== 'user';
