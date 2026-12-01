import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '@leadfinder/database';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { sendSuccess } from '../../utils/response.util.js';

const router = Router();

router.use(requireAuth);

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(parseInt((req.query.page as string) || '1', 10), 1);
    const pageSize = Math.min(Math.max(parseInt((req.query.pageSize as string) || '30', 10), 1), 100);
    const skip = (page - 1) * pageSize;

    const where: any = { organizationId: req.organizationId! };
    if (req.query.action) {
      where.action = { contains: String(req.query.action), mode: 'insensitive' };
    }
    if (req.query.entityType) {
      where.entityType = String(req.query.entityType);
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      }),
      prisma.auditLog.count({ where }),
    ]);

    return sendSuccess(res, logs, undefined, 200, {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (error) {
    next(error);
  }
});

export const auditRoutes = router;
