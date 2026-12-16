import { z } from 'zod';
import { LEAD_STATUS, LEAD_PRIORITY, USER_ROLE } from '../constants/index.js';

export const registerSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters').max(100),
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const updateProfileSchema = z.object({
  firstName: z.string().min(1).max(50).optional(),
  lastName: z.string().min(1).max(50).optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

export const createLocationSchema = z.object({
  name: z.string().min(2, 'Location name must be at least 2 characters').max(100),
  address: z.string().min(3, 'Address is required').max(255),
  city: z.string().min(2, 'City is required').max(100),
  state: z.string().max(100).optional(),
  country: z.string().min(2).max(100).default('United States'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radiusKm: z.number().positive().max(100).default(15),
});

export const updateLocationSchema = createLocationSchema.partial();

export const searchConfigSchema = z.object({
  name: z.string().min(2).max(100),
  category: z.string().min(2).max(100),
  locationId: z.string().uuid(),
  minRating: z.number().min(0).max(5).default(0),
  minReviews: z.number().int().min(0).default(0),
  scheduleCron: z.string().optional(),
  isActive: z.boolean().default(true),
});

export const discoverySearchQuerySchema = z.object({
  category: z.string().min(2, 'Category is required'),
  locationName: z.string().min(2).optional(),
  locationId: z.string().uuid().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(100).default(15),
  minRating: z.coerce.number().min(0).max(5).default(0),
  maxRating: z.coerce.number().min(0).max(5).optional(),
  minReviews: z.coerce.number().int().min(0).default(0),
  withoutWebsiteOnly: z.coerce.boolean().optional(),
});

export const startDiscoveryJobSchema = z.object({
  category: z.string().min(2, 'Category is required'),
  locationId: z.string().uuid().optional(),
  locationName: z.string().min(2).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radiusKm: z.number().min(1).max(100).default(15),
  minRating: z.number().min(0).max(5).default(0),
  minReviews: z.number().int().min(0).default(0),
});

export const importPlacesSchema = z.object({
  places: z.array(
    z.object({
      placeId: z.string().min(1),
      name: z.string().min(1),
      category: z.string().min(1),
      formattedAddress: z.string(),
      city: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
      rating: z.number().optional(),
      reviewsCount: z.number().optional(),
      googleWebsite: z.string().nullable().optional(),
      nationalPhoneNumber: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
    })
  ).min(1, 'At least one place must be provided for import'),
});

// Phase 4 CRM Validators
export const createContactSchema = z.object({
  name: z.string().min(1, 'Contact name is required').max(100),
  role: z.string().max(100).optional(),
  email: z.string().email('Valid email is required').optional().or(z.literal('')),
  phone: z.string().max(50).optional().or(z.literal('')),
  isPrimary: z.boolean().default(false),
});

export const updateContactSchema = createContactSchema.partial();

export const createNoteSchema = z.object({
  content: z.string().min(1, 'Note content cannot be empty').max(5000),
});

export const updateLeadStatusSchema = z.object({
  status: z.enum([
    'NEW',
    'QUALIFIED',
    'CONTACTED',
    'FOLLOW_UP',
    'INTERESTED',
    'MEETING',
    'PROPOSAL',
    'WON',
    'LOST',
    'DO_NOT_CONTACT',
  ]),
});

export const assignLeadSchema = z.object({
  userId: z.string().uuid().nullable(),
});

export const bulkStatusSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1, 'Select at least one lead'),
  status: z.enum([
    'NEW',
    'QUALIFIED',
    'CONTACTED',
    'FOLLOW_UP',
    'INTERESTED',
    'MEETING',
    'PROPOSAL',
    'WON',
    'LOST',
    'DO_NOT_CONTACT',
  ]),
});

export const bulkAssignSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1, 'Select at least one lead'),
  userId: z.string().uuid().nullable(),
});

export const bulkDeleteSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1, 'Select at least one lead'),
});

// Phase 5 AI Email & Outreach Validators
export const connectSmtpAccountSchema = z.object({
  emailAddress: z.string().email('Valid sender email address is required'),
  displayName: z.string().min(1).max(100).optional(),
  host: z.string().min(3, 'SMTP host is required').max(255),
  port: z.coerce.number().int().min(1).max(65535).default(587),
  secure: z.boolean().default(false),
  username: z.string().min(1, 'SMTP username is required').max(255),
  authSecret: z.string().min(1, 'SMTP API key or relay secret is required').max(500),
  isDefault: z.boolean().default(false),
});

export const generateEmailDraftSchema = z.object({
  leadId: z.string().uuid('Valid leadId is required'),
  emailAccountId: z.string().uuid().optional(),
  recipientEmail: z.string().email('Valid recipient email required').optional(),
  tone: z.enum(['PROFESSIONAL', 'FRIENDLY', 'DIRECT']).default('PROFESSIONAL'),
  customInstructions: z.string().max(1000).optional(),
  allowTemplateFallback: z.boolean().default(false),
});

