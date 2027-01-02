'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLanguage } from '../../contexts/LanguageContext';
import { apiFetch, apiJson } from '../../lib/apiClient';
import { Avatar } from './PostCard';

interface Creator {
  _id: string;
  name: string;
  avatar?: string;
  creatorType?: string;
}

interface ArtistsRowProps {
  /** Ids the signed-in user follows, from their profile */
  followingIds: string[];
  onFollowChange?: () => void;
}

/** "Discover artists": a horizontal row of creators with follow buttons */
export default function ArtistsRow({ followingIds, onFollowChange }: ArtistsRowProps) {
  const { t } = useLanguage();
  const [artists, setArtists] = useState<Creator[] | null>(null);
  // Follows changed here, on top of what the profile says
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const isFollowing = (id: string) => (id in overrides ? overrides[id] : followingIds.includes(id));

  useEffect(() => {
    let cancelled = false;
    apiJson<{ users?: Creator[] }>('/api/public/creators?limit=20', { auth: false })
      .then((data) => !cancelled && setArtists(Array.isArray(data.users) ? data.users : []))
      .catch(() => !cancelled && setArtists([]));
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = async (id: string) => {
    const was = isFollowing(id);
    setOverrides((prev) => ({ ...prev, [id]: !was }));
    const response = await apiFetch(`/api/following/${was ? 'unfollow' : 'follow'}/${id}`, {
      method: was ? 'DELETE' : 'POST',
    }).catch(() => null);
    if (response?.ok) onFollowChange?.();
    else setOverrides((prev) => ({ ...prev, [id]: was }));
  };

  if (artists && artists.length === 0) return null;

  return (
    <section aria-label={t('discoverArtists')}>
      <h2 className="mb-3 text-[17px] font-bold text-text-primary">{t('discoverArtists')}</h2>
      <div className="-mx-4 px-4 scroll-px-4 flex gap-3 overflow-x-auto scrollbar-hide snap-x pb-1">
        {(artists || Array.from({ length: 5 }, () => null)).map((a, i) =>
          a ? (
            <div key={a._id} className="snap-start flex-shrink-0 w-[132px] rounded-3xl bg-surface border border-line p-3 flex flex-col items-center text-center">
              <Link href={`/profile/${a._id}`} className="flex flex-col items-center min-w-0 w-full">
                <Avatar src={a.avatar} name={a.name} size={64} />
                <span className="mt-2 w-full truncate text-[14px] font-semibold text-text-primary">{a.name}</span>
                <span className="w-full truncate text-[12px] text-text-muted capitalize">{a.creatorType || t('artists')}</span>
              </Link>
              <button
                type="button"
                onClick={() => toggle(a._id)}
                className={`mt-2.5 w-full h-8 rounded-full text-[13px] font-bold transition-colors ${
                  isFollowing(a._id)
                    ? 'bg-surface-elevated border border-line text-text-primary'
                    : 'bg-primary text-on-flame hover:bg-primary-hover'
                }`}
              >
                {isFollowing(a._id) ? t('following') : t('follow')}
              </button>
            </div>
          ) : (
            <div key={i} className="flex-shrink-0 w-[132px] h-[172px] rounded-3xl bg-surface border border-line animate-pulse" aria-hidden />
          )
        )}
      </div>
    </section>
  );
}
