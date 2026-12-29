import type { UserInformation, UserProfile } from '../types/index.js';

export class SolvedAcError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfter?: string | null
  ) {
    super(message);
  }
}

const request = async <T>(path: string): Promise<T> => {
  const clientId = process.env.SOLVEDAC_CLIENT_ID;
  const clientSecret = process.env.SOLVEDAC_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new SolvedAcError(500, 'solved.ac API credentials are missing');
  }

  const response = await fetch(`https://solved.ac/api/v4/${path}`, {
    headers: {
      Accept: 'application/json',
      'x-client-id': clientId,
      'x-client-secret': clientSecret,
    },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });

  if (response.status === 404) {
    throw new SolvedAcError(404, 'User not found');
  }
  if (response.status === 429) {
    throw new SolvedAcError(
      429,
      'solved.ac rate limit exceeded',
      response.headers.get('Retry-After')
    );
  }
  if (!response.ok) {
    throw new SolvedAcError(502, 'solved.ac API request failed');
  }
  return response.json();
};

const fetchRank = async (handle: string) => {
  // The ranking search only matches prefixes of at least two characters.
  if (handle.length < 2) return null;
  const query = new URLSearchParams({ q: handle, sort: 'rating' });
  const { exact } = await request<{
    exact: { handle: string; rank: number } | null;
  }>(`rankings/users/search?${query}`);
  return exact?.handle === handle && Number.isInteger(exact.rank)
    ? exact.rank
    : null;
};

const fetchBadge = async (imageUrl: string) => {
  const url = new URL(imageUrl, 'https://solved.ac');
  if (
    url.protocol !== 'https:' ||
    (url.hostname !== 'solved.ac' && !url.hostname.endsWith('.solved.ac'))
  ) {
    return null;
  }

  // Never send application credentials with a badge request.
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(3000),
  });
  const type = response.headers
    .get('content-type')
    ?.split(';')[0]
    .trim()
    .toLowerCase();
  if (
    !response.ok ||
    !type ||
    !/^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/.test(type)
  ) {
    return null;
  }
  const image = Buffer.from(await response.arrayBuffer()).toString('base64');
  return `data:${type};base64,${image}`;
};

export const fetchUserInformation = async (
  handle: string
): Promise<UserInformation> => {
  const profile = await request<UserProfile>(
    `users/${encodeURIComponent(handle)}`
  );
  if (
    typeof profile?.handle !== 'string' ||
    !profile.handle ||
    (profile.bio !== null && typeof profile.bio !== 'string') ||
    !Number.isInteger(profile.rating) ||
    !Number.isInteger(profile.solvedCount) ||
    !Number.isInteger(profile.class) ||
    profile.class < 0 ||
    profile.class > 10 ||
    (profile.tier !== null &&
      (!Number.isInteger(profile.tier) ||
        profile.tier < 0 ||
        profile.tier > 31))
  ) {
    throw new SolvedAcError(502, 'Invalid solved.ac profile');
  }

  const { badge, ...user } = profile;
  const [rank, badgeImage] = await Promise.all([
    fetchRank(user.handle).catch(() => null),
    badge?.imageUrl ? fetchBadge(badge.imageUrl).catch(() => null) : null,
  ]);
  return { ...user, rank, badgeImage };
};
