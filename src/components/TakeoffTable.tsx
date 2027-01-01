import { useMemo, useState } from 'react';
import { Search, Trash2, FileText, Plus } from 'lucide-react';
import type { BuildingSide, ComputedWall, OpeningItem, RoomItem } from '../types/takeoff.ts';
import { ftToFeetInches } from '../lib/units.ts';

export type TableFilterCategory =
  | 'all'
  | 'external-walls'
  | 'internal-walls'
  | 'windows'
  | 'doors'
  | 'rooms';

interface TakeoffTableProps {
  walls: ComputedWall[];
  openings: OpeningItem[];
  rooms: RoomItem[];
  decimals: 2 | 3;
  initialCategory?: TableFilterCategory;
  hideCategoryTabs?: boolean;
  onJumpToPage: (pageNumber: number) => void;
  onUpdateWall: (id: string, field: 'grossLengthFt' | 'heightFt' | 'peakHeightFt', value: number) => void;
  onUpdateOpening: (id: string, field: 'widthFt' | 'heightFt' | 'qty', value: number) => void;
  onUpdateRoom: (id: string, field: 'areaSqFt', value: number) => void;
  onDeleteItem: (kind: 'wall' | 'opening' | 'room', id: string) => void;
  onOpenAddModal: () => void;
}

interface UnifiedRow {
  rowKey: string;
  entityKind: 'wall' | 'opening' | 'room';
  entityId: string;
  categoryLabel: string;
  categoryFilter: TableFilterCategory;
  side: BuildingSide | 'Interior';
  itemName: string;
  specSub: string;
  lengthOrWidthFt: number | null;
  heightFt: number | null;
  qty: number | null;
  deductedFt: number | null;
  netLengthFt: number | null;
  areaSqFt: number;
  originalNotation: string;
  sheetRef: string;
  pageNumber: number;
  howMeasured: string;
}

interface EditableNumberCellProps {
  value: number;
  decimals: 2 | 3;
  suffix?: string;
  isInteger?: boolean;
  className?: string;
  onCommit: (next: number) => void;
}

function EditableNumberCell({
  value,
  decimals,
  suffix = '',
  isInteger = false,
  className = '',
  onCommit,
}: EditableNumberCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (editing) {
    return (
      <input
        type="number"
        step={isInteger ? '1' : '0.01'}
        min={isInteger ? '1' : '0'}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const parsed = Number(draft);
          if (Number.isFinite(parsed) && parsed >= (isInteger ? 1 : 0)) {
            onCommit(isInteger ? Math.round(parsed) : parsed);
          }
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            setEditing(false);
          }
        }}
        className="w-20 text-right font-mono text-xs px-1.5 py-0.5 border border-[#1D4ED8] rounded bg-white text-[#0F172A] focus:outline-none tabular-nums"
      />
    );
  }

  return (
    <button
      type="button"
      title="Click to edit value and recalculate totals"
      onClick={() => {
        setDraft(isInteger ? String(value) : value.toFixed(decimals));
        setEditing(true);
      }}
      className={`font-mono tabular-nums text-right hover:underline hover:text-[#1D4ED8] cursor-text focus:outline-none focus-visible:ring-1 focus-visible:ring-[#1D4ED8] rounded px-0.5 ${className}`}
    >
      {isInteger ? value : value.toFixed(decimals)}
      {suffix}
    </button>
  );
}

