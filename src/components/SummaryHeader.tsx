import type { ComputedSummary, RoomItem } from '../types/takeoff.ts';
import { ftToFeetInches } from '../lib/units.ts';

interface SummaryHeaderProps {
  summary: ComputedSummary;
  rooms: RoomItem[];
  decimals: 2 | 3;
  grossFootprintSqM: number;
  onJumpToPage: (pageNumber: number) => void;
}

export function SummaryHeader({
  summary,
  rooms,
  decimals,
  grossFootprintSqM,
  onJumpToPage,
}: SummaryHeaderProps) {
  const fmt = (n: number) => n.toFixed(decimals);

  const metrics = [
    {
      label: 'Total living floor area',
      primary: `${fmt(summary.totalLivingAreaSqFt)} sq ft`,
      secondary: `${summary.totalLivingAreaSqM.toFixed(2)} m² net · ${fmt(summary.grossFootprintSqFt)} sq ft (${grossFootprintSqM.toFixed(2)} m²) footprint`,
    },
    {
      label: 'External perimeter',
      primary: `${fmt(summary.exteriorPerimeterFt)} ft`,
      secondary: `${ftToFeetInches(summary.exteriorPerimeterFt)} · finished cladding face`,
    },
    {
      label: 'Net ext. wall length',
      primary: `${fmt(summary.exteriorNetWallLengthFt)} ft`,
      secondary: `${fmt(summary.exteriorGrossWallLengthFt)} − ${fmt(summary.exteriorDeductedWidthFt)} ft openings`,
    },
    {
      label: 'Labeled room area sum',
      primary: `${fmt(summary.labeledRoomsAreaSqFt)} sq ft`,
      secondary: `${rooms.length} rooms · ${summary.labeledRoomsAreaSqM.toFixed(2)} m² total`,
    },
    {
      label: 'Total windows',
      primary: `${summary.totalWindows}`,
      secondary: `${fmt(summary.totalWindowWidthFt)} ft width · ${fmt(summary.totalWindowAreaSqFt)} sq ft`,
    },
    {
      label: 'Total doors',
      primary: `${summary.totalDoors}`,
      secondary: `${summary.exteriorDoors} ext / ${summary.interiorDoors} int · ${fmt(summary.totalDoorWidthFt)} ft width`,
    },
  ];

  const roomColors = [
    'bg-[#1D4ED8]',
    'bg-[#0284C7]',
    'bg-[#0F766E]',
    'bg-[#334155]',
    'bg-[#475569]',
    'bg-[#64748B]',
    'bg-[#94A3B8]',
  ];

  const roomSum = Math.max(summary.labeledRoomsAreaSqFt, 0.01);

  return (
    <section className="bg-white border border-[#DDE3EA] rounded-md overflow-hidden">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-[#E2E8F0]">
        {metrics.map((metric) => (
          <div key={metric.label} className="px-4 py-3.5 flex flex-col justify-between min-w-0">
            <span className="text-[11px] font-medium text-[#64748B] truncate">{metric.label}</span>
            <div className="mt-1.5 font-mono text-[20px] font-semibold tracking-tight text-[#0F172A] tabular-nums whitespace-nowrap">
              {metric.primary}
            </div>
            <span className="mt-1 text-[11px] text-[#64748B] leading-snug truncate" title={metric.secondary}>
              {metric.secondary}
            </span>
          </div>
        ))}
      </div>

      {/* Room-by-Room Area Breakdown Strip */}
      {rooms.length > 0 && (
        <div className="border-t border-[#E2E8F0] px-4 py-3 bg-[#F8FAFC]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#334155]">
              Room area breakdown (decimal sq ft)
            </span>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
              Eave wall height {fmt(summary.avgCeilingHeightFt)} ft · Ridge peak {fmt(summary.peakHeightFt)} ft
            </span>
          </div>

          {/* Proportional Area Bar */}
          <div className="h-2 w-full flex rounded-sm overflow-hidden bg-[#E2E8F0] mb-2.5">
            {rooms.map((rm, idx) => {
              const pct = Math.max(0, (rm.areaSqFt / roomSum) * 100);
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onJumpToPage(rm.pageNumber)}
                  title={`${rm.name}: ${fmt(rm.areaSqFt)} sq ft (${pct.toFixed(1)}%) — click to open sheet ${rm.sheetRef}`}
                  className={`${roomColors[idx % roomColors.length]} h-full transition-opacity hover:opacity-80 cursor-pointer border-r border-white last:border-r-0`}
                  style={{ width: `${pct}%` }}
                />
              );
            })}
          </div>

          {/* Unboxed Tabular Room Legend */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-x-4 gap-y-1.5">
            {rooms.map((rm, idx) => {
              const pct = (rm.areaSqFt / roomSum) * 100;
              return (
                <button
                  key={rm.id}
                  type="button"
                  onClick={() => onJumpToPage(rm.pageNumber)}
                  className="text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded-sm"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-[#475569] group-hover:text-[#0F172A] truncate">
                    <span
                      className={`inline-block w-2 h-2 rounded-[1px] shrink-0 ${roomColors[idx % roomColors.length]}`}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">{rm.name}</span>
                  </div>
                  <div className="pl-3.5 font-mono text-[12px] font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                    {fmt(rm.areaSqFt)} <span className="text-[#64748B] font-normal">ft² · {pct.toFixed(0)}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
