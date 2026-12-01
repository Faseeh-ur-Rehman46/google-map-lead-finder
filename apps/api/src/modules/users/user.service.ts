import { prisma } from '@leadfinder/database';
import { NotFoundError } from '../../utils/errors.util.js';
import { UpdateProfileInput } from '@leadfinder/shared';

export class UserService {
  async getOrganizationMembers(organizationId: string) {
    const memberships = await prisma.membership.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarUrl: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => ({
      ...m.user,
      role: m.role,
      joinedAt: m.createdAt,
    }));
  }

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        firstName: input.firstName ?? user.firstName,
        lastName: input.lastName ?? user.lastName,
        avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : user.avatarUrl,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
      },
    });

    return updated;
  }
}

export const userService = new UserService();
