import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { DisabledFacilityLocation, ParkingAreaType, ParkingCost } from 'src/common/enums';

export enum ParkingSearchStatusDto {
  IDLE = 'IDLE',
  SEARCHING = 'SEARCHING',
  PARKED = 'PARKED',
}

export enum ParkingSaveSourceDto {
  AUTO = 'AUTO',
  MANUAL = 'MANUAL',
}

/**
 * What told the app that the car parked / left:
 * - BLUETOOTH: car audio/hands-free Bluetooth connected or disconnected
 * - ACCELEROMETER: phone motion (activity recognition) switched driving <-> walking
 * - BLUETOOTH_AND_ACCELEROMETER: both signals agreed (highest confidence)
 */
export enum ParkingDetectionMethodDto {
  MANUAL = 'MANUAL',
  BLUETOOTH = 'BLUETOOTH',
  ACCELEROMETER = 'ACCELEROMETER',
  BLUETOOTH_AND_ACCELEROMETER = 'BLUETOOTH_AND_ACCELEROMETER',
}

export class ParkingCoordinatesDto {
  @IsNumber()
  latitude: number;

  @IsNumber()
  longitude: number;
}

export class UpdateParkingModeDto extends ParkingCoordinatesDto {
  @IsOptional()
  @IsNumber()
  accuracy?: number;

  @IsOptional()
  @IsNumber()
  confidence?: number;
}

export class CreateParkingHandoffDto extends ParkingCoordinatesDto {
  @IsOptional()
  @IsString()
  spotId?: string;

  @IsOptional()
  @IsEnum(ParkingSaveSourceDto)
  source?: ParkingSaveSourceDto;

  @IsOptional()
  @IsEnum(ParkingDetectionMethodDto)
  detectionMethod?: ParkingDetectionMethodDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;
}

/**
 * Sent by the app when it detects the user driving away from their saved
 * parking spot (car Bluetooth connects + accelerometer reports driving).
 * The released spot is the saved parking location, not where the phone is
 * now; latitude/longitude are only a fallback when nothing is saved.
 */
export class DepartureEventDto {
  @ValidateIf((dto) => dto.longitude !== undefined)
  @IsNumber()
  latitude?: number;

  @ValidateIf((dto) => dto.latitude !== undefined)
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @IsEnum(ParkingDetectionMethodDto)
  detectionMethod?: ParkingDetectionMethodDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;
}

export class AcceptHandoffAndParkDto {
  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @IsNumber()
  accuracy?: number;

  @IsOptional()
  @IsNumber()
  confidence?: number;
}

export class SaveParkingLocationDto extends ParkingCoordinatesDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  spotId?: string;

  @IsOptional()
  @IsNumber()
  accuracy?: number;

  @IsOptional()
  @IsNumber()
  confidence?: number;

  @IsOptional()
  @IsEnum(ParkingSaveSourceDto)
  source?: ParkingSaveSourceDto;

  @IsOptional()
  @IsEnum(ParkingDetectionMethodDto)
  detectionMethod?: ParkingDetectionMethodDto;

  @IsOptional()
  @IsEnum(ParkingCost)
  parkingType?: ParkingCost;

  @ValidateIf((dto) => dto.parkingType === ParkingCost.PAID)
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  durationMin?: number;

  @ValidateIf((dto) => dto.parkingType === ParkingCost.PAID)
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;
}

export class CreateParkingSessionDto extends ParkingCoordinatesDto {
  @IsOptional()
  @IsString()
  spotId?: string;

  @IsEnum(ParkingCost)
  costType: ParkingCost;

  @ValidateIf((dto) => dto.costType === ParkingCost.PAID)
  @IsOptional()
  @IsNumber()
  durationMin?: number;

  @ValidateIf((dto) => dto.costType === ParkingCost.PAID)
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ParkedEventDto extends SaveParkingLocationDto {
  @IsOptional()
  @IsBoolean()
  createPaidParkingPrompt?: boolean;
}

export class AnswerPaidParkingPromptDto {
  @IsEnum(ParkingCost)
  parkingType: ParkingCost;

  @ValidateIf((dto) => dto.parkingType === ParkingCost.PAID)
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  durationMin?: number;

  @ValidateIf((dto) => dto.parkingType === ParkingCost.PAID)
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ParkingAreaPointDto extends ParkingCoordinatesDto {}

const toParkingAreaTypeArray = ({ value }: { value: unknown }) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => String(item).split(',')).filter(Boolean);
  }

  return String(value).split(',').filter(Boolean);
};

const blankToUndefined = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
};

