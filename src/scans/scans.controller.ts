import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SENSITIVE_ROUTE_RATE_LIMIT, SENSITIVE_ROUTE_RATE_TTL_MS } from '../common/rate-limit.constants.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateScanDto } from './dto/create-scan.dto.js';
import { ListScansDto } from './dto/list-scans.dto.js';
import { ScansService } from './scans.service.js';

@ApiTags('scans')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard)
export class ScansController {
  constructor(private readonly scansService: ScansService) {}
  @Post('scans') @Throttle({ default: { limit: SENSITIVE_ROUTE_RATE_LIMIT, ttl: SENSITIVE_ROUTE_RATE_TTL_MS } }) create(@Req() req: { user: { id: string } }, @Body() dto: CreateScanDto) { return this.scansService.create(req.user.id, dto); }
  @Get('scans') list(@Req() req: { user: { id: string } }, @Query() query: ListScansDto) { return this.scansService.list(req.user.id, query); }
  @Get('scans/:id') get(@Req() req: { user: { id: string } }, @Param('id') id: string) { return this.scansService.get(req.user.id, id); }
  @Get('websites/:id/scans') listForWebsite(@Req() req: { user: { id: string } }, @Param('id') id: string, @Query() query: ListScansDto) { return this.scansService.listForWebsite(req.user.id, id, query); }
}
