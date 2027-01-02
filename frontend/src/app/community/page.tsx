'use client';

import { Fragment, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiFetch, apiJson } from '../../lib/apiClient';
import ArtistsRow from '../../components/community/ArtistsRow';
import Composer from '../../components/community/Composer';
import PostCard, { PostSkeleton } from '../../components/community/PostCard';
import VideoViewer from '../../components/community/VideoViewer';
import { isCreatorPost, type Vibe } from '../../components/community/types';

type Tab = 'all' | 'music' | 'artists' | 'flip';

// Normalise what the backend sends into the card's shape
const normalise = (post: Vibe & { _id?: string }): Vibe => ({
  ...post,
  id: String(post.id || post._id),
  likes: post.likes || 0,
  liked: !!post.liked,
  comments: typeof post.comments === 'number' ? post.comments : 0,
  shares: post.shares || 0,
  relatedTrack: post.relatedTrack || null,
});

/** Where the "Discover artists" row sits in the All feed */
const ARTISTS_ROW_AFTER = 2;

function CommunityContent() {
  const { t } = useLanguage();
  const { user, isLoading, fetchUserProfile } = useAuth();
  const searchParams = useSearchParams();
  const postIdFromUrl = searchParams.get('postId');

  const [tab, setTab] = useState<Tab>('all');
  const [posts, setPosts] = useState<Vibe[] | null>(null);
  const [trending, setTrending] = useState<Vibe[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [toast, setToast] = useState('');
  const [highlightDone, setHighlightDone] = useState(false);
  const [viewerStartId, setViewerStartId] = useState<string | null>(null);
  const closeViewer = useCallback(() => setViewerStartId(null), []);

  // The community is for signed-in listeners
  useEffect(() => {
    if (isLoading || user) return;
    const timer = setTimeout(() => {
      const here = window.location.pathname + window.location.search;
      window.location.href = `/login?redirect=${encodeURIComponent(here)}`;
    }, 100);
    return () => clearTimeout(timer);
  }, [user, isLoading]);

  const loadPosts = useCallback(
    () =>
      apiJson<{ posts: Vibe[] }>('/api/community/posts?limit=50')
        .then((data) => {
          setLoadError(false);
          setPosts((data.posts || []).map(normalise));
        })
        .catch(() => {
          setLoadError(true);
          setPosts((prev) => prev || []);
        }),
    []
  );

  const signedIn = !!user;
  useEffect(() => {
    if (signedIn) loadPosts();
  }, [signedIn, loadPosts]);

  // Flip! = the most liked and discussed posts lately
  useEffect(() => {
    if (tab !== 'flip' || trending) return;
    apiJson<{ posts: Vibe[] }>('/api/community/posts/trending?period=month&limit=30')
      .then((data) => setTrending((data.posts || []).map(normalise)))
      .catch(() => setTrending([]));
  }, [tab, trending]);

  // Opened from a shared link: bring that post into view and mark it briefly
  useEffect(() => {
    if (!postIdFromUrl || !posts?.length) return;
    const el = document.getElementById(`vibe-${postIdFromUrl}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = setTimeout(() => setHighlightDone(true), 3000);
    return () => clearTimeout(timer);
  }, [postIdFromUrl, posts]);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(''), 2500);
  };

  const updatePost = (next: Vibe) => {
    const swap = (list: Vibe[] | null) => list && list.map((p) => (p.id === next.id ? next : p));
    setPosts(swap);
    setTrending(swap);
  };

  const removePost = (id: string) => {
    const drop = (list: Vibe[] | null) => list && list.filter((p) => p.id !== id);
    setPosts(drop);
    setTrending(drop);
  };

  const sharePost = async (vibe: Vibe) => {
    const url = `${window.location.origin}/community?postId=${vibe.id}`;
    const text = t('checkOutVibe', { title: vibe.content.slice(0, 50) });
    try {
      if (navigator.share) {
        await navigator.share({ title: 'MuzikaX Community', text, url });
        showToast(t('postSharedSuccess'));
      } else {
        await navigator.clipboard.writeText(url);
        showToast(t('linkCopied'));
      }
      apiFetch(`/api/community/posts/${vibe.id}/share`, { method: 'POST' })
        .then((r) => r.ok && updatePost({ ...vibe, shares: (vibe.shares || 0) + 1 }))
        .catch(() => {});
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') showToast(t('failedToCopyLink'));
    }
  };

  const followingIds = useMemo(
    () =>
      (user?.following || [])
        .map((f: unknown) => (f && typeof f === 'object' ? String((f as { _id?: string; id?: string })._id || (f as { id?: string }).id || '') : String(f || '')))
        .filter(Boolean),
    [user?.following]
  );

  const visible = useMemo(() => {
    if (tab === 'flip') return trending;
    if (!posts) return null;
    if (tab === 'music') return posts.filter((p) => p.relatedTrack);
    if (tab === 'artists') return posts.filter(isCreatorPost);
    return posts;
  }, [tab, posts, trending]);

  // The viewer swipes through the videos of the list being shown
  const videoPosts = useMemo(
    () => (visible || []).filter((p) => p.postType === 'video' && p.mediaUrl),
    [visible]
  );

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <span className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'all', label: t('all') },
    { id: 'music', label: t('music') },
    { id: 'artists', label: t('artists') },
    { id: 'flip', label: t('flip') },
  ];

  const emptyText = tab === 'music' ? t('communityEmptyMusic') : tab === 'artists' ? t('communityEmptyArtists') : t('noVibesYet');
  const artistsRow = <ArtistsRow followingIds={followingIds} onFollowChange={fetchUserProfile} />;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-2xl mx-auto px-4 pt-4 md:pt-8 pb-28 space-y-4">
        <header>
          <h1 className="font-display font-bold text-[28px] leading-[34px] md:text-4xl md:leading-[44px] tracking-tight text-text-primary">
            {t('vibes')}
          </h1>
          <p className="mt-1.5 text-sm md:text-base text-text-secondary">{t('vibesSubtitle')}</p>
        </header>

        <Composer user={user} onPosted={(vibe) => setPosts((prev) => [normalise(vibe), ...(prev || [])])} />

        <nav className="-mx-4 px-4 flex gap-2 overflow-x-auto scrollbar-hide" aria-label="Filter posts">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
              className={`flex-shrink-0 h-9 px-4 rounded-full text-[14px] font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-text-primary text-background'
                  : 'bg-surface border border-line text-text-secondary hover:text-text-primary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {loadError && tab !== 'flip' && (
          <div className="rounded-2xl border border-line bg-surface p-4 flex items-center justify-between gap-3">
            <p className="text-[14px] text-text-secondary">{t('couldNotLoadPosts')}</p>
            <button type="button" onClick={loadPosts} className="flex-shrink-0 h-9 px-4 rounded-full bg-surface-elevated border border-line text-sm font-semibold text-text-primary">
              {t('retry')}
            </button>
          </div>
        )}

        <div className="space-y-4">
          {visible === null ? (
            <>
              <PostSkeleton />
              <PostSkeleton />
            </>
          ) : visible.length === 0 ? (
            <>
              <div className="rounded-3xl border border-dashed border-line p-8 text-center">
                <p className="text-[15px] text-text-secondary">{emptyText}</p>
              </div>
              {tab === 'all' && artistsRow}
            </>
          ) : (
            visible.map((vibe, index) => (
              <Fragment key={vibe.id}>
                <PostCard
                  vibe={vibe}
                  currentUser={user}
                  onChange={updatePost}
                  onDelete={removePost}
                  onShare={sharePost}
                  onOpenVideo={setViewerStartId}
                  highlighted={!highlightDone && postIdFromUrl === vibe.id}
                />
                {tab === 'all' && (index === ARTISTS_ROW_AFTER - 1 || (visible.length < ARTISTS_ROW_AFTER && index === visible.length - 1)) && artistsRow}
              </Fragment>
            ))
          )}
        </div>
      </div>

      {viewerStartId && videoPosts.length > 0 && (
        <VideoViewer videos={videoPosts} startId={viewerStartId} onClose={closeViewer} onChange={updatePost} />
      )}

      {toast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-[10001] px-4 py-2.5 rounded-full bg-text-primary text-background text-sm font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function CommunityPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background">
          <span className="w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
        </div>
      }
    >
      <CommunityContent />
    </Suspense>
  );
}
