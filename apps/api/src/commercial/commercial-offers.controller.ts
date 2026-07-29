import { Body, Controller, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DomainError } from '@creator-collab/shared';

import { JwtAuthenticationGuard } from '../auth/authentication.guard.js';
import { idempotencyKey, objectInput, optionalString, pathUuid, requiredInteger, requiredIsoDate, requiredString, requiredUuid } from '../http/input.js';
import { organizationContext, requestActor } from '../http/request-actor.js';
import { OrganizationContextGuard } from '../organizations/organization-context.guard.js';
import { PermissionGuard } from '../organizations/permission.guard.js';
import { RequirePermissions } from '../organizations/permissions.decorator.js';
import { CommercialOffersService } from './commercial-offers.service.js';
import type { McnOfferTermInput } from './commercial-offers.policy.js';

@Controller('collaborations')
@UseGuards(JwtAuthenticationGuard, OrganizationContextGuard, PermissionGuard)
export class CommercialOffersController {
  public constructor(private readonly offers: CommercialOffersService) {}

  @Post(':collaborationId/commercial-offers')
  @RequirePermissions('campaign:participant:manage')
  public create(@Param('collaborationId') collaborationId: string, @Body() body: unknown, @Headers('idempotency-key') key: string | undefined, @Req() req: Request) {
    const input=objectInput(body); return this.offers.createMerchantOffer({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER),creatorFeeAmountMinor:optionalAmount(input,'creatorFeeAmountMinor'),mcnTerms:terms(input),expiresAt:requiredIsoDate(input,'expiresAt'),stageOneRateBasisPoints:optionalRate(input)});
  }
  @Get(':collaborationId/commercial-offers/:offerId')
  public get(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Req() req:Request){return this.offers.getOffer({collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),context:organizationContext(req)});}
  @Post(':collaborationId/commercial-offers/:offerId/counter')
  @RequirePermissions('marketplace:apply')
  public counter(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){const input=objectInput(body);return this.offers.counterOffer({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),expectedCollaborationVersion:requiredInteger(input,'expectedCollaborationVersion',1,Number.MAX_SAFE_INTEGER),expectedOfferVersion:requiredInteger(input,'expectedOfferVersion',1,Number.MAX_SAFE_INTEGER),acceptedCommercialHash:requiredString(input,'acceptedCommercialHash',80),creatorFeeAmountMinor:amount(input,'creatorFeeAmountMinor'),mcnTerms:terms(input),expiresAt:requiredIsoDate(input,'expiresAt'),stageOneRateBasisPoints:optionalRate(input)});}
  @Post(':collaborationId/commercial-offers/:offerId/merchant-accept')
  @RequirePermissions('campaign:participant:manage')
  public merchantAccept(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){return this.merchantDecision(collaborationId,offerId,body,key,req,true);}
  @Post(':collaborationId/commercial-offers/:offerId/reject')
  @RequirePermissions('campaign:participant:manage')
  public reject(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){return this.merchantDecision(collaborationId,offerId,body,key,req,false);}
  @Post(':collaborationId/commercial-offers/:offerId/decline')
  @RequirePermissions('marketplace:apply')
  public decline(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){const input=objectInput(body);return this.offers.declineOffer({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),expectedCollaborationVersion:requiredInteger(input,'expectedCollaborationVersion',1,Number.MAX_SAFE_INTEGER),expectedOfferVersion:requiredInteger(input,'expectedOfferVersion',1,Number.MAX_SAFE_INTEGER)});}
  @Post(':collaborationId/commercial-offers/:offerId/mcn-terms/:termId/confirm')
  @RequirePermissions('mcn:relation:manage')
  public confirm(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Param('termId') termId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){return this.termDecision(collaborationId,offerId,termId,body,key,req,'CONFIRMED');}
  @Post(':collaborationId/commercial-offers/:offerId/mcn-terms/:termId/reject')
  @RequirePermissions('mcn:relation:manage')
  public rejectTerm(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Param('termId') termId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){return this.termDecision(collaborationId,offerId,termId,body,key,req,'REJECTED');}
  @Post(':collaborationId/commercial-offers/:offerId/expire')
  public expire(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){const input=objectInput(body);return this.offers.expireOffer({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER)});}
  @Post(':collaborationId/commercial-offers/:offerId/accept')
  @RequirePermissions('marketplace:apply')
  public accept(@Param('collaborationId') collaborationId:string,@Param('offerId') offerId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){const input=objectInput(body);return this.offers.acceptOffer({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),expectedCollaborationVersion:requiredInteger(input,'expectedCollaborationVersion',1,Number.MAX_SAFE_INTEGER),expectedOfferVersion:requiredInteger(input,'expectedOfferVersion',1,Number.MAX_SAFE_INTEGER),acceptedCommercialHash:requiredString(input,'acceptedCommercialHash',80),acceptedRequirementHash:requiredString(input,'acceptedRequirementHash',80)});}
  @Post(':collaborationId/close-expired-negotiation')
  public closeExpiredNegotiation(@Param('collaborationId') collaborationId:string,@Body() body:unknown,@Headers('idempotency-key') key:string|undefined,@Req() req:Request){const input=objectInput(body);return this.offers.closeExpiredSelection({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER)});}
  private merchantDecision(collaborationId:string,offerId:string,body:unknown,key:string|undefined,req:Request,accept:boolean){const input=objectInput(body);const common={...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),expectedCollaborationVersion:requiredInteger(input,'expectedCollaborationVersion',1,Number.MAX_SAFE_INTEGER),expectedOfferVersion:requiredInteger(input,'expectedOfferVersion',1,Number.MAX_SAFE_INTEGER)};return accept?this.offers.acceptCounterOffer(common):this.offers.rejectOffer(common);}
  private termDecision(collaborationId:string,offerId:string,termId:string,body:unknown,key:string|undefined,req:Request,decision:'CONFIRMED'|'REJECTED'){const input=objectInput(body);return this.offers.decideMcnTerm({...action(req,key),collaborationId:pathUuid(collaborationId,'collaborationId'),offerId:pathUuid(offerId,'offerId'),termId:pathUuid(termId,'termId'),expectedVersion:requiredInteger(input,'expectedVersion',1,Number.MAX_SAFE_INTEGER),decision});}
}
function action(req:Request,key:string|undefined){return{actor:requestActor(req),context:organizationContext(req),traceId:req.traceId??'trace-unavailable',idempotencyKey:idempotencyKey(key)};}
function amount(input:Record<string,unknown>,field:string){const value=requiredString(input,field,30);if(!/^[1-9][0-9]*$/.test(value))throw invalid(`${field} 必须为正整数分字符串`);return value;}function optionalAmount(input:Record<string,unknown>,field:string){const value=optionalString(input,field,30);if(value!==undefined&&!/^[1-9][0-9]*$/.test(value))throw invalid(`${field} 必须为正整数分字符串`);return value;}function optionalRate(input:Record<string,unknown>){if(input.stageOneRateBasisPoints===undefined)return undefined;return requiredInteger(input,'stageOneRateBasisPoints',1,9999);}function terms(input:Record<string,unknown>):McnOfferTermInput[]{const value=input.mcnTerms;if(value===undefined)return[];if(!Array.isArray(value)||value.length>2)throw invalid('mcnTerms 无效');return value.map((item)=>{const row=objectInput(item);const type=requiredString(row,'type',30);const calculationMode=requiredString(row,'calculationMode',20);if((type!=='MCN_COMMISSION'&&type!=='MCN_SERVICE_FEE')||(calculationMode!=='FIXED'&&calculationMode!=='PERCENTAGE'))throw invalid('mcnTerms 条款类型无效');const rate=row.rateBasisPoints===undefined?undefined:requiredInteger(row,'rateBasisPoints',0,10000);return{relationId:requiredUuid(row,'relationId'),type,calculationMode,...(row.amountMinor===undefined?{}:{amountMinor:amount(row,'amountMinor')}),...(rate===undefined?{}:{rateBasisPoints:rate})} as McnOfferTermInput;});}function invalid(detail:string):never{throw new DomainError({code:'VALIDATION_ERROR',title:'请求参数无效',detail,status:400});}
