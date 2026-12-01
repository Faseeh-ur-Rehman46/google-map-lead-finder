import { prisma } from '@leadfinder/database';
import { CreateLocationInput, UpdateLocationInput } from '@leadfinder/shared';
import { NotFoundError } from '../../utils/errors.util.js';

export class LocationService {
  async listLocations(organizationId: string) {
    return prisma.location.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { searchConfigs: true },
        },
      },
    });
  }

  async createLocation(organizationId: string, input: CreateLocationInput) {
    return prisma.location.create({
      data: {
        organizationId,
        name: input.name,
        address: input.address,
        city: input.city,
        state: input.state || null,
        country: input.country || 'United States',
        latitude: input.latitude || null,
        longitude: input.longitude || null,
        radiusKm: input.radiusKm || 15.0,
      },
    });
  }

  async getLocationById(organizationId: string, id: string) {
    const loc = await prisma.location.findFirst({
      where: { id, organizationId },
    });
    if (!loc) {
      throw new NotFoundError('Location not found');
    }
    return loc;
  }

  async updateLocation(organizationId: string, id: string, input: UpdateLocationInput) {
    await this.getLocationById(organizationId, id);
    return prisma.location.update({
      where: { id },
      data: {
        name: input.name,
        address: input.address,
        city: input.city,
        state: input.state,
        country: input.country,
        latitude: input.latitude,
        longitude: input.longitude,
        radiusKm: input.radiusKm,
      },
    });
  }

  async deleteLocation(organizationId: string, id: string) {
    await this.getLocationById(organizationId, id);
    return prisma.location.delete({
      where: { id },
    });
  }
}

export const locationService = new LocationService();