export class CreateParkingAreaDto {
  @IsOptional()
  @Transform(blankToUndefined)
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  centerLat: number;

  @IsNumber()
  centerLng: number;

  @IsArray()
  @ArrayMinSize(3)
  @ValidateNested({ each: true })
  @Type(() => ParkingAreaPointDto)
  polygon: ParkingAreaPointDto[];

  @IsEnum(ParkingCost)
  parkingCost: ParkingCost;

  @ValidateIf((dto) => dto.parkingCost === ParkingCost.PAID)
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  parkingFee?: number;

  @IsOptional()
  @Transform(toParkingAreaTypeArray)
  @IsArray()
  @IsEnum(ParkingAreaType, { each: true })
  parkingAreaTypes?: ParkingAreaType[];

  @ValidateIf((dto) => dto.parkingAreaTypes?.includes(ParkingAreaType.DISABLED_FACILITY))
  @IsOptional()
  @IsEnum(DisabledFacilityLocation)
  disabledFacilityLocation?: DisabledFacilityLocation;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  totalSpots?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SubmitParkingAreaPointDto {
  // Optional: users may add a spot without naming it. Blank strings are stored as null.
  @IsOptional()
  @Transform(blankToUndefined)
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Transform(blankToUndefined)
  @IsString()
  description?: string;

  @IsNumber()
  centerLat: number;

  @IsNumber()
  centerLng: number;

  // Free / Paid selector on the "Add parking spot" form. Defaults to FREE.
  @IsOptional()
  @IsEnum(ParkingCost)
  parkingCost?: ParkingCost;

  // Users often don't know the exact price, so the fee is optional even for PAID.
  @IsOptional()
  @ValidateIf((dto) => dto.parkingCost === ParkingCost.PAID)
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  parkingFee?: number;

  @IsOptional()
  @Transform(toParkingAreaTypeArray)
  @IsArray()
  @IsEnum(ParkingAreaType, { each: true })
  parkingAreaTypes?: ParkingAreaType[];

  @ValidateIf((dto) => dto.parkingAreaTypes?.includes(ParkingAreaType.DISABLED_FACILITY))
  @IsOptional()
  @IsEnum(DisabledFacilityLocation)
  disabledFacilityLocation?: DisabledFacilityLocation;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  totalSpots?: number;
}

export class SearchParkingAreaDto {
  @IsOptional()
  @IsString()
  query?: string;

  @IsOptional()
  @IsEnum(ParkingCost)
  parkingCost?: ParkingCost;

  @IsOptional()
  @Transform(toParkingAreaTypeArray)
  @IsArray()
  @IsEnum(ParkingAreaType, { each: true })
  parkingAreaTypes?: ParkingAreaType[];

  @IsOptional()
  @IsEnum(DisabledFacilityLocation)
  disabledFacilityLocation?: DisabledFacilityLocation;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return value;
  })
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  radiusMeters?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number;
}

export class ViewportParkingAreaDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  north: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  south: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  east: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  west: number;

  @IsOptional()
  @IsEnum(ParkingCost)
  parkingCost?: ParkingCost;

  @IsOptional()
  @Transform(toParkingAreaTypeArray)
  @IsArray()
  @IsEnum(ParkingAreaType, { each: true })
  parkingAreaTypes?: ParkingAreaType[];

  @IsOptional()
  @IsEnum(DisabledFacilityLocation)
  disabledFacilityLocation?: DisabledFacilityLocation;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit?: number;
}

export class UpdateParkingAreaDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  centerLat?: number;

  @IsOptional()
  @IsNumber()
  centerLng?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(3)
  @ValidateNested({ each: true })
  @Type(() => ParkingAreaPointDto)
  polygon?: ParkingAreaPointDto[];

  @IsOptional()
  @IsEnum(ParkingCost)
  parkingCost?: ParkingCost;

  @ValidateIf((dto) => dto.parkingCost === ParkingCost.PAID)
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  parkingFee?: number;

  @IsOptional()
  @Transform(toParkingAreaTypeArray)
  @IsArray()
  @IsEnum(ParkingAreaType, { each: true })
  parkingAreaTypes?: ParkingAreaType[];

  @ValidateIf((dto) => dto.parkingAreaTypes?.includes(ParkingAreaType.DISABLED_FACILITY))
  @IsOptional()
  @IsEnum(DisabledFacilityLocation)
  disabledFacilityLocation?: DisabledFacilityLocation;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  totalSpots?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateParkingAreaRatingDto {
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  review?: string;
}

export class UpdateParkingAreaRatingDto extends CreateParkingAreaRatingDto {}
