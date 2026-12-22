
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

import { WebsitesService } from './websites.service.js';
import { CreateWebsiteDto } from './dto/create-website.dto.js';
import { UpdateWebsiteDto } from './dto/update-website.dto.js';
import { ListWebsitesDto } from './dto/list-websites.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@ApiTags('websites')
@ApiBearerAuth()
@Controller('websites')
@UseGuards(JwtAuthGuard)
export class WebsitesController {
  constructor(private readonly websitesService: WebsitesService) {}

  @Post()
  create(
    @Req() req: { user: { id: string } },
    @Body() dto: CreateWebsiteDto,
  ) {
    return this.websitesService.create(req.user.id, dto);
  }

  @Get()
  list(
    @Req() req: { user: { id: string } },
    @Query() query: ListWebsitesDto,
  ) {
    return this.websitesService.list(req.user.id, query);
  }

  @Get(':id')
  get(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.websitesService.get(req.user.id, id);
  }

  @Patch(':id')
  update(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() dto: UpdateWebsiteDto,
  ) {
    return this.websitesService.update(req.user.id, id, dto);
  }

  @Delete(':id')
  remove(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.websitesService.remove(req.user.id, id);
  }
}

