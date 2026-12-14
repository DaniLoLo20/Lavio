import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateDocumentDto {
  @IsString() @IsOptional() title?: string;
  @IsOptional() content?: any;
  @IsString() @IsOptional() @IsIn(['CARTA', 'OFICIO', 'A4']) pageSize?: string;
  @IsInt() @IsOptional() @Min(50) @Max(200) zoom?: number;
  @IsBoolean() @IsOptional() isTemplate?: boolean;
  @IsString() @IsOptional() templateName?: string;
}

export class UpdateDocumentDto {
  @IsString() @IsOptional() title?: string;
  @IsOptional() content?: any;
  @IsString() @IsOptional() @IsIn(['CARTA', 'OFICIO', 'A4']) pageSize?: string;
  @IsInt() @IsOptional() @Min(50) @Max(200) zoom?: number;
  @IsBoolean() @IsOptional() isTemplate?: boolean;
  @IsString() @IsOptional() templateName?: string;
}

export class ListDocumentsDto {
  @IsBoolean() @IsOptional() templates?: boolean;
}
