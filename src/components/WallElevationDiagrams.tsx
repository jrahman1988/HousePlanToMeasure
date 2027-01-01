import type { ComputedWall } from '../types/takeoff.ts';
import { FileText } from 'lucide-react';

interface WallElevationDiagramsProps {
  walls: ComputedWall[];
  decimals: 2 | 3;
  onJumpToPage: (pageNumber: number) => void;
}

export function WallElevationDiagrams({
  walls,
  decimals,
  onJumpToPage,
}: WallElevationDiagramsProps) {
  const fmt = (n: number) => n.toFixed(decimals);
  const extWalls = walls.filter((w) => w.category === 'external');
  const intWalls = walls.filter((w) => w.category === 'internal');

  if (extWalls.length === 0) {
    return (
      <div className="bg-white border border-[#DDE3EA] rounded-md p-8 text-center text-sm text-[#64748B]">
        No exterior wall records found in this drawing set.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Exterior Wall Elevation Schematics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {extWalls.map((wall) => {
          const svgW = 540;
          const svgH = 220;
          const padX = 56;
          const padBottom = 42;
          const padTop = 32;

          const maxHeightFt = Math.max(wall.peakHeightFt || wall.heightFt, wall.heightFt, 10);
          const drawW = svgW - padX * 2;
          const drawH = svgH - padBottom - padTop;
          const scaleX = drawW / Math.max(wall.grossLengthFt, 1);
          const scaleY = drawH / maxHeightFt;

          const baseY = svgH - padBottom;
          const eaveY = baseY - wall.heightFt * scaleY;
          const peakY = wall.isGable && wall.peakHeightFt ? baseY - wall.peakHeightFt * scaleY : eaveY;
          const wallLeftX = padX;
          const wallRightX = padX + wall.grossLengthFt * scaleX;
          const midX = (wallLeftX + wallRightX) / 2;

          const wallPath =
            wall.isGable && wall.peakHeightFt
              ? `M ${wallLeftX} ${baseY} L ${wallLeftX} ${eaveY} L ${midX} ${peakY} L ${wallRightX} ${eaveY} L ${wallRightX} ${baseY} Z`
              : `M ${wallLeftX} ${baseY} L ${wallLeftX} ${eaveY} L ${wallRightX} ${eaveY} L ${wallRightX} ${baseY} Z`;

          // Distribute openings neatly along the wall proportionally by width
          const totalOpW = wall.attachedOpenings.reduce((s, o) => s + o.widthFt * o.qty, 0);
          const gapCount = wall.attachedOpenings.reduce((s, o) => s + o.qty, 0) + 1;
          const freeSpace = Math.max(0.5, wall.grossLengthFt - totalOpW);
          const gapFt = freeSpace / gapCount;
          let cursorFt = gapFt;

          const placedOpenings = wall.attachedOpenings.flatMap((op) =>
            Array.from({ length: op.qty }, (_, copyIdx) => {
              const xFt = cursorFt;
              cursorFt += op.widthFt + gapFt;
              return { op, xFt, key: `${op.id}-${copyIdx}` };
            })
          );

          return (
            <div key={wall.id} className="bg-white border border-[#DDE3EA] rounded-md overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[#0F172A] truncate">{wall.name}</h3>
                  <p className="text-[11px] text-[#64748B] mt-0.5 truncate">
                    {wall.assemblyType} · {wall.originalDim}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToPage(wall.pageNumber)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {wall.sheetRef}
                </button>
              </div>

              {/* Architectural Schematic SVG */}
              <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-[185px]"
                  role="img"
                  aria-label={`${wall.name} wall elevation schematic showing opening deductions`}
                >
                  {/* Subtle drafting grid */}
                  <defs>
                    <pattern id={`grid-${wall.id}`} width="16" height="16" patternUnits="userSpaceOnUse">
                      <path d="M 16 0 L 0 0 0 16" fill="none" stroke="#E2E8F0" strokeWidth="0.6" />
                    </pattern>
                  </defs>
                  <rect x="0" y="0" width={svgW} height={svgH} fill={`url(#grid-${wall.id})`} />

                  {/* Ground datum line */}
                  <line x1={padX - 24} y1={baseY} x2={wallRightX + 24} y2={baseY} stroke="#64748B" strokeWidth="1.2" />

                  {/* Wall envelope */}
                  <path d={wallPath} fill="#EEF2F6" stroke="#1E293B" strokeWidth="1.75" />

                  {/* Proportional opening cutouts */}
                  {placedOpenings.map(({ op, xFt, key }) => {
                    const ox = wallLeftX + xFt * scaleX;
                    const ow = Math.max(op.widthFt * scaleX, 16);
                    const oh = Math.max(op.heightFt * scaleY, 12);
                    const sillFt = op.kind === 'door' ? 0 : op.sillHeightFt ?? 2.5;
                    const oy = baseY - (sillFt + op.heightFt) * scaleY;
                    const isDoor = op.kind === 'door';
                    return (
                      <g key={key}>
                        <rect
                          x={ox}
                          y={oy}
                          width={ow}
                          height={oh}
                          fill={isDoor ? '#DBEAFE' : '#FFFFFF'}
                          stroke={isDoor ? '#1D4ED8' : '#0284C7'}
                          strokeWidth="1.4"
                        />
                        {!isDoor && (
                          <line
                            x1={ox + ow / 2}
                            y1={oy}
                            x2={ox + ow / 2}
                            y2={oy + oh}
                            stroke="#0284C7"
                            strokeWidth="0.8"
                          />
                        )}
                        <text
                          x={ox + ow / 2}
                          y={oy + oh / 2 - 2}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="600"
                          fontFamily="IBM Plex Mono, monospace"
                          fill={isDoor ? '#1E3A8A' : '#0369A1'}
                        >
                          {op.tag}
                        </text>
                        <text
                          x={ox + ow / 2}
                          y={oy + oh / 2 + 8}
                          textAnchor="middle"
                          fontSize="8"
                          fontFamily="IBM Plex Mono, monospace"
                          fill="#334155"
                        >
                          -{fmt(op.widthFt)} ft
                        </text>
                      </g>
                    );
                  })}

                  {/* Gross length dimension line (bottom) */}
                  <line x1={wallLeftX} y1={baseY + 20} x2={wallRightX} y2={baseY + 20} stroke="#0F172A" strokeWidth="1" />
                  <line x1={wallLeftX} y1={baseY + 14} x2={wallLeftX} y2={baseY + 26} stroke="#0F172A" strokeWidth="1" />
                  <line x1={wallRightX} y1={baseY + 14} x2={wallRightX} y2={baseY + 26} stroke="#0F172A" strokeWidth="1" />
                  <text
                    x={midX}
                    y={baseY + 33}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="#0F172A"
                  >
                    Gross: {fmt(wall.grossLengthFt)} ft · Net Solid: {fmt(wall.netLengthFt)} ft
                  </text>

                  {/* Eave height dimension line (left) */}
                  <line x1={wallLeftX - 18} y1={baseY} x2={wallLeftX - 18} y2={eaveY} stroke="#475569" strokeWidth="1" />
                  <line x1={wallLeftX - 23} y1={baseY} x2={wallLeftX - 13} y2={baseY} stroke="#475569" strokeWidth="1" />
                  <line x1={wallLeftX - 23} y1={eaveY} x2={wallLeftX - 13} y2={eaveY} stroke="#475569" strokeWidth="1" />
                  <text
                    x={wallLeftX - 24}
                    y={(baseY + eaveY) / 2 + 3}
                    textAnchor="end"
                    fontSize="9"
                    fontFamily="IBM Plex Mono, monospace"
                    fill="#334155"
                  >
                    {fmt(wall.heightFt)} ft
                  </text>

                  {/* Ridge height label if gable */}
                  {wall.isGable && wall.peakHeightFt && (
                    <text
                      x={midX}
                      y={Math.max(peakY - 8, 12)}
                      textAnchor="middle"
                      fontSize="9"
                      fontFamily="IBM Plex Mono, monospace"
                      fill="#475569"
                    >
                      Peak {fmt(wall.peakHeightFt)} ft
                    </text>
                  )}
                </svg>
              </div>

              {/* Net Calculation Formula Strip */}
              <div className="px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <span className="text-[#64748B] block text-[11px]">Gross length</span>
                  <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                    {fmt(wall.grossLengthFt)} ft
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block text-[11px]">Less openings</span>
                  <span className="font-mono font-medium text-[#B91C1C] tabular-nums">
                    −{fmt(wall.deductedWidthFt)} ft
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block text-[11px]">Net solid length</span>
                  <span className="font-mono font-semibold text-[#1D4ED8] tabular-nums">
                    {fmt(wall.netLengthFt)} ft
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B] block text-[11px]">Net wall area</span>
                  <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                    {fmt(wall.netAreaSqFt)} sq ft
                  </span>
                </div>
              </div>
              <div className="px-4 pb-3 text-[11px] text-[#475569] leading-relaxed">
                <span className="font-semibold text-[#334155]">Measured: </span>
                {wall.howMeasured}
                {wall.attachedOpenings.length > 0 && (
                  <span className="block mt-1 font-mono text-[11px] text-[#334155]">
                    Deductions: {wall.deductionBreakdown}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Internal Partition Summary Table */}
      {intWalls.length > 0 && (
        <div className="bg-white border border-[#DDE3EA] rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Internal partition walls — net length after door deductions
            </h3>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
              {intWalls.length} partitions ·{' '}
              {fmt(intWalls.reduce((s, w) => s + w.netLengthFt, 0))} ft net total
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold text-[#475569]">
                  <th className="py-2.5 px-4">Partition</th>
                  <th className="py-2.5 px-3">Assembly</th>
                  <th className="py-2.5 px-3 text-right">Gross (ft)</th>
                  <th className="py-2.5 px-3 text-right">Deduct (ft)</th>
                  <th className="py-2.5 px-3 text-right">Net length (ft)</th>
                  <th className="py-2.5 px-3 text-right">Height (ft)</th>
                  <th className="py-2.5 px-3 text-right">Net area (sq ft)</th>
                  <th className="py-2.5 px-4">Deductions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {intWalls.map((w) => (
                  <tr key={w.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-medium text-[#0F172A]">{w.name}</td>
                    <td className="py-2.5 px-3 text-[#475569]">{w.assemblyType}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmt(w.grossLengthFt)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#B91C1C]">
                      {w.deductedWidthFt > 0 ? `−${fmt(w.deductedWidthFt)}` : '0.00'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#1D4ED8]">
                      {fmt(w.netLengthFt)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmt(w.heightFt)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{fmt(w.netAreaSqFt)}</td>
                    <td className="py-2.5 px-4 text-[#475569] font-mono text-[11px]">{w.deductionBreakdown}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
