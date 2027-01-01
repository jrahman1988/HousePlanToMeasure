export type WallCategory = 'external' | 'internal';

export type BuildingSide =
  | 'Front (South)'
  | 'Rear (North)'
  | 'Side 1 (East)'
  | 'Side 2 (West)'
  | 'Interior';

export type OpeningKind = 'window' | 'door';

export interface DrawingSheet {
  sheetNo: string;
  title: string;
  pageNumber: number;
  category: 'Cover' | 'Schedule' | 'Site' | 'Floor Plan' | 'Elevation' | 'Section' | 'Structural' | 'Detail' | 'MEP';
  keyFindings: string;
}

export interface RoomItem {
  id: string;
  name: string;
  areaSqFt: number;
  areaSqM: number;
  dimensionsLabel: string;
  sheetRef: string;
  pageNumber: number;
  howMeasured: string;
}

export interface OpeningItem {
  id: string;
  tag: string;
  kind: OpeningKind;
  subtype: string;
  locationSide: BuildingSide;
  hostWallId: string;
  widthFt: number;
  heightFt: number;
  sillHeightFt: number | null;
  qty: number;
  originalSpec: string;
  sheetRef: string;
  pageNumber: number;
  howMeasured: string;
  notes?: string;
}

export interface WallItem {
  id: string;
  name: string;
  category: WallCategory;
  side: BuildingSide;
  assemblyType: string;
  grossLengthFt: number;
  heightFt: number;
  peakHeightFt?: number | null;
  isGable?: boolean;
  heightNote: string;
  originalDim: string;
  sheetRef: string;
  pageNumber: number;
  howMeasured: string;
}

export interface ProjectInfo {
  title: string;
  subtitle: string;
  fileName: string;
  pdfUrl: string | null;
  projectNumber: string;
  pageCount: number;
  storeys: string;
  unitSystem: string;
  netLivingAreaSqFt: number;
  netLivingAreaSqM: number;
  grossFootprintSqFt: number;
  grossFootprintSqM: number;
  exteriorPerimeterFt: number;
  structuralPerimeterFt: number;
  buildingHeightFt: number;
  eavePlateHeightFt: number;
  analysisDate: string;
  disclaimer: string;
}

export interface TakeoffProject {
  projectInfo: ProjectInfo;
  drawings: DrawingSheet[];
  rooms: RoomItem[];
  walls: WallItem[];
  openings: OpeningItem[];
}

export interface ComputedWall extends WallItem {
  attachedOpenings: OpeningItem[];
  deductedWidthFt: number;
  deductedAreaSqFt: number;
  netLengthFt: number;
  grossAreaSqFt: number;
  netAreaSqFt: number;
  deductionBreakdown: string;
}

export interface ComputedSummary {
  totalLivingAreaSqFt: number;
  totalLivingAreaSqM: number;
  grossFootprintSqFt: number;
  labeledRoomsAreaSqFt: number;
  labeledRoomsAreaSqM: number;
  exteriorPerimeterFt: number;
  exteriorGrossWallLengthFt: number;
  exteriorDeductedWidthFt: number;
  exteriorNetWallLengthFt: number;
  exteriorNetWallAreaSqFt: number;
  interiorGrossWallLengthFt: number;
  interiorDeductedWidthFt: number;
  interiorNetWallLengthFt: number;
  interiorNetWallAreaSqFt: number;
  totalWindows: number;
  totalWindowWidthFt: number;
  totalWindowAreaSqFt: number;
  totalDoors: number;
  exteriorDoors: number;
  interiorDoors: number;
  totalDoorWidthFt: number;
  totalDoorAreaSqFt: number;
  avgCeilingHeightFt: number;
  peakHeightFt: number;
}
