
import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiTags,
} from '@nestjs/swagger';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import {
  VerificationMethod,
  VerifyWebsiteDto,
} from './dto/verify-website.dto.js';
import { VerificationService } from './verification.service.js';

@ApiTags('verification')
@ApiBearerAuth()
@Controller('websites/:id')
@UseGuards(JwtAuthGuard)
export class VerificationController {
  constructor(
    private readonly verificationService: VerificationService,
  ) {}

  @Post('verification-challenge')
  createChallenge(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.verificationService.createChallenge(
      req.user.id,
      id,
    );
  }

  @Post('verify')
  @ApiBody({ type: VerifyWebsiteDto })
  verify(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() dto: VerifyWebsiteDto,
  ) {
    switch (dto.method) {
      case VerificationMethod.DNS:
        return this.verificationService.verifyDns(
          req.user.id,
          id,
        );

      case VerificationMethod.FILE:
        return this.verificationService.verifyFile(
          req.user.id,
          id,
        );

      default:
        throw new BadRequestException(
          'Invalid verification method',
        );
    }
  }
}
