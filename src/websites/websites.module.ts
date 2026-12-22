
import { Module } from '@nestjs/common';
import { WebsitesService } from './websites.service.js';
import { WebsitesController } from './websites.controller.js';

@Module({
  controllers: [WebsitesController],
  providers: [WebsitesService],
})
export class WebsitesModule {}
