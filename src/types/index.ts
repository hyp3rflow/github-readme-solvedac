// Fields used from GET /api/v4/users/{handle}.
export interface UserProfile {
  handle: string;
  bio: string | null;
  solvedCount: number;
  tier: number | null;
  rating: number;
  class: number;
  badge: { imageUrl: string } | null;
}

export interface UserInformation extends Omit<UserProfile, 'badge'> {
  rank: number | null;
  badgeImage: string | null;
}

export type TierRank =
  | 'Unrated'
  | 'Bronze'
  | 'Silver'
  | 'Gold'
  | 'Platinum'
  | 'Diamond'
  | 'Ruby'
  | 'Master';

export type TierDivision = 'I' | 'II' | 'III' | 'IV' | 'V';
