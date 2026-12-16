import { prisma, JobStatus, LeadStatus, LeadPriority } from '@leadfinder/database';
import {
  DiscoverySearchQueryInput,
  StartDiscoveryJobInput,
  ImportPlacesInput,
  MultiLocationDiscoveryInput,
  UpdateSearchConfigInput,
  PlaceResult,
  PlaceSearchResponse,
} from '@leadfinder/shared';
import { getPlacesProvider } from '../places/places.factory.js';
import { enrichPlaces } from '../places/place-enrichment.service.js';
import { NotFoundError, BadRequestError } from '../../utils/errors.util.js';

export class DiscoveryService {
  async search(organizationId: string, params: DiscoverySearchQueryInput): Promise<PlaceSearchResponse> {
    const provider = getPlacesProvider();

    let locationCoords: { latitude: number; longitude: number; radiusMeters?: number } | undefined;
    let locationAddress = params.locationName;

    if (params.locationId) {
      try {
        const loc = await prisma.location.findFirst({
          where: { id: params.locationId, organizationId },
        });
        if (loc) {
          locationAddress = `${loc.name}, ${loc.city}, ${loc.state || ''} ${loc.country}`;
          if (loc.latitude && loc.longitude) {
            locationCoords = {
              latitude: loc.latitude,
              longitude: loc.longitude,
              radiusMeters: (loc.radiusKm || 15) * 1000,
            };
          }
        }
      } catch {
        // Fallback if DB is disconnected
      }
    } else if (params.latitude && params.longitude) {
      locationCoords = {
        latitude: params.latitude,
        longitude: params.longitude,
        radiusMeters: (params.radiusKm || 15) * 1000,
      };
    }

    const searchResponse = await provider.searchByText({
      query: `${params.category} in ${locationAddress || 'area'}`,
      category: params.category,
      address: locationAddress,
      location: locationCoords,
      minRating: params.minRating,
      maxRating: params.maxRating,
      minReviews: params.minReviews,
      withoutWebsiteOnly: params.withoutWebsiteOnly,
    });

    // Check Place ID duplicates against existing PlaceReference in this organization
    const placeIds = searchResponse.places.map((p) => p.placeId);
    let existingSet = new Set<string>();

    try {
      const existingReferences = await prisma.placeReference.findMany({
        where: {
          organizationId,
          placeId: { in: placeIds },
        },
        select: { placeId: true },
      });
      existingSet = new Set(existingReferences.map((r) => r.placeId));
    } catch {
      // In dev/test when DB is disconnected, proceed with places
    }

    const enrichedWithContacts = await enrichPlaces(searchResponse.places);
    const filteredPlaces = params.withoutWebsiteOnly
      ? enrichedWithContacts.filter((p) => !p.googleWebsite)
      : enrichedWithContacts;

    const enrichedPlaces: PlaceResult[] = filteredPlaces.map((place) => ({
      ...place,
      isExistingLead: existingSet.has(place.placeId),
    }));

    return {
      ...searchResponse,
      places: enrichedPlaces,
    };
  }