export const createEmailDraftSchema = z.object({
  leadId: z.string().uuid('Valid leadId is required'),
  emailAccountId: z.string().uuid().optional(),
  recipientEmail: z.string().email('Valid recipient email required').optional(),
  subject: z.string().min(2, 'Subject is required').max(255),
  bodyHtml: z.string().min(5, 'HTML body is required').max(25000),
  bodyText: z.string().min(5, 'Plain text body is required').max(25000),
});

export const updateEmailDraftSchema = z.object({
  subject: z.string().min(2).max(255).optional(),
  bodyHtml: z.string().min(5).max(25000).optional(),
  bodyText: z.string().min(5).max(25000).optional(),
  emailAccountId: z.string().uuid().nullable().optional(),
  recipientEmail: z.string().email().optional(),
});

export const sendEmailDraftSchema = z.object({
  toEmail: z.string().email('Valid recipient email is required').optional(),
  emailAccountId: z.string().uuid().optional(),
});

export const addSuppressionSchema = z
  .object({
    email: z.string().email('Valid email is required').optional(),
    domain: z
      .string()
      .min(3)
      .max(255)
      .regex(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Valid domain is required')
      .optional(),
    reason: z.enum(['UNSUBSCRIBED', 'BOUNCED', 'COMPLAINT', 'MANUAL_DO_NOT_CONTACT']).default('UNSUBSCRIBED'),
  })
  .refine((data) => Boolean(data.email || data.domain), {
    message: 'Either email or domain must be provided',
  });

// Phase 6 Automation, Follow-ups, Multi-location Discovery & Campaigns Validators
export const multiLocationDiscoverySchema = z.object({
  category: z.string().min(2, 'Category is required').max(100),
  locationIds: z.array(z.string().uuid()).min(1, 'Select at least one saved location').max(25),
  minRating: z.number().min(0).max(5).default(0),
  minReviews: z.number().int().min(0).default(0),
});

export const updateSearchConfigSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  category: z.string().min(2).max(100).optional(),
  minRating: z.number().min(0).max(5).optional(),
  minReviews: z.number().int().min(0).optional(),
  scheduleCron: z.string().min(5).max(100).optional(),
  isActive: z.boolean().optional(),
});

export const scheduleFollowUpsSchema = z.object({
  leadId: z.string().uuid('Valid leadId is required'),
  emailDraftId: z.string().uuid().optional(),
  intervalsDays: z
    .array(z.number().int().min(1).max(90))
    .min(1, 'Provide at least one follow-up interval')
    .max(6)
    .default([3, 7, 14]),
  baseDate: z.string().datetime().optional(),
});

export const cancelFollowUpSchema = z.object({
  reason: z.string().min(2).max(255).default('MANUAL_CANCEL'),
});

export const recordInboundReplySchema = z.object({
  leadId: z.string().uuid().optional(),
  threadId: z.string().min(1).optional(),
  fromEmail: z.string().email('Valid sender email is required'),
  toEmail: z.string().email().optional(),
  subject: z.string().min(1).max(255),
  bodyText: z.string().min(1).max(25000),
  bodyHtml: z.string().max(50000).optional(),
  messageId: z.string().max(255).optional(),
});

export const createCampaignSchema = z.object({
  name: z.string().min(2, 'Campaign name is required').max(120),
  description: z.string().max(1000).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED']).default('DRAFT'),
  settings: z.record(z.unknown()).optional(),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export const enrollCampaignLeadsSchema = z.object({
  leadIds: z.array(z.string().uuid()).min(1, 'Select at least one lead to enroll'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type SearchConfigInput = z.infer<typeof searchConfigSchema>;
export type DiscoverySearchQueryInput = z.infer<typeof discoverySearchQuerySchema>;
export type StartDiscoveryJobInput = z.infer<typeof startDiscoveryJobSchema>;
export type ImportPlacesInput = z.infer<typeof importPlacesSchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateLeadStatusInput = z.infer<typeof updateLeadStatusSchema>;
export type AssignLeadInput = z.infer<typeof assignLeadSchema>;
export type BulkStatusInput = z.infer<typeof bulkStatusSchema>;
export type BulkAssignInput = z.infer<typeof bulkAssignSchema>;
export type BulkDeleteInput = z.infer<typeof bulkDeleteSchema>;
export type ConnectSmtpAccountInput = z.infer<typeof connectSmtpAccountSchema>;
export type GenerateEmailDraftInput = z.infer<typeof generateEmailDraftSchema>;
export type CreateEmailDraftInput = z.infer<typeof createEmailDraftSchema>;
export type UpdateEmailDraftInput = z.infer<typeof updateEmailDraftSchema>;
export type SendEmailDraftInput = z.infer<typeof sendEmailDraftSchema>;
export type AddSuppressionInput = z.infer<typeof addSuppressionSchema>;
export type MultiLocationDiscoveryInput = z.infer<typeof multiLocationDiscoverySchema>;
export type UpdateSearchConfigInput = z.infer<typeof updateSearchConfigSchema>;
export type ScheduleFollowUpsInput = z.infer<typeof scheduleFollowUpsSchema>;
export type CancelFollowUpInput = z.infer<typeof cancelFollowUpSchema>;
export type RecordInboundReplyInput = z.infer<typeof recordInboundReplySchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
export type EnrollCampaignLeadsInput = z.infer<typeof enrollCampaignLeadsSchema>;
