import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { FindingsService } from './findings.service.js';
import { ListFindingsDto } from './dto/list-findings.dto.js';

@ApiTags('findings')
@ApiBearerAuth()
@Controller('scans')
@UseGuards(JwtAuthGuard)
export class FindingsController {
  constructor(private readonly findingsService: FindingsService) {}

  @Get(':id/findings')
  listFindings(@Req() req: { user: { id: string } }, @Param('id') id: string, @Query() query: ListFindingsDto) {
    return this.findingsService.listFindings(req.user.id, id, query);
  }

  @Get(':id/checks')
  listChecks(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    return this.findingsService.listChecks(req.user.id, id);
  }
}
