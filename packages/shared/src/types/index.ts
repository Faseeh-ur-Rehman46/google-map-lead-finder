import { LeadStatus, LeadPriority, WebsiteStatus, UserRole, JobStatus } from '../constants/index.js';

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  avatarUrl?: string | null;
  organizationId: string;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  plan: string;
  createdAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: UserSummary;
  organization: OrganizationSummary;
  tokens: AuthTokens;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    pageSize?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface LeadScoreBreakdown {
  websiteScore: number;
  websiteStatus: WebsiteStatus;
  ratingScore: number;
  reviewsScore: number;
  contactScore: number;
  activeScore: number;
  totalScore: number;
  priority: LeadPriority;
}

export interface PlaceResult {
  placeId: string;
  name: string;
  formattedAddress: string;
  city?: string;
  state?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  rating?: number;
  reviewsCount?: number;
  googleWebsite?: string;
  nationalPhoneNumber?: string;
  email?: string;
  types?: string[];
  businessStatus?: string;
  isExistingLead?: boolean;
}

export interface PlaceSearchParams {
  query?: string;
  category?: string;
  location?: {
    latitude: number;
    longitude: number;
    radiusMeters?: number;
  };
  address?: string;
  minRating?: number;
  maxRating?: number;
  minReviews?: number;
  withoutWebsiteOnly?: boolean;
  pageToken?: string;
  pageSize?: number;
}

export interface PlaceSearchResponse {
  places: PlaceResult[];
  nextPageToken?: string;
  totalFound?: number;
  provider: string;
  mode: 'real' | 'mock';
}

export interface DiscoveryJobStats {
  id: string;
  status: JobStatus;
  totalFound: number;
  totalProcessed: number;
  totalQualified: number;
  duplicatesSkipped: number;
  startedAt?: string;
  completedAt?: string;
  errors?: string[];
}
