import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  SENSITIVE_ROUTE_RATE_LIMIT,
  SENSITIVE_ROUTE_RATE_TTL_MS,
} from '../common/rate-limit.constants.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('register')
  @Throttle({
    default: {
      limit: SENSITIVE_ROUTE_RATE_LIMIT,
      ttl: SENSITIVE_ROUTE_RATE_TTL_MS,
    },
  })
  register(@Body() dto: RegisterDto) {
    return this.service.register(dto);
  }

  @Post('login')
  @Throttle({
    default: {
      limit: SENSITIVE_ROUTE_RATE_LIMIT,
      ttl: SENSITIVE_ROUTE_RATE_TTL_MS,
    },
  })
  login(@Body() dto: LoginDto) {
    return this.service.login(dto);
  }

  @Get('profile')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  profile(@Req() req: { user: unknown }) {
    return req.user;
  }
}
