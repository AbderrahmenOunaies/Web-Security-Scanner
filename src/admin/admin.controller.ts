import {
  Body,
  Controller,
  Get,
  Param,
  Query,
  Req,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AdminService } from './admin.service.js';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto.js';
import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';
import { UpdateUserRoleDto } from './dto/update-user-role.dto.js';
import { AdminWebsitesQueryDto } from './dto/admin-websites-query.dto.js';
import { AdminScansQueryDto } from './dto/admin-scans-query.dto.js';
import { AdminAuditLogsQueryDto } from './dto/admin-audit-logs-query.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get global administration statistics' })
  getDashboard() {
    return this.adminService.getDashboard();
  }

  @Get('users')
  @ApiOperation({ summary: 'List, search and filter users' })
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get details of a specific user' })
  getUserById(@Param('id') id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Suspend or reactivate a user' })
  updateUserStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.adminService.updateUserStatus(id, req.user.id, dto);
  }

  @Patch('users/:id/role')
  @ApiOperation({ summary: 'Change a user role' })
  updateUserRole(
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
    @Req() req: { user: { id: string } },
  ) {
    return this.adminService.updateUserRole(id, req.user.id, dto);
  }

  @Get('websites')
  @ApiOperation({ summary: 'List and search all websites' })
  getWebsites(@Query() query: AdminWebsitesQueryDto) {
    return this.adminService.listWebsites(query);
  }

  @Get('scans')
  @ApiOperation({ summary: 'List and filter all scans' })
  getScans(@Query() query: AdminScansQueryDto) {
    return this.adminService.listScans(query);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List and filter administrative audit logs' })
  getAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.adminService.listAuditLogs(query);
  }
}