  async importPlaces(organizationId: string, input: ImportPlacesInput) {
    let importedCount = 0;
    let duplicatesSkipped = 0;

    for (const place of input.places) {
      // Duplicate detection
      const existingRef = await prisma.placeReference.findUnique({
        where: {
          organizationId_placeId: {
            organizationId,
            placeId: place.placeId,
          },
        },
      });

      if (existingRef) {
        duplicatesSkipped++;
        continue;
      }

      await prisma.$transaction(async (tx) => {
        const placeRef = await tx.placeReference.create({
          data: {
            organizationId,
            placeId: place.placeId,
            source: 'GOOGLE_PLACES',
            name: place.name,
            address: place.formattedAddress,
            latitude: place.latitude || null,
            longitude: place.longitude || null,
            rawData: {
              types: [],
              importedAt: new Date().toISOString(),
            },
          },
        });

        // Compute preliminary initial score based on available data
        let initialScore = 0;
        if (!place.googleWebsite) {
          initialScore += 35; // Verified missing candidate
        }
        if ((place.rating || 0) >= 4.0) {
          initialScore += 20;
        }
        if ((place.reviewsCount || 0) >= 100) {
          initialScore += 25;
        } else if ((place.reviewsCount || 0) >= 50) {
          initialScore += 15;
        }
        if (place.nationalPhoneNumber) {
          initialScore += 10;
        }
        initialScore += 10; // Active business

        const priority =
          initialScore >= 80 ? LeadPriority.HOT : initialScore >= 50 ? LeadPriority.WARM : LeadPriority.COLD;

        const createdLead = await tx.lead.create({
          data: {
            organizationId,
            placeReferenceId: placeRef.id,
            businessName: place.name,
            category: place.category,
            address: place.formattedAddress,
            city: place.city || 'Unknown',
            state: place.state || null,
            country: place.country || 'United States',
            phone: place.nationalPhoneNumber || null,
            googleWebsite: place.googleWebsite || null,
            rating: place.rating || null,
            reviewsCount: place.reviewsCount || 0,
            status: LeadStatus.NEW,
            priority,
            totalScore: Math.min(initialScore, 100),
          },
        });

        if (place.email || place.nationalPhoneNumber) {
          await tx.leadContact.create({
            data: {
              leadId: createdLead.id,
              name: place.name,
              role: 'Business Contact',
              email: place.email || null,
              phone: place.nationalPhoneNumber || null,
              isPrimary: true,
            },
          });
        }
      });

      importedCount++;
    }

    return {
      importedCount,
      duplicatesSkipped,
      totalSubmitted: input.places.length,
    };
  }

  async createDiscoveryJob(organizationId: string, input: StartDiscoveryJobInput) {
    const job = await prisma.discoveryJob.create({
      data: {
        organizationId,
        status: JobStatus.PENDING,
        startedAt: new Date(),
      },
    });

    // Execute discovery in background worker or async pipeline
    this.runDiscoveryJobAsync(job.id, organizationId, input).catch((err) => {
      console.error(`[DiscoveryJob:${job.id}] Execution failed:`, err);
    });

    return job;
  }

