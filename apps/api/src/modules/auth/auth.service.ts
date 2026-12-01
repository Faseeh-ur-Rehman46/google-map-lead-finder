import { prisma } from '@leadfinder/database';
import { RegisterInput, LoginInput, RefreshTokenInput, AuthResponse, USER_ROLE } from '@leadfinder/shared';
import { hashPassword, verifyPassword } from '../../utils/password.util.js';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../../utils/jwt.util.js';
import { ConflictError, UnauthorizedError, NotFoundError } from '../../utils/errors.util.js';

export class AuthService {
  async register(input: RegisterInput): Promise<AuthResponse> {
    const existingUser = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictError('A user with this email address already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const slugBase = input.organizationName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
    const slug = `${slugBase}-${Date.now().toString(36)}`;

    // Transaction to create Organization, User, and Membership
    const result = await prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: input.organizationName,
          slug,
          plan: 'STARTER',
        },
      });

      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          lastLoginAt: new Date(),
        },
      });

      const membership = await tx.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role: USER_ROLE.OWNER,
        },
      });

      return { organization, user, membership };
    });

    const tokenPayload = {
      userId: result.user.id,
      email: result.user.email,
      organizationId: result.organization.id,
      role: result.membership.role,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    return {
      user: {
        id: result.user.id,
        email: result.user.email,
        firstName: result.user.firstName,
        lastName: result.user.lastName,
        role: result.membership.role,
        avatarUrl: result.user.avatarUrl,
        organizationId: result.organization.id,
      },
      organization: {
        id: result.organization.id,
        name: result.organization.name,
        slug: result.organization.slug,
        plan: result.organization.plan,
        createdAt: result.organization.createdAt.toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 3600,
      },
    };
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const user = await prisma.user.findUnique({
      where: { email: input.email.toLowerCase() },
      include: {
        memberships: {
          include: {
            organization: true,
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isValidPassword = await verifyPassword(user.passwordHash, input.password);
    if (!isValidPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const primaryMembership = user.memberships[0];
    if (!primaryMembership) {
      throw new UnauthorizedError('User does not belong to any organization');
    }

    // Update lastLoginAt
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokenPayload = {
      userId: user.id,
      email: user.email,
      organizationId: primaryMembership.organizationId,
      role: primaryMembership.role,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: primaryMembership.role,
        avatarUrl: user.avatarUrl,
        organizationId: primaryMembership.organizationId,
      },
      organization: {
        id: primaryMembership.organization.id,
        name: primaryMembership.organization.name,
        slug: primaryMembership.organization.slug,
        plan: primaryMembership.organization.plan,
        createdAt: primaryMembership.organization.createdAt.toISOString(),
      },
      tokens: {
        accessToken,
        refreshToken,
        expiresIn: 3600,
      },
    };
  }

  async refreshToken(input: RefreshTokenInput): Promise<{ accessToken: string; expiresIn: number }> {
    try {
      const payload = verifyRefreshToken(input.refreshToken);
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        include: {
          memberships: {
            where: { organizationId: payload.organizationId },
          },
        },
      });

      if (!user || !user.isActive || !user.memberships.length) {
        throw new UnauthorizedError('User account is invalid or suspended');
      }

      const role = user.memberships[0].role;
      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        organizationId: payload.organizationId,
        role,
      });

      return {
        accessToken,
        expiresIn: 3600,
      };
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }
  }

  async getMe(userId: string, organizationId: string): Promise<AuthResponse> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: { organizationId },
          include: {
            organization: true,
          },
        },
      },
    });

    if (!user || !user.memberships.length) {
      throw new NotFoundError('User profile not found');
    }

    const membership = user.memberships[0];

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: membership.role,
        avatarUrl: user.avatarUrl,
        organizationId: membership.organizationId,
      },
      organization: {
        id: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        plan: membership.organization.plan,
        createdAt: membership.organization.createdAt.toISOString(),
      },
      tokens: {
        accessToken: '',
        refreshToken: '',
        expiresIn: 3600,
      },
    };
  }
}

export const authService = new AuthService();
