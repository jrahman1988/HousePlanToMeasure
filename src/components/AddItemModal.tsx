import { useState } from 'react';
import { X } from 'lucide-react';
import type { BuildingSide, OpeningItem, RoomItem, WallItem } from '../types/takeoff.ts';
import { ftToFeetInches, SQFT_TO_SQM } from '../lib/units.ts';

interface AddItemModalProps {
  walls: WallItem[];
  onClose: () => void;
  onAddWall: (wall: WallItem) => void;
  onAddOpening: (opening: OpeningItem) => void;
  onAddRoom: (room: RoomItem) => void;
}

export function AddItemModal({
  walls,
  onClose,
  onAddWall,
  onAddOpening,
  onAddRoom,
}: AddItemModalProps) {
  const [kind, setKind] = useState<'opening' | 'wall' | 'room'>('opening');
  const [name, setName] = useState('');
  const [tag, setTag] = useState('W01');
  const [openingKind, setOpeningKind] = useState<'window' | 'door'>('window');
  const [wallCat, setWallCat] = useState<'external' | 'internal'>('internal');
  const [side, setSide] = useState<BuildingSide>('Front (South)');
  const [hostWallId, setHostWallId] = useState(walls[0]?.id ?? '');
  const [dimA, setDimA] = useState('3.50');
  const [dimB, setDimB] = useState('4.00');
  const [qty, setQty] = useState('1');
  const [sheetRef, setSheetRef] = useState('A100');
  const [howMeasured, setHowMeasured] = useState('Manual estimator entry in decimal feet.');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `manual-${Date.now()}`;
    const numA = Math.max(0.01, Number(dimA) || 0);
    const numB = Math.max(0.01, Number(dimB) || 0);
    const numQty = Math.max(1, Math.round(Number(qty) || 1));

    if (kind === 'opening') {
      const host = walls.find((w) => w.id === hostWallId);
      onAddOpening({
        id,
        tag: tag.trim() || (openingKind === 'window' ? 'WX' : 'DX'),
        kind: openingKind,
        subtype: name.trim() || (openingKind === 'window' ? 'Custom Window' : 'Custom Door'),
        locationSide: host?.side ?? side,
        hostWallId: host?.id ?? walls[0]?.id ?? '',
        widthFt: numA,
        heightFt: numB,
        sillHeightFt: openingKind === 'window' ? 2.5 : 0,
        qty: numQty,
        originalSpec: `${ftToFeetInches(numA)} × ${ftToFeetInches(numB)}`,
        sheetRef: sheetRef.trim() || 'Manual',
        pageNumber: 1,
        howMeasured: howMeasured.trim() || 'Manual estimator entry.',
      });
    } else if (kind === 'wall') {
      onAddWall({
        id,
        name: name.trim() || 'New Partition Wall',
        category: wallCat,
        side: wallCat === 'internal' ? 'Interior' : side,
        assemblyType: wallCat === 'external' ? 'Exterior Wall' : 'Interior Partition',
        grossLengthFt: numA,
        heightFt: numB,
        heightNote: 'Estimator-entered height',
        originalDim: ftToFeetInches(numA),
        sheetRef: sheetRef.trim() || 'Manual',
        pageNumber: 1,
        howMeasured: howMeasured.trim() || 'Manual estimator entry.',
      });
    } else {
      onAddRoom({
        id,
        name: name.trim() || 'Additional Space',
        areaSqFt: numA,
        areaSqM: +(numA * SQFT_TO_SQM).toFixed(2),
        dimensionsLabel: `${numA.toFixed(2)} sq ft manual`,
        sheetRef: sheetRef.trim() || 'Manual',
        pageNumber: 1,
        howMeasured: howMeasured.trim() || 'Manual estimator entry.',
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/40 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-[#DDE3EA] rounded-md w-full max-w-md shadow-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#0F172A]">Add takeoff item</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F5F9] rounded-md">
            {(['opening', 'wall', 'room'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setKind(t)}
                className={`py-1.5 rounded font-medium capitalize cursor-pointer ${
                  kind === t ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {kind === 'opening' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Opening type</span>
                  <select
                    value={openingKind}
                    onChange={(e) => setOpeningKind(e.target.value as 'window' | 'door')}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="window">Window</option>
                    <option value="door">Door</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Tag</span>
                  <input
                    type="text"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono"
                    required
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[#475569] font-medium block mb-1">Host wall (for net deduction)</span>
                <select
                  value={hostWallId}
                  onChange={(e) => setHostWallId(e.target.value)}
                  className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 bg-white"
                >
                  {walls.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.side})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[#475569] font-medium block mb-1">Description / subtype</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Casement triple-glazed"
                  className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5"
                />
              </label>
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Width (ft)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={dimA}
                    onChange={(e) => setDimA(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Height (ft)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={dimB}
                    onChange={(e) => setDimB(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Qty</span>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                    required
                  />
                </label>
              </div>
            </>
          )}

          {kind === 'wall' && (
            <>
              <label className="block">
                <span className="text-[#475569] font-medium block mb-1">Wall name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Utility Closet Partition"
                  className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5"
                  required
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Category</span>
                  <select
                    value={wallCat}
                    onChange={(e) => setWallCat(e.target.value as 'external' | 'internal')}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 bg-white"
                  >
                    <option value="external">External</option>
                    <option value="internal">Internal</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Side</span>
                  <select
                    value={wallCat === 'internal' ? 'Interior' : side}
                    disabled={wallCat === 'internal'}
                    onChange={(e) => setSide(e.target.value as BuildingSide)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 bg-white disabled:bg-[#F1F5F9]"
                  >
                    <option value="Front (South)">Front (South)</option>
                    <option value="Rear (North)">Rear (North)</option>
                    <option value="Side 1 (East)">Side 1 (East)</option>
                    <option value="Side 2 (West)">Side 2 (West)</option>
                    <option value="Interior">Interior</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Gross length (ft)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={dimA}
                    onChange={(e) => setDimA(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-[#475569] font-medium block mb-1">Height (ft)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    value={dimB}
                    onChange={(e) => setDimB(e.target.value)}
                    className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                    required
                  />
                </label>
              </div>
            </>
          )}

          {kind === 'room' && (
            <>
              <label className="block">
                <span className="text-[#475569] font-medium block mb-1">Room name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Pantry / Storage"
                  className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5"
                  required
                />
              </label>
              <label className="block">
                <span className="text-[#475569] font-medium block mb-1">Area (decimal sq ft)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={dimA}
                  onChange={(e) => setDimA(e.target.value)}
                  className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono tabular-nums"
                  required
                />
              </label>
            </>
          )}

          <div className="grid grid-cols-3 gap-3">
            <label className="block col-span-1">
              <span className="text-[#475569] font-medium block mb-1">Sheet ref</span>
              <input
                type="text"
                value={sheetRef}
                onChange={(e) => setSheetRef(e.target.value)}
                className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block col-span-2">
              <span className="text-[#475569] font-medium block mb-1">How measured</span>
              <input
                type="text"
                value={howMeasured}
                onChange={(e) => setHowMeasured(e.target.value)}
                className="w-full border border-[#CBD5E1] rounded px-2.5 py-1.5"
              />
            </label>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] rounded cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded cursor-pointer"
            >
              Add to takeoff
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
