import { Injectable, type NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

@Injectable()
export class TraceIdMiddleware implements NestMiddleware {
  public use(request: Request, response: Response, next: NextFunction): void {
    const incomingTraceId = request.header('x-request-id');
    request.traceId = incomingTraceId && incomingTraceId.length <= 128 ? incomingTraceId : randomUUID();
    response.setHeader('x-request-id', request.traceId);
    next();
  }
}
