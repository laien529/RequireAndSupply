import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { Catch, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

import { DomainError, type ApiErrorBody } from '@creator-collab/shared';

type NestErrorResponse = string | { code?: string; title?: string; message?: string | string[] };

interface HttpExceptionLike {
  getStatus(): number;
  getResponse(): unknown;
}

function isHttpExceptionLike(value: unknown): value is HttpExceptionLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'getStatus' in value &&
    'getResponse' in value &&
    typeof value.getStatus === 'function' &&
    typeof value.getResponse === 'function'
  );
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  public catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const traceId = request.traceId ?? 'trace-unavailable';

    const body = this.toErrorBody(exception, traceId);
    response.status(body.status).json(body);
  }

  private toErrorBody(exception: unknown, traceId: string): ApiErrorBody {
    if (exception instanceof DomainError) {
      return {
        status: exception.status,
        code: exception.code,
        title: exception.title,
        detail: exception.message,
        traceId,
      };
    }

    if (isHttpExceptionLike(exception)) {
      const response = exception.getResponse() as NestErrorResponse;
      const fields = typeof response === 'string' ? {} : response;
      const message = typeof response === 'string' ? response : fields.message;
      return {
        status: exception.getStatus(),
        code: fields.code ?? `HTTP_${exception.getStatus()}`,
        title: fields.title ?? '请求无法完成',
        detail: Array.isArray(message) ? message.join('; ') : message,
        traceId,
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      title: '服务暂时无法完成请求',
      traceId,
    };
  }
}
