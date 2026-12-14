import { DisabledFacilityLocation, ParkingAreaType } from 'src/common/enums';

/**
 * Ready-to-draw map geometry for parking areas, so every map SDK (Google Maps,
 * Apple Maps, Mapbox) can render disabled-parking hatching with plain
 * polygons and polylines — none of them support hatched fills natively.
 *
 * Geometry conventions:
 * - A stall footprint is 4 corners in the order
 *   front-left, front-right, back-right, back-left ("front" = the side a car
 *   drives in from). Admin-drawn 4-point polygons are read in that order.
 * - Point-only areas (user-submitted, no polygon) get a generated
 *   STALL_WIDTH x STALL_LENGTH stall centred on the pin, entrance facing south.
 * - The hatched access aisle is drawn on the side(s) named by
 *   disabledFacilityLocation: LEFT, RIGHT, BACK, ALL (= all three), NONE.
 * - A polygon too big to be one stall (a lot) is hatched inside instead.
 */

export interface LatLng {
  latitude: number;
  longitude: number;
}

export type HatchSide = 'LEFT' | 'RIGHT' | 'BACK' | 'INSIDE';

export interface ParkingAreaMapDisplay {
  /** Draw order hint: higher draws on top. */
  zIndex: number;
  footprint: LatLng[];
  footprintSource: 'POLYGON' | 'GENERATED';
  isDisabledFacility: boolean;
  isElectricCharging: boolean;
  hatch: {
    sides: HatchSide[];
    /** Outline of each hatched zone (closed polygon, first point not repeated). */
    zones: LatLng[][];
    /** 45° stripe segments to draw as polylines, each [start, end]. */
    lines: LatLng[][];
  } | null;
}

export const MAP_Z_INDEX = {
  PARKING_AREA: 100,
  DISABLED_PARKING_AREA: 200,
  /** Released spot (red pin): always above every other marker. */
  RELEASED_SPOT: 1000,
} as const;

const STALL_WIDTH_M = 2.5;
const STALL_LENGTH_M = 5;
const AISLE_WIDTH_M = 1.5;
const MAX_STALL_SIDE_M = 8;
const HATCH_SPACING_M = 0.6;
const MAX_LINES_PER_ZONE = 120;
const METERS_PER_DEG_LAT = 111_320;

type Vec = { x: number; y: number };

interface AreaLike {
  centerLat: number;
  centerLng: number;
  polygon?: unknown;
  parkingAreaTypes?: string[] | null;
  disabledFacilityLocation?: string | null;
}

export function buildParkingAreaMapDisplay(area: AreaLike): ParkingAreaMapDisplay {
  const types = area.parkingAreaTypes ?? [];
  const isDisabledFacility = types.includes(ParkingAreaType.DISABLED_FACILITY);
  const isElectricCharging = types.includes(ParkingAreaType.ELECTRIC_CHARGING);

  const frame = new LocalFrame(area.centerLat, area.centerLng);
  const polygon = parsePolygon(area.polygon);
  const footprintLocal = polygon
    ? polygon.map((p) => frame.toLocal(p))
    : generatedStall();

  const display: ParkingAreaMapDisplay = {
    zIndex: isDisabledFacility ? MAP_Z_INDEX.DISABLED_PARKING_AREA : MAP_Z_INDEX.PARKING_AREA,
    footprint: footprintLocal.map((v) => frame.toLatLng(v)),
    footprintSource: polygon ? 'POLYGON' : 'GENERATED',
    isDisabledFacility,
    isElectricCharging,
    hatch: null,
  };

  if (!isDisabledFacility) {
    return display;
  }

  const location = (area.disabledFacilityLocation ?? DisabledFacilityLocation.ALL) as DisabledFacilityLocation;
  const zonesLocal: Vec[][] = [];
  const sides: HatchSide[] = [];

  if (isStall(footprintLocal)) {
    const [fl, fr, br, bl] = footprintLocal;
    const u = scale(unit(sub(fr, fl)), AISLE_WIDTH_M); // left -> right
    const v = scale(unit(sub(bl, fl)), AISLE_WIDTH_M); // front -> back
    const wanted = location === DisabledFacilityLocation.ALL
      ? (['LEFT', 'RIGHT', 'BACK'] as const)
      : location === DisabledFacilityLocation.NONE
        ? []
        : [location as 'LEFT' | 'RIGHT' | 'BACK'];

    for (const side of wanted) {
      if (side === 'LEFT') zonesLocal.push([sub(fl, u), fl, bl, sub(bl, u)]);
      if (side === 'RIGHT') zonesLocal.push([fr, add(fr, u), add(br, u), br]);
      if (side === 'BACK') zonesLocal.push([bl, br, add(br, v), add(bl, v)]);
      sides.push(side);
    }
  } else if (location !== DisabledFacilityLocation.NONE) {
    zonesLocal.push(footprintLocal);
    sides.push('INSIDE');
  }

  display.hatch = {
    sides,
    zones: zonesLocal.map((zone) => zone.map((v) => frame.toLatLng(v))),
    lines: zonesLocal.flatMap((zone) =>
      hatchLines(zone).map(([a, b]) => [frame.toLatLng(a), frame.toLatLng(b)]),
    ),
  };

  return display;
}

