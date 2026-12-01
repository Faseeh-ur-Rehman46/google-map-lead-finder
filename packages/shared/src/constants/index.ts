// Lead Statuses
export const LEAD_STATUS = {
  NEW: 'NEW',
  QUALIFIED: 'QUALIFIED',
  CONTACTED: 'CONTACTED',
  FOLLOW_UP: 'FOLLOW_UP',
  INTERESTED: 'INTERESTED',
  MEETING: 'MEETING',
  PROPOSAL: 'PROPOSAL',
  WON: 'WON',
  LOST: 'LOST',
  DO_NOT_CONTACT: 'DO_NOT_CONTACT',
} as const;

export type LeadStatus = (typeof LEAD_STATUS)[keyof typeof LEAD_STATUS];

// Lead Priority / Classification
export const LEAD_PRIORITY = {
  HOT: 'HOT',
  WARM: 'WARM',
  COLD: 'COLD',
} as const;

export type LeadPriority = (typeof LEAD_PRIORITY)[keyof typeof LEAD_PRIORITY];

// Website Statuses
export const WEBSITE_STATUS = {
  VERIFIED_MISSING: 'VERIFIED_MISSING',
  BROKEN: 'BROKEN',
  OUTDATED: 'OUTDATED',
  BASIC: 'BASIC',
  UNVERIFIED: 'UNVERIFIED',
  PROFESSIONAL: 'PROFESSIONAL',
} as const;

export type WebsiteStatus = (typeof WEBSITE_STATUS)[keyof typeof WEBSITE_STATUS];

// Scoring Weights (Deterministic 0-100)
export const SCORING_RULES = {
  WEBSITE: {
    VERIFIED_MISSING: 35,
    BROKEN: 30,
    OUTDATED: 25,
    BASIC: 15,
    UNVERIFIED: 0,
    PROFESSIONAL: 0,
  },
  RATING_4_OR_ABOVE: 20,
  REVIEWS_50_TO_99: 15,
  REVIEWS_100_PLUS: 25,
  VALID_CONTACT_CHANNEL: 10,
  CONFIRMED_ACTIVE: 10,
} as const;

// User Roles
export const USER_ROLE = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
  VIEWER: 'VIEWER',
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

// Job Statuses
export const JOB_STATUS = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export type JobStatus = (typeof JOB_STATUS)[keyof typeof JOB_STATUS];

// Categories
export const BUSINESS_CATEGORIES = [
  'Restaurants',
  'Car dealerships',
  'Clinics',
  'Real estate',
  'Hotels',
  'Gyms',
  'Dental Practices',
  'Law Firms',
  'Accountants',
  'Roofing & Construction',
  'HVAC & Plumbing',
  'Other businesses',
] as const;

export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

// Follow-up standard intervals (days)
export const DEFAULT_FOLLOWUP_DAYS = [3, 7, 14] as const;