  private async runDiscoveryJobAsync(jobId: string, organizationId: string, input: StartDiscoveryJobInput) {
    await prisma.discoveryJob.update({
      where: { id: jobId },
      data: { status: JobStatus.PROCESSING },
    });

    try {
      const searchResult = await this.search(organizationId, {
        category: input.category,
        locationId: input.locationId,
        locationName: input.locationName,
        latitude: input.latitude,
        longitude: input.longitude,
        radiusKm: input.radiusKm,
        minRating: input.minRating,
        minReviews: input.minReviews,
      });

      const importResult = await this.importPlaces(organizationId, {
        places: searchResult.places.map((p) => ({
          placeId: p.placeId,
          name: p.name,
          category: input.category,
          formattedAddress: p.formattedAddress,
          city: p.city,
          state: p.state,
          country: p.country,
          latitude: p.latitude,
          longitude: p.longitude,
          rating: p.rating,
          reviewsCount: p.reviewsCount,
          googleWebsite: p.googleWebsite,
          nationalPhoneNumber: p.nationalPhoneNumber,
        })),
      });

      await prisma.discoveryJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.COMPLETED,
          totalFound: searchResult.places.length,
          totalProcessed: importResult.totalSubmitted,
          totalQualified: importResult.importedCount,
          completedAt: new Date(),
        },
      });
    } catch (err: any) {
      await prisma.discoveryJob.update({
        where: { id: jobId },
        data: {
          status: JobStatus.FAILED,
          errors: [err.message || 'Discovery job failed'],
          completedAt: new Date(),
        },
      });
    }
  }

  async getJob(organizationId: string, jobId: string) {
    const job = await prisma.discoveryJob.findFirst({
      where: { id: jobId, organizationId },
    });
    if (!job) {
      throw new NotFoundError('Discovery job not found');
    }
    return job;
  }

  async listJobs(organizationId: string) {
    return prisma.discoveryJob.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async cancelJob(organizationId: string, jobId: string) {
    const job = await this.getJob(organizationId, jobId);
    if (job.status === JobStatus.COMPLETED || job.status === JobStatus.FAILED) {
      throw new BadRequestError('Cannot cancel an already finished job');
    }

    return prisma.discoveryJob.update({
      where: { id: jobId },
      data: {
        status: JobStatus.CANCELLED,
        completedAt: new Date(),
      },
    });
  }

  // Search Configurations (Automated Scheduled Discovery)
  async listConfigs(organizationId: string) {
    return prisma.searchConfig.findMany({
      where: { organizationId },
      include: { location: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createConfig(organizationId: string, input: any) {
    return prisma.searchConfig.create({
      data: {
        organizationId,
        locationId: input.locationId,
        name: input.name,
        category: input.category,
        minRating: input.minRating || 0,
        minReviews: input.minReviews || 0,
        scheduleCron: input.scheduleCron || '0 0 * * 1', // Default weekly Monday
        isActive: input.isActive ?? true,
      },
    });
  }

  async deleteConfig(organizationId: string, id: string) {
    const cfg = await prisma.searchConfig.findFirst({
      where: { id, organizationId },
    });
    if (!cfg) throw new NotFoundError('Search config not found');
    return prisma.searchConfig.delete({ where: { id } });
  }

  async updateConfig(organizationId: string, id: string, input: UpdateSearchConfigInput) {
    const cfg = await prisma.searchConfig.findFirst({
      where: { id, organizationId },
    });
    if (!cfg) throw new NotFoundError('Search config not found');

    return prisma.searchConfig.update({
      where: { id },
      data: {
        name: input.name,
        category: input.category,
        minRating: input.minRating,
        minReviews: input.minReviews,
        scheduleCron: input.scheduleCron,
        isActive: input.isActive,
      },
      include: { location: true },
    });
  }

  async runConfigNow(organizationId: string, id: string) {
    const cfg = await prisma.searchConfig.findFirst({
      where: { id, organizationId },
      include: { location: true },
    });
    if (!cfg) throw new NotFoundError('Search config not found');

    const job = await prisma.discoveryJob.create({
      data: {
        organizationId,
        searchConfigId: cfg.id,
        status: JobStatus.PENDING,
        startedAt: new Date(),
      },
    });

    await prisma.searchConfig.update({
      where: { id: cfg.id },
      data: { lastRunAt: new Date() },
    });

    this.runDiscoveryJobAsync(job.id, organizationId, {
      category: cfg.category,
      locationId: cfg.locationId,
      radiusKm: cfg.location.radiusKm || 15,
      minRating: cfg.minRating,
      minReviews: cfg.minReviews,
    }).catch((err) => {
      console.error(`[SearchConfig:${cfg.id}] Run failed:`, err);
    });

    return job;
  }

  async startMultiLocationDiscovery(organizationId: string, input: MultiLocationDiscoveryInput) {
    const locations = await prisma.location.findMany({
      where: {
        id: { in: input.locationIds },
        organizationId,
      },
    });

    if (locations.length === 0) {
      throw new BadRequestError('No valid saved locations found for multi-location discovery');
    }

    const jobs = [];
    for (const loc of locations) {
      const job = await this.createDiscoveryJob(organizationId, {
        category: input.category,
        locationId: loc.id,
        locationName: `${loc.name}, ${loc.city}`,
        latitude: loc.latitude ?? undefined,
        longitude: loc.longitude ?? undefined,
        radiusKm: loc.radiusKm || 15,
        minRating: input.minRating,
        minReviews: input.minReviews,
      });
      jobs.push({ jobId: job.id, locationId: loc.id, locationName: loc.name, status: job.status });
    }

    return {
      category: input.category,
      locationsQueued: jobs.length,
      jobs,
    };
  }
}

export const discoveryService = new DiscoveryService();
