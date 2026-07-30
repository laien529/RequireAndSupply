import { Injectable } from '@nestjs/common';
import type { QueryResultRow } from 'pg';
import { DomainError } from '@creator-collab/shared';

import { DatabaseService } from '../database/database.service.js';
import type { OrganizationContext } from '../http/request-actor.js';
import type { MarketplaceSearchFilters } from './marketplace-search.policy.js';

interface SearchProjectionRow extends QueryResultRow {
  task_id: string;
  campaign_id: string;
  title: string;
  creator_fee_amount_minor: string;
  currency: string;
  capacity: number;
  available_slots: number;
  requirements: Array<{ type: string; title: string; detail: string; required: boolean }>;
  last_event_occurred_at: Date;
  updated_at: Date;
}

@Injectable()
export class MarketplaceSearchService {
  public constructor(private readonly database: DatabaseService) {}

  public async findTaskMatches(
    context: OrganizationContext,
    filters: MarketplaceSearchFilters,
  ) {
    requireCreatorContext(context);
    const query = buildSearchQuery(filters);
    const result = await this.database.query<SearchProjectionRow>(query.text, query.values);
    return {
      matchingMethod: 'EXPLICIT_FILTER_INTERSECTION',
      creditMetricsUsed: false,
      filters: {
        query: filters.query ?? null,
        currency: filters.currency ?? null,
        minimumCreatorFeeAmountMinor: filters.minimumCreatorFeeAmountMinor ?? null,
        maximumCreatorFeeAmountMinor: filters.maximumCreatorFeeAmountMinor ?? null,
        requirementTypes: filters.requirementTypes,
      },
      results: result.rows.map((row) => ({
        taskId: row.task_id,
        campaignId: row.campaign_id,
        title: row.title,
        creatorFeeAmountMinor: row.creator_fee_amount_minor,
        currency: row.currency,
        capacity: row.capacity,
        availableSlots: row.available_slots,
        requirements: row.requirements,
        matchedCriteria: matchedCriteria(filters),
        lastEventOccurredAt: row.last_event_occurred_at.toISOString(),
        projectionUpdatedAt: row.updated_at.toISOString(),
      })),
    };
  }
}

export function buildSearchQuery(filters: MarketplaceSearchFilters): {
  text: string;
  values: unknown[];
} {
  const values: unknown[] = [];
  const add = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };
  const conditions = [
    'is_recruiting=TRUE',
    'is_escrow_funded=TRUE',
    'available_slots > 0',
  ];
  if (filters.query) {
    const parameter = add(filters.query);
    conditions.push(`title ILIKE '%' || ${parameter} || '%'`);
  }
  if (filters.currency) conditions.push(`currency=${add(filters.currency)}`);
  if (filters.minimumCreatorFeeAmountMinor)
    conditions.push(`creator_fee_amount_minor >= ${add(filters.minimumCreatorFeeAmountMinor)}::bigint`);
  if (filters.maximumCreatorFeeAmountMinor)
    conditions.push(`creator_fee_amount_minor <= ${add(filters.maximumCreatorFeeAmountMinor)}::bigint`);
  if (filters.requirementTypes.length) {
    const parameter = add(filters.requirementTypes);
    conditions.push(`NOT EXISTS (
      SELECT 1 FROM unnest(${parameter}::text[]) wanted(type)
      WHERE NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(requirements) requirement
        WHERE requirement->>'type'=wanted.type
      )
    )`);
  }
  const limit = add(filters.limit);
  return {
    text: `SELECT task_id,campaign_id,title,creator_fee_amount_minor::text,currency,capacity,available_slots,requirements,last_event_occurred_at,updated_at
      FROM marketplace_task_search_projections
      WHERE ${conditions.join(' AND ')}
      ORDER BY updated_at DESC,task_id ASC
      LIMIT ${limit}`,
    values,
  };
}

function matchedCriteria(filters: MarketplaceSearchFilters): string[] {
  const criteria = ['recruiting', 'escrow-funded', 'available-slots'];
  if (filters.query) criteria.push('title-query');
  if (filters.currency) criteria.push('currency');
  if (filters.minimumCreatorFeeAmountMinor) criteria.push('minimum-creator-fee');
  if (filters.maximumCreatorFeeAmountMinor) criteria.push('maximum-creator-fee');
  for (const type of filters.requirementTypes) criteria.push(`requirement-type:${type}`);
  return criteria;
}

function requireCreatorContext(context: OrganizationContext): void {
  if (context.organizationType !== 'CREATOR') {
    throw new DomainError({
      code: 'CREATOR_ORGANIZATION_REQUIRED',
      title: '仅达人组织可以搜索任务匹配',
      status: 403,
    });
  }
}
