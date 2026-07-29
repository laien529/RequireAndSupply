import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AsyncProductsController } from './async-products.controller.js';
import { AsyncProductsService } from './async-products.service.js';
@Module({ imports: [OrganizationsModule], controllers: [AsyncProductsController], providers: [AsyncProductsService] })
export class AsyncProductsModule {}
