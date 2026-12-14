import { buildParkingAreaMapDisplay, MAP_Z_INDEX } from './map-display.util';

describe('buildParkingAreaMapDisplay', () => {
  const center = { centerLat: 45.4642, centerLng: 9.19 };

  it('generates a stall footprint for point-only areas', () => {
    const display = buildParkingAreaMapDisplay({ ...center, parkingAreaTypes: [] });

    expect(display.footprintSource).toBe('GENERATED');
    expect(display.footprint).toHaveLength(4);
    expect(display.hatch).toBeNull();
    expect(display.zIndex).toBe(MAP_Z_INDEX.PARKING_AREA);
  });

  it('hatches left, right and back aisles for a disabled spot marked ALL', () => {
    const display = buildParkingAreaMapDisplay({
      ...center,
      parkingAreaTypes: ['DISABLED_FACILITY'],
      disabledFacilityLocation: 'ALL',
    });

    expect(display.isDisabledFacility).toBe(true);
    expect(display.zIndex).toBe(MAP_Z_INDEX.DISABLED_PARKING_AREA);
    expect(display.hatch!.sides).toEqual(['LEFT', 'RIGHT', 'BACK']);
    expect(display.hatch!.zones).toHaveLength(3);
    expect(display.hatch!.lines.length).toBeGreaterThan(6);
    for (const line of display.hatch!.lines) {
      expect(line).toHaveLength(2);
    }
  });

  it('hatches only the named side', () => {
    const display = buildParkingAreaMapDisplay({
      ...center,
      parkingAreaTypes: ['DISABLED_FACILITY'],
      disabledFacilityLocation: 'LEFT',
    });

    expect(display.hatch!.sides).toEqual(['LEFT']);
    // Left aisle lies west of the generated (north-up) stall.
    const stallWest = Math.min(...display.footprint.map((p) => p.longitude));
    for (const point of display.hatch!.zones[0]) {
      expect(point.longitude).toBeLessThanOrEqual(stallWest + 1e-7);
    }
  });

  it('draws no hatching for location NONE', () => {
    const display = buildParkingAreaMapDisplay({
      ...center,
      parkingAreaTypes: ['DISABLED_FACILITY'],
      disabledFacilityLocation: 'NONE',
    });

    expect(display.hatch!.zones).toHaveLength(0);
    expect(display.hatch!.lines).toHaveLength(0);
  });

  it('hatches inside a polygon too large to be a single stall', () => {
    const d = 0.0003; // ~33 m
    const display = buildParkingAreaMapDisplay({
      ...center,
      polygon: [
        { latitude: center.centerLat - d, longitude: center.centerLng - d },
        { latitude: center.centerLat - d, longitude: center.centerLng + d },
        { latitude: center.centerLat + d, longitude: center.centerLng + d },
        { latitude: center.centerLat + d, longitude: center.centerLng - d },
      ],
      parkingAreaTypes: ['DISABLED_FACILITY'],
      disabledFacilityLocation: 'ALL',
    });

    expect(display.footprintSource).toBe('POLYGON');
    expect(display.hatch!.sides).toEqual(['INSIDE']);
    for (const [a, b] of display.hatch!.lines) {
      for (const p of [a, b]) {
        expect(p.latitude).toBeGreaterThanOrEqual(center.centerLat - d - 1e-7);
        expect(p.latitude).toBeLessThanOrEqual(center.centerLat + d + 1e-7);
      }
    }
  });
});
