import { Request, Response, NextFunction } from 'express';
import { prisma } from '@leadfinder/database';

export function logAudit(action: string, entityType: string) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    // Call next first, then log in background without blocking response
    next();

    try {
      const organizationId = req.organizationId;
      const userId = req.user?.userId;
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'];

      await prisma.auditLog.create({
        data: {
          action,
          entityType,
          organizationId: organizationId || null,
          userId: userId || null,
          ipAddress: ipAddress || null,
          userAgent: userAgent || null,
          details: {
            method: req.method,
            path: req.originalUrl,
          },
        },
      });
    } catch (e) {
      console.error('Audit log failed:', e);
    }
  };
}
