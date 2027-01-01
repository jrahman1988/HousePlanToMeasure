import type { ComputedSummary, ComputedWall, OpeningItem, TakeoffProject } from '../types/takeoff.ts';

export const SQFT_TO_SQM = 0.09290304;
export const SQM_TO_SQFT = 10.7639104;
export const MM_TO_FT = 1 / 304.8;

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatDecimalFt(value: number, decimals: 2 | 3 = 2): string {
  return `${value.toFixed(decimals)} ft`;
}

export function formatDecimalSqFt(value: number, decimals: 2 | 3 = 2): string {
  return `${value.toFixed(decimals)} sq ft`;
}

export function ftToFeetInches(decimalFeet: number): string {
  const isNeg = decimalFeet < 0;
  const abs = Math.abs(decimalFeet);
  let feet = Math.floor(abs);
  const totalInches = (abs - feet) * 12;
  let inches = Math.floor(totalInches);
  const frac = totalInches - inches;
  let sixteenths = Math.round(frac * 16);
  if (sixteenths === 16) {
    inches += 1;
    sixteenths = 0;
  }
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }

  let fracStr = '';
  if (sixteenths > 0) {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const g = gcd(sixteenths, 16);
    fracStr = ` ${sixteenths / g}/${16 / g}`;
  }
  return `${isNeg ? '-' : ''}${feet}'-${inches}${fracStr}"`;
}

export function mmToDecimalFt(mm: number): number {
  return roundTo(mm * MM_TO_FT, 3);
}

/**
 * Recomputes wall gross/net lengths and areas dynamically by subtracting
 * all openings assigned to each wall.
 */
export function computeTakeoff(project: TakeoffProject): {
  walls: ComputedWall[];
  summary: ComputedSummary;
} {
  const openingsByWall = new Map<string, OpeningItem[]>();
  for (const op of project.openings) {
    const list = openingsByWall.get(op.hostWallId) ?? [];
    list.push(op);
    openingsByWall.set(op.hostWallId, list);
  }

  const computedWalls: ComputedWall[] = project.walls.map((wall) => {
    const attached = openingsByWall.get(wall.id) ?? [];
    const deductedWidthFt = roundTo(
      attached.reduce((sum, op) => sum + op.widthFt * op.qty, 0),
      3
    );
    const deductedAreaSqFt = roundTo(
      attached.reduce((sum, op) => sum + op.widthFt * op.heightFt * op.qty, 0),
      3
    );

    const netLengthFt = roundTo(Math.max(0, wall.grossLengthFt - deductedWidthFt), 3);

    // For gable walls, rectangular base area + triangular gable peak above eave height
    const effectiveHeightForGross =
      wall.isGable && wall.peakHeightFt && wall.peakHeightFt > wall.heightFt
        ? (wall.heightFt + wall.peakHeightFt) / 2
        : wall.heightFt;
    const grossAreaSqFt = roundTo(wall.grossLengthFt * effectiveHeightForGross, 2);
    const netAreaSqFt = roundTo(Math.max(0, grossAreaSqFt - deductedAreaSqFt), 2);

    const deductionBreakdown =
      attached.length === 0
        ? 'No openings deducted'
        : attached
            .map((op) => {
              const qtyPrefix = op.qty > 1 ? `${op.qty}× ` : '';
              return `${qtyPrefix}${op.tag} (${op.widthFt.toFixed(2)} ft)`;
            })
            .join(' + ');

    return {
      ...wall,
      attachedOpenings: attached,
      deductedWidthFt,
      deductedAreaSqFt,
      netLengthFt,
      grossAreaSqFt,
      netAreaSqFt,
      deductionBreakdown,
    };
  });

  const extWalls = computedWalls.filter((w) => w.category === 'external');
  const intWalls = computedWalls.filter((w) => w.category === 'internal');

  const exteriorGrossWallLengthFt = roundTo(
    extWalls.reduce((s, w) => s + w.grossLengthFt, 0),
    2
  );
  const exteriorDeductedWidthFt = roundTo(
    extWalls.reduce((s, w) => s + w.deductedWidthFt, 0),
    2
  );
  const exteriorNetWallLengthFt = roundTo(
    extWalls.reduce((s, w) => s + w.netLengthFt, 0),
    2
  );
  const exteriorNetWallAreaSqFt = roundTo(
    extWalls.reduce((s, w) => s + w.netAreaSqFt, 0),
    2
  );

  const interiorGrossWallLengthFt = roundTo(
    intWalls.reduce((s, w) => s + w.grossLengthFt, 0),
    2
  );
  const interiorDeductedWidthFt = roundTo(
    intWalls.reduce((s, w) => s + w.deductedWidthFt, 0),
    2
  );
  const interiorNetWallLengthFt = roundTo(
    intWalls.reduce((s, w) => s + w.netLengthFt, 0),
    2
  );
  const interiorNetWallAreaSqFt = roundTo(
    intWalls.reduce((s, w) => s + w.netAreaSqFt, 0),
    2
  );

  const windows = project.openings.filter((o) => o.kind === 'window');
  const doors = project.openings.filter((o) => o.kind === 'door');

  const totalWindows = windows.reduce((s, o) => s + o.qty, 0);
  const totalWindowWidthFt = roundTo(
    windows.reduce((s, o) => s + o.widthFt * o.qty, 0),
    2
  );
  const totalWindowAreaSqFt = roundTo(
    windows.reduce((s, o) => s + o.widthFt * o.heightFt * o.qty, 0),
    2
  );

  const totalDoors = doors.reduce((s, o) => s + o.qty, 0);
  const exteriorDoors = doors
    .filter((o) => o.locationSide !== 'Interior')
    .reduce((s, o) => s + o.qty, 0);
  const interiorDoors = totalDoors - exteriorDoors;
  const totalDoorWidthFt = roundTo(
    doors.reduce((s, o) => s + o.widthFt * o.qty, 0),
    2
  );
  const totalDoorAreaSqFt = roundTo(
    doors.reduce((s, o) => s + o.widthFt * o.heightFt * o.qty, 0),
    2
  );

  const labeledRoomsAreaSqFt = roundTo(
    project.rooms.reduce((s, r) => s + r.areaSqFt, 0),
    2
  );
  const labeledRoomsAreaSqM = roundTo(
    project.rooms.reduce((s, r) => s + r.areaSqM, 0),
    2
  );

  return {
    walls: computedWalls,
    summary: {
      totalLivingAreaSqFt: project.projectInfo.netLivingAreaSqFt || labeledRoomsAreaSqFt,
      totalLivingAreaSqM: project.projectInfo.netLivingAreaSqM || labeledRoomsAreaSqM,
      grossFootprintSqFt: project.projectInfo.grossFootprintSqFt,
      labeledRoomsAreaSqFt,
      labeledRoomsAreaSqM,
      exteriorPerimeterFt: exteriorGrossWallLengthFt || project.projectInfo.exteriorPerimeterFt,
      exteriorGrossWallLengthFt,
      exteriorDeductedWidthFt,
      exteriorNetWallLengthFt,
      exteriorNetWallAreaSqFt,
      interiorGrossWallLengthFt,
      interiorDeductedWidthFt,
      interiorNetWallLengthFt,
      interiorNetWallAreaSqFt,
      totalWindows,
      totalWindowWidthFt,
      totalWindowAreaSqFt,
      totalDoors,
      exteriorDoors,
      interiorDoors,
      totalDoorWidthFt,
      totalDoorAreaSqFt,
      avgCeilingHeightFt: project.projectInfo.eavePlateHeightFt,
      peakHeightFt: project.projectInfo.buildingHeightFt,
    },
  };
}
