import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { QueryResultRow } from 'pg';

import { DomainError } from '@creator-collab/shared';

import { AppConfigService } from '../config/app-config.service.js';
import { DatabaseService } from '../database/database.service.js';

interface JwtClaims {
  sub: string;
  email?: string;
  name?: string;
  exp?: number;
}

interface UserRow extends QueryResultRow {
  id: string;
  status: 'ACTIVE' | 'DISABLED';
}

@Injectable()
export class JwtAuthenticationGuard implements CanActivate {
  public constructor(
    private readonly config: AppConfigService,
    private readonly database: DatabaseService,
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = request.header('authorization');
    if (!token?.startsWith('Bearer ')) {
      throw authenticationRequired();
    }

    const claims = this.verify(token.slice('Bearer '.length));
    const user = await this.database.query<UserRow>('SELECT id, status FROM users WHERE id = $1', [
      claims.sub,
    ]);
    const row = user.rows[0];
    if (!row || row.status !== 'ACTIVE') {
      throw authenticationRequired();
    }

    request.actor = { userId: row.id };
    return true;
  }

  private verify(token: string): JwtClaims {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw authenticationRequired();
    }
    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    if (!encodedHeader || !encodedPayload || !encodedSignature) {
      throw authenticationRequired();
    }

    const expectedSignature = createHmac('sha256', this.config.value.JWT_SECRET)
      .update(`${encodedHeader}.${encodedPayload}`)
      .digest('base64url');
    const suppliedSignature = Buffer.from(encodedSignature);
    const expectedSignatureBuffer = Buffer.from(expectedSignature);
    if (
      suppliedSignature.length !== expectedSignatureBuffer.length ||
      !timingSafeEqual(suppliedSignature, expectedSignatureBuffer)
    ) {
      throw authenticationRequired();
    }

    try {
      const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as {
        alg?: string;
      };
      const claims = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as JwtClaims;
      if (
        header.alg !== 'HS256' ||
        !isUuid(claims.sub) ||
        (claims.exp !== undefined && claims.exp <= Date.now() / 1000)
      ) {
        throw authenticationRequired();
      }
      return claims;
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      throw authenticationRequired();
    }
  }
}

function authenticationRequired(): DomainError {
  return new DomainError({
    code: 'AUTHENTICATION_REQUIRED',
    title: '需要有效的访问令牌',
    status: 401,
  });
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}
