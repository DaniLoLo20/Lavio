import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, Perms, Public } from '../../common/guards';
import {
  CategoryDto,
  ExtendSessionDto,
  FinishSessionDto,
  PairDeviceDto,
  RemoteCommandDto,
  ResourceDto,
  ResourceStatusDto,
  StartSessionDto,
  UpdateResourceDto,
} from './dto';
import { TimeService } from './time.service';

@ApiTags('time')
@ApiBearerAuth()
@Controller('time')
export class TimeController {
  constructor(private svc: TimeService) {}

  // ── Categorías ──
  @Perms('time:view') @Get('categories')
  categories(@CurrentUser() u: AuthUser) { return this.svc.categories(u.tenantId); }

  @Perms('time:manage') @Post('categories')
  createCategory(@CurrentUser() u: AuthUser, @Body() dto: CategoryDto) { return this.svc.createCategory(u, dto); }

  @Perms('time:manage') @Patch('categories/:id')
  updateCategory(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CategoryDto) {
    return this.svc.updateCategory(u, id, dto);
  }

  @Perms('time:manage') @Delete('categories/:id')
  removeCategory(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.removeCategory(u, id);
  }

  // ── Recursos ──
  @Perms('time:view') @Get('resources')
  resources(@CurrentUser() u: AuthUser) { return this.svc.resources(u.tenantId); }

  @Perms('time:manage') @Post('resources')
  createResource(@CurrentUser() u: AuthUser, @Body() dto: ResourceDto) { return this.svc.createResource(u, dto); }

  @Perms('time:manage') @Patch('resources/:id')
  updateResource(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateResourceDto) {
    return this.svc.updateResource(u, id, dto);
  }

  @Perms('time:manage') @Delete('resources/:id')
  removeResource(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.removeResource(u, id);
  }

  @Perms('time:operate') @Patch('resources/:id/status')
  setStatus(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResourceStatusDto) {
    return this.svc.setResourceStatus(u, id, dto);
  }

  @Perms('time:manage') @Post('resources/:id/pair-code')
  pairCode(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.generatePairingCode(u, id);
  }

  @Perms('time:manage') @Delete('resources/:id/pair')
  unpair(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.unpairDevice(u, id);
  }

  @Perms('settings:edit') @Post('broadcast')
  broadcast(@CurrentUser() u: AuthUser) {
    return this.svc.broadcastAll(u.tenantId);
  }

  @Perms('time:operate') @Post('resources/:id/command')
  command(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RemoteCommandDto) {
    return this.svc.sendCommand(u, id, dto);
  }

  // ── Vinculación pública de cliente Electron ──
  @Public()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('devices/pair')
  pairDevice(@Body() dto: PairDeviceDto) {
    return this.svc.pairDevice(dto);
  }

  // ── Sesiones ──
  @Perms('time:view') @Get('sessions')
  sessions(@CurrentUser() u: AuthUser, @Query('limit') limit?: string) {
    return this.svc.sessionsHistory(u.tenantId, limit ? Number(limit) : 50);
  }

  @Perms('time:operate') @Post('sessions/start')
  start(@CurrentUser() u: AuthUser, @Body() dto: StartSessionDto) {
    return this.svc.startSession(u, dto);
  }

  @Perms('time:operate') @Patch('sessions/:id/pause')
  pause(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.pauseSession(u, id);
  }

  @Perms('time:operate') @Patch('sessions/:id/resume')
  resume(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.resumeSession(u, id);
  }

  @Perms('time:operate') @Patch('sessions/:id/extend')
  extend(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExtendSessionDto) {
    return this.svc.extendSession(u, id, dto);
  }

  @Perms('time:operate') @Post('sessions/:id/finish')
  finish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FinishSessionDto) {
    return this.svc.finishSession(u, id, dto);
  }
}
