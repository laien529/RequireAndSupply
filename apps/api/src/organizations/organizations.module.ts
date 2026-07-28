import { Module } from '@nestjs/common';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { DatabaseService } from '../database/database.service.js';
import { OrganizationContextGuard } from './organization-context.guard.js';
import { OrganizationsController } from './organizations.controller.js';
import { PermissionGuard } from './permission.guard.js';
import { OrganizationsService } from './organizations.service.js';

@Module({
  controllers: [OrganizationsController],
  providers: [
    DatabaseService,
    JwtAuthenticationGuard,
    OrganizationContextGuard,
    PermissionGuard,
    OrganizationsService,
  ],
  exports: [DatabaseService, JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard],
})
export class OrganizationsModule {}
