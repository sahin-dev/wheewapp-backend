import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import { ParkRelayService } from './park-relay.service';
import { SubmitParkingAreaPointDto } from './dtos/park-relay.dto';
import { MAP_Z_INDEX } from './utils/map-display.util';

const EXACT = { latitude: 45.464211234, longitude: 9.190012345 };

const makeService = (prismaOverrides: Record<string, any> = {}) => {
  const prisma = {
    parkingArea: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'area-1', ...data })),
    },
    parkingHandoff: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    savedParkingLocation: { findFirst: jest.fn().mockResolvedValue(null) },
    ...prismaOverrides,
  };
  const geolocation = {
    validateCoordinates: jest.fn().mockReturnValue(true),
    calculateDistance: jest.fn().mockReturnValue(40),
  };
  const service = new ParkRelayService(prisma as any, geolocation as any, {} as any, {} as any);
  jest.spyOn(service as any, 'expireOldHandoffs').mockResolvedValue(undefined);
  jest.spyOn(service as any, 'cleanupExpiredHandoffs').mockResolvedValue(undefined);
  return { prisma, service };
};

describe('QA #16 released spot is pinned at its exact location', () => {
  it('getHandoffById returns exact coordinates for an available handoff to any user', async () => {
    const { prisma, service } = makeService();
    prisma.parkingHandoff.findUnique.mockResolvedValue({
      id: 'h1',
      releaserId: 'releaser',
      seekerId: null,
      spotId: null,
      status: 'AVAILABLE',
      ...EXACT,
      approxLatitude: 45.465,
      approxLongitude: 9.189,
      expiresAt: new Date(Date.now() + 60_000),
    });
    jest.spyOn(service as any, 'resolveDistanceCoordinates').mockResolvedValue(null);

    const result = await service.getHandoffById('h1', 'someone-else');

    expect(result.latitude).toBe(EXACT.latitude);
    expect(result.longitude).toBe(EXACT.longitude);
    expect(result.hasExactLocation).toBe(true);
    expect(result.googleMapsLink).toContain(String(EXACT.latitude));
  });

  it('push/socket payload carries exact coordinates and the top z-index', async () => {
    const createEvent = jest.fn().mockResolvedValue({});
    const emitToUser = jest.fn();
    const prisma = { user: { findUnique: jest.fn().mockResolvedValue({ fcm_token: null }) } };
    const service = new ParkRelayService(
      prisma as any,
      {} as any,
      { createEvent } as any,
      {} as any,
      { emitToUser } as any,
    );

    await (service as any).notifyParkingHandoffSeeker(
      'seeker',
      { id: 'h1', ...EXACT, approxLatitude: 45.465, approxLongitude: 9.189, expiresAt: new Date() },
      40,
    );

    const payload = emitToUser.mock.calls[0][2];
    expect(payload.latitude).toBe(EXACT.latitude);
    expect(payload.longitude).toBe(EXACT.longitude);
    expect(payload.hasExactLocation).toBe(true);
    expect(payload.mapDisplay.zIndex).toBe(MAP_Z_INDEX.RELEASED_SPOT);
  });
});

describe('QA #20 automatic release from Bluetooth / accelerometer', () => {
  it('releases the saved parking spot, not the phone position', async () => {
    const { prisma, service } = makeService();
    prisma.savedParkingLocation.findFirst.mockResolvedValue({ ...EXACT, spotId: 'area-9' });
    const createHandoff = jest.spyOn(service, 'createHandoff').mockResolvedValue({ id: 'h1' } as any);

    const result = await service.processDepartureEvent('user-1', {
      latitude: 45.47,
      longitude: 9.2,
      detectionMethod: 'BLUETOOTH_AND_ACCELEROMETER' as any,
      confidence: 0.9,
    });

    expect(createHandoff).toHaveBeenCalledWith('user-1', expect.objectContaining({
      ...EXACT,
      spotId: 'area-9',
      source: 'AUTO',
      detectionMethod: 'BLUETOOTH_AND_ACCELEROMETER',
    }));
    expect(result.created).toBe(true);
    expect(result.usedSavedParkingLocation).toBe(true);
  });

  it('is idempotent while a handoff is still open', async () => {
    const { prisma, service } = makeService();
    prisma.parkingHandoff.findFirst.mockResolvedValue({ id: 'open-1', ...EXACT });
    const createHandoff = jest.spyOn(service, 'createHandoff');

    const result = await service.processDepartureEvent('user-1', {});

    expect(createHandoff).not.toHaveBeenCalled();
    expect(result.created).toBe(false);
    expect(result.handoff.id).toBe('open-1');
  });

  it('rejects when there is no saved spot and no coordinates', async () => {
    const { service } = makeService();
    await expect(service.processDepartureEvent('user-1', {})).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('QA #4 add parking spot', () => {
  it('accepts a spot without a name and treats a blank name as missing', async () => {
    const dto = plainToInstance(SubmitParkingAreaPointDto, {
      name: '   ',
      centerLat: EXACT.latitude,
      centerLng: EXACT.longitude,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.name).toBeUndefined();
  });

  it('accepts PAID without a fee', async () => {
    const dto = plainToInstance(SubmitParkingAreaPointDto, {
      centerLat: EXACT.latitude,
      centerLng: EXACT.longitude,
      parkingCost: 'PAID',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('defaults the price to FREE and drops a fee on free spots', async () => {
    const { prisma, service } = makeService();

    const area = await service.submitParkingAreaPoint('user-1', {
      centerLat: EXACT.latitude,
      centerLng: EXACT.longitude,
      parkingFee: 3,
    });

    expect(prisma.parkingArea.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ name: null, parkingCost: 'FREE', parkingFee: null }),
    });
    expect(area.mapDisplay).toBeDefined();
  });
});
