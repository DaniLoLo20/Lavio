import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaymentMethod, ResourceStatus, TimeRateType } from '@prisma/client';

export class CategoryDto {
  @IsString() @MinLength(2) @MaxLength(60) name: string;
  @IsOptional() @IsString() @MaxLength(30) icon?: string;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ResourceDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(1) @MaxLength(20) code: string;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) pricePerHour?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) pricePerHalfHour?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) pricePerMinute?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) minCharge?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateResourceDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20) code?: string;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) pricePerHour?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) pricePerHalfHour?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) pricePerMinute?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) minCharge?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ResourceStatusDto {
  @IsEnum(ResourceStatus) status: ResourceStatus;
}

export class PairDeviceDto {
  @IsString() @MinLength(2) tenantSlug: string;
  @IsString() @MinLength(1) resourceCode: string;
  @IsString() @MinLength(6) @MaxLength(6) pairingCode: string;
}

export class StartSessionDto {
  @IsUUID() resourceId: string;
  @IsEnum(TimeRateType) rateType: TimeRateType;
  @IsOptional() @IsInt() @Min(1) @Max(1440) plannedMinutes?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) customRate?: number;
  @IsOptional() @IsBoolean() isPrepaid?: boolean;
  @IsOptional() @IsEnum(PaymentMethod) paymentMethod?: PaymentMethod;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) discount?: number;
  @IsOptional() @IsUUID() clientId?: string;
  @IsOptional() @IsString() @MaxLength(200) notes?: string;
}

export class ExtendSessionDto {
  @IsInt() @Min(1) @Max(1440) addedMinutes: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) customAmount?: number;
  @IsOptional() @IsEnum(PaymentMethod) paymentMethod?: PaymentMethod;
}

export class FinishSessionDto {
  @IsOptional() @IsEnum(PaymentMethod) paymentMethod?: PaymentMethod;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) discount?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) overrideAmount?: number;
  @IsOptional() @IsString() @MaxLength(200) notes?: string;
}

export class RemoteCommandDto {
  @IsEnum(['SHUTDOWN', 'RESTART', 'LOCK', 'UNLOCK', 'MESSAGE'] as const)
  command: 'SHUTDOWN' | 'RESTART' | 'LOCK' | 'UNLOCK' | 'MESSAGE';

  @IsOptional() @IsString() @MaxLength(200)
  message?: string;
}
