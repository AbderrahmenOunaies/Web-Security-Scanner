import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UpdatePasswordDto } from './dto/update-password.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private service: UsersService) {}
  @Get('me') me(@Req() r: { user: { id: string } }) {
    return this.service.findById(r.user.id);
  }
  @Patch('me') update(
    @Req() r: { user: { id: string } },
    @Body() dto: UpdateProfileDto,
  ) {
    return this.service.update(r.user.id, dto);
  }
  @Patch('me/password') updatePassword(
    @Req() r: { user: { id: string } },
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.service.updatePassword(r.user.id, dto);
  }
}