export function TakeoffTable({
  walls,
  openings,
  rooms,
  decimals,
  initialCategory = 'all',
  hideCategoryTabs = false,
  onJumpToPage,
  onUpdateWall,
  onUpdateOpening,
  onUpdateRoom,
  onDeleteItem,
  onOpenAddModal,
}: TakeoffTableProps) {
  const [category, setCategory] = useState<TableFilterCategory>(initialCategory);
  const [sideFilter, setSideFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const effectiveCategory = hideCategoryTabs ? initialCategory : category;

  const allRows = useMemo<UnifiedRow[]>(() => {
    const wallRows: UnifiedRow[] = walls.map((w) => ({
      rowKey: `wall-${w.id}`,
      entityKind: 'wall',
      entityId: w.id,
      categoryLabel: w.category === 'external' ? 'Ext. Wall' : 'Int. Wall',
      categoryFilter: w.category === 'external' ? 'external-walls' : 'internal-walls',
      side: w.side,
      itemName: w.name,
      specSub: w.isGable && w.peakHeightFt
        ? `${w.assemblyType} · gable peak ${w.peakHeightFt.toFixed(decimals)} ft`
        : w.assemblyType,
      lengthOrWidthFt: w.grossLengthFt,
      heightFt: w.heightFt,
      qty: 1,
      deductedFt: w.deductedWidthFt,
      netLengthFt: w.netLengthFt,
      areaSqFt: w.netAreaSqFt,
      originalNotation: w.originalDim,
      sheetRef: w.sheetRef,
      pageNumber: w.pageNumber,
      howMeasured: w.attachedOpenings.length > 0
        ? `${w.howMeasured} Deductions: ${w.deductionBreakdown}.`
        : w.howMeasured,
    }));

    const openingRows: UnifiedRow[] = openings.map((o) => ({
      rowKey: `op-${o.id}`,
      entityKind: 'opening',
      entityId: o.id,
      categoryLabel: o.kind === 'window' ? 'Window' : 'Door',
      categoryFilter: o.kind === 'window' ? 'windows' : 'doors',
      side: o.locationSide,
      itemName: `${o.tag} — ${o.kind === 'window' ? 'Window' : 'Door'}`,
      specSub: o.sillHeightFt != null && o.kind === 'window'
        ? `${o.subtype} · sill ${o.sillHeightFt.toFixed(decimals)} ft`
        : o.subtype,
      lengthOrWidthFt: o.widthFt,
      heightFt: o.heightFt,
      qty: o.qty,
      deductedFt: null,
      netLengthFt: null,
      areaSqFt: +(o.widthFt * o.heightFt * o.qty).toFixed(decimals),
      originalNotation: o.originalSpec,
      sheetRef: o.sheetRef,
      pageNumber: o.pageNumber,
      howMeasured: o.notes ? `${o.howMeasured} ${o.notes}` : o.howMeasured,
    }));

    const roomRows: UnifiedRow[] = rooms.map((r) => ({
      rowKey: `rm-${r.id}`,
      entityKind: 'room',
      entityId: r.id,
      categoryLabel: 'Room',
      categoryFilter: 'rooms',
      side: 'Interior',
      itemName: r.name,
      specSub: r.dimensionsLabel,
      lengthOrWidthFt: null,
      heightFt: null,
      qty: 1,
      deductedFt: null,
      netLengthFt: null,
      areaSqFt: r.areaSqFt,
      originalNotation: `${r.areaSqM.toFixed(2)} m²`,
      sheetRef: r.sheetRef,
      pageNumber: r.pageNumber,
      howMeasured: r.howMeasured,
    }));

    return [...wallRows, ...openingRows, ...roomRows];
  }, [walls, openings, rooms, decimals]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (effectiveCategory !== 'all' && row.categoryFilter !== effectiveCategory) return false;
      if (sideFilter !== 'all' && row.side !== sideFilter) return false;
      if (!q) return true;
      return (
        row.itemName.toLowerCase().includes(q) ||
        row.categoryLabel.toLowerCase().includes(q) ||
        row.specSub.toLowerCase().includes(q) ||
        row.side.toLowerCase().includes(q) ||
        row.sheetRef.toLowerCase().includes(q) ||
        row.howMeasured.toLowerCase().includes(q)
      );
    });
  }, [allRows, effectiveCategory, sideFilter, query]);

  const counts = useMemo(() => ({
    all: allRows.length,
    'external-walls': walls.filter((w) => w.category === 'external').length,
    'internal-walls': walls.filter((w) => w.category === 'internal').length,
    windows: openings.filter((o) => o.kind === 'window').length,
    doors: openings.filter((o) => o.kind === 'door').length,
    rooms: rooms.length,
  }), [allRows.length, walls, openings, rooms.length]);

  const tabs: { id: TableFilterCategory; label: string }[] = [
    { id: 'all', label: `All (${counts.all})` },
    { id: 'external-walls', label: `Ext. Walls (${counts['external-walls']})` },
    { id: 'internal-walls', label: `Int. Walls (${counts['internal-walls']})` },
    { id: 'windows', label: `Windows (${counts.windows})` },
    { id: 'doors', label: `Doors (${counts.doors})` },
    { id: 'rooms', label: `Rooms (${counts.rooms})` },
  ];

  const fmt = (n: number) => n.toFixed(decimals);

  return (
    <div className="bg-white border border-[#DDE3EA] rounded-md overflow-hidden">
      {/* Filter & Search Toolbar */}
      <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 no-print">
        {!hideCategoryTabs ? (
          <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-md overflow-x-auto max-w-full">
            {tabs.map((tab) => {
              const active = effectiveCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-sm font-semibold text-[#0F172A]">
            {initialCategory === 'windows' ? 'Window schedule' : 'Door & window schedule'}
          </div>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
            aria-label="Filter by building side"
            className="text-xs border border-[#CBD5E1] rounded-md px-2.5 py-1.5 bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          >
            <option value="all">All sides</option>
            <option value="Front (South)">Front (South)</option>
            <option value="Rear (North)">Rear (North)</option>
            <option value="Side 1 (East)">Side 1 (East)</option>
            <option value="Side 2 (West)">Side 2 (West)</option>
            <option value="Interior">Interior</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search items, tags, sheets…"
              className="text-xs border border-[#CBD5E1] rounded-md pl-8 pr-3 py-1.5 w-48 sm:w-56 bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
            />
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add item
          </button>
        </div>
      </div>

      {/* Main Decimal-Feet Takeoff Data Grid */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[1040px]">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#CBD5E1] text-[11px] font-semibold text-[#475569]">
              <th className="py-2.5 pl-4 pr-3 w-[88px]">Type</th>
              <th className="py-2.5 px-3 w-[112px]">Side</th>
              <th className="py-2.5 px-3 w-[220px]">Element</th>
              <th className="py-2.5 px-3 text-right w-[108px]">Gross len / W (ft)</th>
              <th className="py-2.5 px-3 text-right w-[90px]">Height (ft)</th>
              <th className="py-2.5 px-3 text-right w-[56px]">Qty</th>
              <th className="py-2.5 px-3 text-right w-[92px]">Deduct (ft)</th>
              <th className="py-2.5 px-3 text-right w-[100px]">Net len (ft)</th>
              <th className="py-2.5 px-3 text-right w-[100px]">Area (sq ft)</th>
              <th className="py-2.5 px-3 w-[145px]">Drawing spec</th>
              <th className="py-2.5 px-3 min-w-[260px]">How measured & sheet reference</th>
              <th className="py-2.5 pl-2 pr-4 text-center w-[48px] no-print"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={12} className="py-10 text-center text-[#64748B]">
                  No takeoff rows match the current filter.
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => (
                <tr key={row.rowKey} className="hover:bg-[#F8FAFC] align-top transition-colors">
                  <td className="py-2.5 pl-4 pr-3 text-[#334155] font-medium whitespace-nowrap">
                    {row.categoryLabel}
                  </td>
                  <td className="py-2.5 px-3 text-[#475569] whitespace-nowrap">{row.side}</td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-[#0F172A] leading-snug">{row.itemName}</div>
                    <div className="text-[11px] text-[#64748B] leading-snug mt-0.5">{row.specSub}</div>
                  </td>

                  {/* Editable Gross Length / Width */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {row.lengthOrWidthFt != null ? (
                      <div>
                        <EditableNumberCell
                          value={row.lengthOrWidthFt}
                          decimals={decimals}
                          className="text-[#0F172A] font-medium"
                          onCommit={(val) => {
                            if (row.entityKind === 'wall') {
                              onUpdateWall(row.entityId, 'grossLengthFt', val);
                            } else if (row.entityKind === 'opening') {
                              onUpdateOpening(row.entityId, 'widthFt', val);
                            }
                          }}
                        />
                        <div className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                          {ftToFeetInches(row.lengthOrWidthFt)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#94A3B8]">—</span>
                    )}
                  </td>

                  {/* Editable Height */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {row.heightFt != null ? (
                      <div>
                        <EditableNumberCell
                          value={row.heightFt}
                          decimals={decimals}
                          className="text-[#0F172A]"
                          onCommit={(val) => {
                            if (row.entityKind === 'wall') {
                              onUpdateWall(row.entityId, 'heightFt', val);
                            } else if (row.entityKind === 'opening') {
                              onUpdateOpening(row.entityId, 'heightFt', val);
                            }
                          }}
                        />
                        <div className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                          {ftToFeetInches(row.heightFt)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#94A3B8]">—</span>
                    )}
                  </td>

                  {/* Quantity */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {row.entityKind === 'opening' && row.qty != null ? (
                      <EditableNumberCell
                        value={row.qty}
                        decimals={decimals}
                        isInteger
                        className="text-[#0F172A]"
                        onCommit={(val) => onUpdateOpening(row.entityId, 'qty', val)}
                      />
                    ) : (
                      <span className="font-mono text-[#475569] tabular-nums">{row.qty ?? '—'}</span>
                    )}
                  </td>

                  {/* Opening Deduction */}
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {row.deductedFt != null ? (
                      row.deductedFt > 0 ? (
                        <span className="text-[#B91C1C]">−{fmt(row.deductedFt)}</span>
                      ) : (
                        <span className="text-[#94A3B8]">{fmt(0)}</span>
                      )
                    ) : (
                      <span className="text-[#94A3B8]">—</span>
                    )}
                  </td>

                  {/* Net Solid Wall Length */}
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {row.netLengthFt != null ? (
                      <span className="font-semibold text-[#1D4ED8]">{fmt(row.netLengthFt)}</span>
                    ) : (
                      <span className="text-[#94A3B8]">—</span>
                    )}
                  </td>

                  {/* Area (sq ft) */}
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    {row.entityKind === 'room' ? (
                      <EditableNumberCell
                        value={row.areaSqFt}
                        decimals={decimals}
                        className="font-medium text-[#0F172A]"
                        onCommit={(val) => onUpdateRoom(row.entityId, 'areaSqFt', val)}
                      />
                    ) : (
                      <span className="font-mono text-[#0F172A] tabular-nums">{fmt(row.areaSqFt)}</span>
                    )}
                  </td>

                  {/* Original Drawing Notation */}
                  <td className="py-2.5 px-3 font-mono text-[11px] text-[#475569] leading-snug">
                    {row.originalNotation}
                  </td>

                  {/* Distinct How Measured / Provenance Column */}
                  <td className="py-2.5 px-3 text-[11px] text-[#334155] leading-relaxed">
                    <span>{row.howMeasured}</span>{' '}
                    <button
                      type="button"
                      onClick={() => onJumpToPage(row.pageNumber)}
                      className="inline-flex items-center gap-0.5 font-mono text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer ml-1 no-print"
                      title={`View sheet ${row.sheetRef} (Page ${row.pageNumber})`}
                    >
                      <FileText className="w-3 h-3" />
                      {row.sheetRef}
                    </button>
                    <span className="hidden print:inline font-mono text-[#475569] ml-1">
                      [{row.sheetRef}]
                    </span>
                  </td>

                  <td className="py-2.5 pl-2 pr-4 text-center no-print">
                    <button
                      type="button"
                      onClick={() => onDeleteItem(row.entityKind, row.entityId)}
                      className="p-1 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded transition-colors cursor-pointer"
                      aria-label={`Delete ${row.itemName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle Footer Summary */}
      <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
        <span>
          Showing {filteredRows.length} of {allRows.length} takeoff entries · All dimensions expressed in decimal feet (e.g., 10&apos;-6&quot; = 10.50 ft).
        </span>
        <span className="no-print">Click any blue-hover number to adjust and recalculate live totals.</span>
      </div>
    </div>
  );
}