/** Equirectangular local frame in metres around a centre point (accurate at stall scale). */
class LocalFrame {
  private readonly metersPerDegLng: number;

  constructor(private readonly lat0: number, private readonly lng0: number) {
    this.metersPerDegLng = METERS_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  }

  toLocal(p: LatLng): Vec {
    return {
      x: (p.longitude - this.lng0) * this.metersPerDegLng,
      y: (p.latitude - this.lat0) * METERS_PER_DEG_LAT,
    };
  }

  toLatLng(v: Vec): LatLng {
    return {
      latitude: round7(this.lat0 + v.y / METERS_PER_DEG_LAT),
      longitude: round7(this.lng0 + v.x / this.metersPerDegLng),
    };
  }
}

function parsePolygon(raw: unknown): LatLng[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const points = raw.filter(
    (p): p is LatLng =>
      !!p && typeof (p as LatLng).latitude === 'number' && typeof (p as LatLng).longitude === 'number',
  );
  return points.length >= 3 ? points : null;
}

function generatedStall(): Vec[] {
  const w = STALL_WIDTH_M / 2;
  const l = STALL_LENGTH_M / 2;
  // front-left, front-right, back-right, back-left; entrance faces south.
  return [
    { x: -w, y: -l },
    { x: w, y: -l },
    { x: w, y: l },
    { x: -w, y: l },
  ];
}

function isStall(points: Vec[]) {
  if (points.length !== 4) return false;
  return points.every((p, i) => length(sub(points[(i + 1) % 4], p)) <= MAX_STALL_SIDE_M);
}

/** Clip parallel 45° lines to a simple polygon (even-odd rule). */
function hatchLines(zone: Vec[]): Array<[Vec, Vec]> {
  const dir = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
  const normal = { x: -Math.SQRT1_2, y: Math.SQRT1_2 };
  const offsets = zone.map((p) => dot(p, normal));
  const min = Math.min(...offsets);
  const max = Math.max(...offsets);
  const spacing = Math.max(HATCH_SPACING_M, (max - min) / MAX_LINES_PER_ZONE);
  const segments: Array<[Vec, Vec]> = [];

  for (let c = min + spacing / 2; c < max; c += spacing) {
    const hits: Vec[] = [];
    for (let i = 0; i < zone.length; i++) {
      const a = zone[i];
      const b = zone[(i + 1) % zone.length];
      const da = dot(a, normal) - c;
      const db = dot(b, normal) - c;
      if ((da > 0) !== (db > 0)) {
        const t = da / (da - db);
        hits.push(add(a, scale(sub(b, a), t)));
      }
    }
    hits.sort((p, q) => dot(p, dir) - dot(q, dir));
    for (let i = 0; i + 1 < hits.length; i += 2) {
      segments.push([hits[i], hits[i + 1]]);
    }
  }

  return segments;
}

const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
const length = (a: Vec) => Math.hypot(a.x, a.y);
const unit = (a: Vec): Vec => {
  const len = length(a) || 1;
  return { x: a.x / len, y: a.y / len };
};
const round7 = (n: number) => Math.round(n * 1e7) / 1e7;
