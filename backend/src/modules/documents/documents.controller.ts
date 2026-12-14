import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, Perms, PermsAny } from '../../common/guards';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto, UpdateDocumentDto } from './dto';

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private svc: DocumentsService) {}

  @Get()
  @PermsAny('documents:view')
  list(@CurrentUser() u: AuthUser, @Query('templates') templates?: string) {
    return this.svc.list(u, templates === 'true');
  }

  @Get(':id')
  @PermsAny('documents:view')
  findOne(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.findOne(u, id);
  }

  @Post()
  @Perms('documents:create')
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateDocumentDto) {
    return this.svc.create(u, dto);
  }

  @Patch(':id')
  @Perms('documents:edit')
  update(
    @CurrentUser() u: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.svc.update(u, id, dto);
  }

  @Delete(':id')
  @Perms('documents:delete')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.svc.remove(u, id);
  }
}
