import * as XLSX from 'xlsx';
import type { ComputedSummary, ComputedWall, TakeoffProject } from '../types/takeoff.ts';
import { ftToFeetInches, roundTo } from './units.ts';

function setColWidths(ws: XLSX.WorkSheet, widths: number[]) {
  ws['!cols'] = widths.map((wch) => ({ wch }));
}

export function exportProjectToExcel(
  project: TakeoffProject,
  computedWalls: ComputedWall[],
  summary: ComputedSummary,
  decimals: 2 | 3 = 2
) {
  const wb = XLSX.utils.book_new();
  const fmt = (n: number) => roundTo(n, decimals);

  // Sheet 1: Executive Summary
  const summaryRows: (string | number)[][] = [
    ['TAKEOFF STUDIO — CONSTRUCTION DRAWING DIMENSIONAL REPORT'],
    ['Project Title', project.projectInfo.title],
    ['Drawing File', project.projectInfo.fileName],
    ['Project Number', project.projectInfo.projectNumber || '—'],
    ['Storeys', project.projectInfo.storeys],
    ['Unit System (Drawing)', project.projectInfo.unitSystem],
    ['Output Format', `Decimal Feet (${decimals} decimal places, e.g., 10'-6" = ${(10.5).toFixed(decimals)} ft)`],
    ['Analysis Date', project.projectInfo.analysisDate],
    ['Sheets in PDF', project.projectInfo.pageCount],
    [],
    ['KEY BUILDING METRICS', 'Value', 'Unit', 'Reference / Basis'],
    ['Total Living Floor Area (Net)', fmt(summary.totalLivingAreaSqFt), 'sq ft', `${summary.totalLivingAreaSqM.toFixed(2)} m² (net habitable)`],
    ['Gross Building Footprint', fmt(summary.grossFootprintSqFt), 'sq ft', `${project.projectInfo.grossFootprintSqM.toFixed(2)} m² (ext. finished cladding)`],
    ['Sum of Labeled Rooms', fmt(summary.labeledRoomsAreaSqFt), 'sq ft', `${summary.labeledRoomsAreaSqM.toFixed(2)} m² across ${project.rooms.length} rooms`],
    ['External Perimeter (Gross)', fmt(summary.exteriorPerimeterFt), 'ft', 'Sum of exterior walls along finished face'],
    ['External Opening Deductions', fmt(summary.exteriorDeductedWidthFt), 'ft', `${summary.totalWindows} windows + ${summary.exteriorDoors} exterior door(s)`],
    ['External Net Wall Length', fmt(summary.exteriorNetWallLengthFt), 'ft', 'Gross exterior perimeter minus exterior openings'],
    ['External Net Wall Area', fmt(summary.exteriorNetWallAreaSqFt), 'sq ft', 'Includes gable peak areas minus openings'],
    ['Internal Wall Gross Length', fmt(summary.interiorGrossWallLengthFt), 'ft', `${computedWalls.filter((w) => w.category === 'internal').length} interior partitions`],
    ['Internal Wall Net Length', fmt(summary.interiorNetWallLengthFt), 'ft', 'After interior door opening deductions'],
    ['Total Windows', summary.totalWindows, 'units', `${fmt(summary.totalWindowWidthFt)} ft total width · ${fmt(summary.totalWindowAreaSqFt)} sq ft`],
    ['Total Doors', summary.totalDoors, 'units', `${summary.exteriorDoors} exterior / ${summary.interiorDoors} interior · ${fmt(summary.totalDoorWidthFt)} ft total width`],
    ['Eave Wall Plate Height', fmt(summary.avgCeilingHeightFt), 'ft', ftToFeetInches(summary.avgCeilingHeightFt)],
    ['Building Peak Ridge Height', fmt(summary.peakHeightFt), 'ft', ftToFeetInches(summary.peakHeightFt)],
    [],
    ['NOTES & DISCLAIMER'],
    [project.projectInfo.disclaimer],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  setColWidths(wsSummary, [34, 24, 14, 54]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Exterior Walls (with LIVE Excel subtraction formulas!)
  const extWalls = computedWalls.filter((w) => w.category === 'external');
  const extHeader = [
    'Wall Side',
    'Wall Name',
    'Assembly',
    'Gross Length (ft)',
    'Openings Deducted (ft)',
    'Net Wall Length (ft)',
    'Base Height (ft)',
    'Peak Height (ft)',
    'Gross Area (sq ft)',
    'Opening Area (sq ft)',
    'Net Wall Area (sq ft)',
    'Deducted Openings',
    'Original Drawing Dim',
    'Sheet Ref',
    'How Measured',
  ];
  const extData = extWalls.map((w, idx) => {
    const r = idx + 2;
    return [
      w.side,
      w.name,
      w.assemblyType,
      fmt(w.grossLengthFt),
      fmt(w.deductedWidthFt),
      { f: `ROUND(D${r}-E${r},${decimals})` },
      fmt(w.heightFt),
      w.peakHeightFt ? fmt(w.peakHeightFt) : '',
      fmt(w.grossAreaSqFt),
      fmt(w.deductedAreaSqFt),
      { f: `ROUND(I${r}-J${r},${decimals})` },
      w.deductionBreakdown,
      w.originalDim,
      w.sheetRef,
      w.howMeasured,
    ];
  });
  const extLast = extData.length + 1;
  const extTotalRow = [
    'TOTAL',
    'All Exterior Walls',
    '',
    { f: `SUM(D2:D${extLast})` },
    { f: `SUM(E2:E${extLast})` },
    { f: `SUM(F2:F${extLast})` },
    '',
    '',
    { f: `SUM(I2:I${extLast})` },
    { f: `SUM(J2:J${extLast})` },
    { f: `SUM(K2:K${extLast})` },
    '',
    '',
    '',
    'Sum of exterior sides (net = gross minus openings)',
  ];
  const wsExt = XLSX.utils.aoa_to_sheet([extHeader, ...extData, extTotalRow]);
  setColWidths(wsExt, [16, 34, 24, 16, 18, 16, 14, 14, 16, 16, 16, 30, 22, 14, 58]);
  XLSX.utils.book_append_sheet(wb, wsExt, 'Exterior Walls');

  // Sheet 3: Internal Walls (with LIVE formulas)
  const intWalls = computedWalls.filter((w) => w.category === 'internal');
  const intHeader = [
    'Wall Name',
    'Assembly',
    'Gross Length (ft)',
    'Openings Deducted (ft)',
    'Net Wall Length (ft)',
    'Height (ft)',
    'Gross Area (sq ft)',
    'Opening Area (sq ft)',
    'Net Wall Area (sq ft)',
    'Deducted Openings',
    'Original Drawing Dim',
    'Sheet Ref',
    'How Measured',
  ];
  const intData = intWalls.map((w, idx) => {
    const r = idx + 2;
    return [
      w.name,
      w.assemblyType,
      fmt(w.grossLengthFt),
      fmt(w.deductedWidthFt),
      { f: `ROUND(C${r}-D${r},${decimals})` },
      fmt(w.heightFt),
      fmt(w.grossAreaSqFt),
      fmt(w.deductedAreaSqFt),
      { f: `ROUND(G${r}-H${r},${decimals})` },
      w.deductionBreakdown,
      w.originalDim,
      w.sheetRef,
      w.howMeasured,
    ];
  });
  const intLast = intData.length + 1;
  const intTotalRow = [
    'TOTAL INTERNAL PARTITIONS',
    '',
    intData.length ? { f: `SUM(C2:C${intLast})` } : 0,
    intData.length ? { f: `SUM(D2:D${intLast})` } : 0,
    intData.length ? { f: `SUM(E2:E${intLast})` } : 0,
    '',
    intData.length ? { f: `SUM(G2:G${intLast})` } : 0,
    intData.length ? { f: `SUM(H2:H${intLast})` } : 0,
    intData.length ? { f: `SUM(I2:I${intLast})` } : 0,
    '',
    '',
    '',
    'Sum of interior partition walls',
  ];
  const wsInt = XLSX.utils.aoa_to_sheet([intHeader, ...intData, intTotalRow]);
  setColWidths(wsInt, [34, 24, 16, 18, 16, 12, 16, 16, 16, 28, 22, 14, 58]);
  XLSX.utils.book_append_sheet(wb, wsInt, 'Internal Walls');

  // Sheet 4: Doors & Windows Schedule
  const opHeader = [
    'Tag',
    'Category',
    'Type / Subtype',
    'Host Side',
    'Qty',
    'Width (ft)',
    'Height (ft)',
    'Sill Height (ft)',
    'Total Width (ft)',
    'Total Area (sq ft)',
    'Original Spec',
    'Sheet Ref',
    'How Measured',
    'Notes',
  ];
  const opData = project.openings.map((o, idx) => {
    const r = idx + 2;
    return [
      o.tag,
      o.kind === 'window' ? 'Window' : 'Door',
      o.subtype,
      o.locationSide,
      o.qty,
      fmt(o.widthFt),
      fmt(o.heightFt),
      o.sillHeightFt != null ? fmt(o.sillHeightFt) : '',
      { f: `ROUND(E${r}*F${r},${decimals})` },
      { f: `ROUND(E${r}*F${r}*G${r},${decimals})` },
      o.originalSpec,
      o.sheetRef,
      o.howMeasured,
      o.notes ?? '',
    ];
  });
  const wsOpenings = XLSX.utils.aoa_to_sheet([opHeader, ...opData]);
  setColWidths(wsOpenings, [10, 12, 34, 16, 8, 12, 12, 14, 14, 16, 26, 14, 56, 36]);
  XLSX.utils.book_append_sheet(wb, wsOpenings, 'Doors & Windows');

  // Sheet 5: Rooms
  const rmHeader = [
    'Room Name',
    'Area (sq ft)',
    'Area (m²)',
    'Share of Labeled Area',
    'Dimensions / Notes',
    'Sheet Ref',
    'How Measured',
  ];
  const rmData = project.rooms.map((rm) => [
    rm.name,
    fmt(rm.areaSqFt),
    roundTo(rm.areaSqM, 2),
    summary.labeledRoomsAreaSqFt > 0
      ? `${((rm.areaSqFt / summary.labeledRoomsAreaSqFt) * 100).toFixed(1)}%`
      : '—',
    rm.dimensionsLabel,
    rm.sheetRef,
    rm.howMeasured,
  ]);
  const rmLast = rmData.length + 1;
  rmData.push([
    'TOTAL LABELED ROOMS',
    rmData.length ? ({ f: `SUM(B2:B${rmLast})` } as unknown as number) : 0,
    rmData.length ? ({ f: `SUM(C2:C${rmLast})` } as unknown as number) : 0,
    '100.0%',
    '',
    '',
    'Net habitable total incl. circulation/closets shown on Summary sheet',
  ]);
  const wsRooms = XLSX.utils.aoa_to_sheet([rmHeader, ...rmData]);
  setColWidths(wsRooms, [26, 14, 12, 18, 32, 12, 58]);
  XLSX.utils.book_append_sheet(wb, wsRooms, 'Rooms');

  // Sheet 6: Drawing Sheets Index
  const drHeader = ['Page #', 'Sheet No.', 'Title', 'Category', 'Key Findings'];
  const drData = project.drawings.map((d) => [d.pageNumber, d.sheetNo, d.title, d.category, d.keyFindings]);
  const wsDrawings = XLSX.utils.aoa_to_sheet([drHeader, ...drData]);
  setColWidths(wsDrawings, [10, 12, 36, 16, 68]);
  XLSX.utils.book_append_sheet(wb, wsDrawings, 'Drawing Index');

  const safeBase = project.projectInfo.fileName.replace(/\.pdf$/i, '').replace(/[^\w\-]+/g, '_');
  XLSX.writeFile(wb, `${safeBase}_Takeoff_Decimal_Feet.xlsx`);
}
