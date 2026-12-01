import { Request, Response, NextFunction } from 'express';
import { ZodTypeAny, ZodError } from 'zod';
import { BadRequestError } from '../utils/errors.util.js';

export function validateBody(schema: ZodTypeAny) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (error: any) {
      if (error instanceof ZodError || error?.name === 'ZodError') {
        const fieldErrors = error.flatten ? error.flatten().fieldErrors : error.errors;
        next(new BadRequestError('Validation failed', fieldErrors));
      } else {
        next(error);
      }
    }
  };
}

export function validateQuery(schema: ZodTypeAny) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      req.query = await schema.parseAsync(req.query);
      next();
    } catch (error: any) {
      if (error instanceof ZodError || error?.name === 'ZodError') {
        const fieldErrors = error.flatten ? error.flatten().fieldErrors : error.errors;
        next(new BadRequestError('Query parameter validation failed', fieldErrors));
      } else {
        next(error);
      }
    }
  };
}
