
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
} from '@nestjs/common';

import { WebsitesService } from './websites.service.js';
import { CreateWebsiteDto } from './dto/create-website.dto.js';
import { UpdateWebsiteDto } from './dto/update-website.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('websites')
@UseGuards(JwtAuthGuard)
export class WebsitesController {
  constructor(private readonly websitesService: WebsitesService) {}

  @Post()
  create(
    @Request() req: { user: { id: string } },
    @Body() createWebsiteDto: CreateWebsiteDto,
  ) {
    return this.websitesService.create(req.user.id, createWebsiteDto);
  }

  @Get()
  findAll(@Request() req: { user: { id: string } }) {
    return this.websitesService.findAll(req.user.id);
  }

  @Get(':id')
  findOne(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.websitesService.findOne(req.user.id, id);
  }

  @Patch(':id')
  update(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() updateWebsiteDto: UpdateWebsiteDto,
  ) {
    return this.websitesService.update(req.user.id, id, updateWebsiteDto);
  }

  @Delete(':id')
  remove(
    @Request() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.websitesService.remove(req.user.id, id);
  }
}
