import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileUp,
  Printer,
  FileSpreadsheet,
  PanelRight,
  RotateCcw,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { SAMPLE_PROJECT } from './data/sampleProject.ts';
import { computeTakeoff, SQFT_TO_SQM } from './lib/units.ts';
import { exportProjectToExcel } from './lib/exportExcel.ts';
import type { OpeningItem, RoomItem, TakeoffProject, WallItem } from './types/takeoff.ts';
import { SummaryHeader } from './components/SummaryHeader.tsx';
import { TakeoffTable } from './components/TakeoffTable.tsx';
import { WallElevationDiagrams } from './components/WallElevationDiagrams.tsx';
import { PdfSheetViewer } from './components/PdfSheetViewer.tsx';
import { AddItemModal } from './components/AddItemModal.tsx';

type ViewTab = 'takeoff' | 'walls' | 'openings' | 'drawings';

export default function App() {
  const [baseProject, setBaseProject] = useState<TakeoffProject>(SAMPLE_PROJECT);
  const [project, setProject] = useState<TakeoffProject>(SAMPLE_PROJECT);
  const [activeTab, setActiveTab] = useState<ViewTab>('takeoff');
  const [decimals, setDecimals] = useState<2 | 3>(2);
  const [showSplitPdf, setShowSplitPdf] = useState(false);
  const [activePage, setActivePage] = useState(9); // Default to Sheet A100 Main Floor Plan
  const [showAddModal, setShowAddModal] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const blobUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  const { walls: computedWalls, summary } = useMemo(() => computeTakeoff(project), [project]);

  const handleJumpToPage = (pageNumber: number) => {
    setActivePage(pageNumber);
    if (activeTab !== 'drawings') {
      setShowSplitPdf(true);
    }
  };

  const handlePdfUpload = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Please choose a valid PDF construction drawing file (.pdf).');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setStatusMessage(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error || 'Failed to analyze uploaded PDF.');
      }

      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(file);
      blobUrlRef.current = objectUrl;

      const loaded: TakeoffProject = {
        ...payload,
        projectInfo: {
          ...payload.projectInfo,
          pdfUrl: objectUrl,
        },
      };

      setBaseProject(loaded);
      setProject(loaded);
      const floorPlanSheet = loaded.drawings.find((d) => d.category === 'Floor Plan');
      setActivePage(floorPlanSheet?.pageNumber ?? 1);
      setActiveTab('takeoff');
      setStatusMessage(
        `Analyzed "${file.name}" (${loaded.drawings.length} sheets, ${loaded.walls.length} walls, ${loaded.openings.length} openings).`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to analyze drawing PDF.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleUpdateWall = (id: string, field: 'grossLengthFt' | 'heightFt' | 'peakHeightFt', value: number) => {
    setProject((prev) => ({
      ...prev,
      walls: prev.walls.map((w) => (w.id === id ? { ...w, [field]: value } : w)),
    }));
  };

  const handleUpdateOpening = (id: string, field: 'widthFt' | 'heightFt' | 'qty', value: number) => {
    setProject((prev) => ({
      ...prev,
      openings: prev.openings.map((o) => (o.id === id ? { ...o, [field]: value } : o)),
    }));
  };

  const handleUpdateRoom = (id: string, field: 'areaSqFt', value: number) => {
    setProject((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) =>
        r.id === id ? { ...r, [field]: value, areaSqM: +(value * SQFT_TO_SQM).toFixed(2) } : r
      ),
    }));
  };

  const handleDeleteItem = (kind: 'wall' | 'opening' | 'room', id: string) => {
    setProject((prev) => {
      if (kind === 'wall') {
        return {
          ...prev,
          walls: prev.walls.filter((w) => w.id !== id),
          openings: prev.openings.filter((o) => o.hostWallId !== id),
        };
      }
      if (kind === 'opening') {
        return { ...prev, openings: prev.openings.filter((o) => o.id !== id) };
      }
      return { ...prev, rooms: prev.rooms.filter((r) => r.id !== id) };
    });
  };

  const handleAddWall = (wall: WallItem) => {
    setProject((prev) => ({ ...prev, walls: [...prev.walls, wall] }));
  };

  const handleAddOpening = (opening: OpeningItem) => {
    setProject((prev) => ({ ...prev, openings: [...prev.openings, opening] }));
  };

  const handleAddRoom = (room: RoomItem) => {
    setProject((prev) => ({ ...prev, rooms: [...prev.rooms, room] }));
  };

  const handleReset = () => {
    setProject(baseProject);
    setStatusMessage('Restored extracted dimensions for the active drawing.');
  };

  const handleExportExcel = () => {
    exportProjectToExcel(project, computedWalls, summary, decimals);
  };

  const handlePrint = () => {
    window.print();
  };

  const navItems: { id: ViewTab; label: string }[] = [
    { id: 'takeoff', label: 'Takeoff' },
    { id: 'walls', label: 'Walls' },
    { id: 'openings', label: 'Openings' },
    { id: 'drawings', label: 'Drawings' },
  ];

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F4F6F8] text-[#0F172A]"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragging) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        handlePdfUpload(file);
      }}
    >
      {/* Hidden PDF File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => handlePdfUpload(e.target.files?.[0])}
      />

      {/* Drag & Drop PDF Overlay */}
      {dragging && (
        <div className="fixed inset-0 z-50 bg-[#1D4ED8]/10 border-4 border-dashed border-[#1D4ED8] flex items-center justify-center pointer-events-none">
          <div className="bg-white border border-[#DDE3EA] rounded-md px-8 py-6 text-center shadow-lg">
            <FileUp className="w-8 h-8 text-[#1D4ED8] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#0F172A]">Drop construction drawing PDF to analyze</p>
            <p className="text-xs text-[#64748B] mt-1">Extracts walls, openings, net lengths, and room areas in decimal feet</p>
          </div>
        </div>
      )}

      {/* Top Bar Contract: [Brand wordmark] — [4 nav links] — [1 primary action] */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#DDE3EA] px-6 flex items-center justify-between gap-8 no-print">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('takeoff');
          }}
          className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
        >
          Takeoff Studio
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#1D4ED8] text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing…
              </>
            ) : (
              <>
                <FileUp className="w-3.5 h-3.5" />
                Upload PDF
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Tabs */}
      <div className="md:hidden bg-white border-b border-[#DDE3EA] px-4 py-2 flex items-center gap-2 overflow-x-auto no-print">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id ? 'bg-[#EFF6FF] text-[#1D4ED8]' : 'text-[#475569]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content Container */}
      <main id="top" className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 py-5 space-y-4 print-container">
        {/* Print-Only Formal Header */}
        <div className="hidden print-only mb-4 pb-3 border-b-2 border-[#0F172A]">
          <div className="flex items-baseline justify-between">
            <div>
              <h1 className="text-lg font-bold text-[#0F172A]">{project.projectInfo.title}</h1>
              <p className="text-xs text-[#475569]">{project.projectInfo.subtitle}</p>
            </div>
            <div className="text-right font-mono text-[10px] text-[#334155]">
              <div>File: {project.projectInfo.fileName}</div>
              <div>Date: {project.projectInfo.analysisDate} · Decimal Feet ({decimals}dp)</div>
            </div>
          </div>
        </div>

        {/* Workspace Header & Action Toolbar */}
        <div className="flex flex-wrap items-end justify-between gap-4 no-print">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] truncate">
              {project.projectInfo.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
              <span className="font-mono text-[#334155] truncate max-w-[340px]" title={project.projectInfo.fileName}>
                {project.projectInfo.fileName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{project.projectInfo.pageCount} sheets</span>
              <span aria-hidden="true">·</span>
              <span>{project.projectInfo.storeys}</span>
              <span aria-hidden="true">·</span>
              <span>{project.projectInfo.unitSystem}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Decimal Precision Toggle */}
            <div className="inline-flex items-center p-0.5 bg-[#E2E8F0] rounded-md text-xs" role="group" aria-label="Decimal precision">
              <button
                type="button"
                onClick={() => setDecimals(2)}
                className={`px-2.5 py-1 rounded font-mono text-[11px] font-medium cursor-pointer transition-colors ${
                  decimals === 2 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                0.00 ft
              </button>
              <button
                type="button"
                onClick={() => setDecimals(3)}
                className={`px-2.5 py-1 rounded font-mono text-[11px] font-medium cursor-pointer transition-colors ${
                  decimals === 3 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                0.000 ft
              </button>
            </div>

            {activeTab !== 'drawings' && (
              <button
                type="button"
                onClick={() => setShowSplitPdf((s) => !s)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showSplitPdf
                    ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                    : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <PanelRight className="w-3.5 h-3.5" />
                {showSplitPdf ? 'Hide PDF' : 'Split PDF'}
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              title="Reset inline edits back to extracted drawing values"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-[#CBD5E1] text-[#0F172A] hover:bg-[#F8FAFC] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print report
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-[#0F172A] text-white hover:bg-[#1E293B] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel
            </button>
          </div>
        </div>

        {/* Upload Status / Progress / Error Banners */}
        {uploading && (
          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-md px-4 py-3 flex items-center gap-3 text-xs text-[#1E3A8A] no-print">
            <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#1D4ED8]" />
            <div>
              <span className="font-semibold">Analyzing construction drawing PDF…</span> Inspecting floor plans, door & window schedules, elevations, and sections to calculate net wall lengths in decimal feet. Large multi-sheet PDFs typically take 20–45 seconds.
            </div>
          </div>
        )}

        {uploadError && (
          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-md px-4 py-3 flex items-start gap-2.5 text-xs text-[#991B1B] no-print">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="flex-1">{uploadError}</div>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="text-[#991B1B] hover:underline font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {statusMessage && !uploading && (
          <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-md px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-[#166534] no-print">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-[#166534] hover:underline font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Significant Dimensions Summary Strip (ALWAYS visible at top of workspace window!) */}
        <SummaryHeader
          summary={summary}
          rooms={project.rooms}
          decimals={decimals}
          grossFootprintSqM={project.projectInfo.grossFootprintSqM}
          onJumpToPage={handleJumpToPage}
        />

        {/* Active View Content (with optional Split PDF Viewer) */}
        <div className={showSplitPdf && activeTab !== 'drawings' ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_480px] gap-4 items-start' : ''}>
          <div className="min-w-0">
            {activeTab === 'takeoff' && (
              <TakeoffTable
                key="tab-takeoff"
                walls={computedWalls}
                openings={project.openings}
                rooms={project.rooms}
                decimals={decimals}
                onJumpToPage={handleJumpToPage}
                onUpdateWall={handleUpdateWall}
                onUpdateOpening={handleUpdateOpening}
                onUpdateRoom={handleUpdateRoom}
                onDeleteItem={handleDeleteItem}
                onOpenAddModal={() => setShowAddModal(true)}
              />
            )}

            {activeTab === 'walls' && (
              <WallElevationDiagrams
                walls={computedWalls}
                decimals={decimals}
                onJumpToPage={handleJumpToPage}
              />
            )}

            {activeTab === 'openings' && (
              <TakeoffTable
                key="tab-openings"
                walls={computedWalls}
                openings={project.openings}
                rooms={project.rooms}
                decimals={decimals}
                initialCategory="windows"
                onJumpToPage={handleJumpToPage}
                onUpdateWall={handleUpdateWall}
                onUpdateOpening={handleUpdateOpening}
                onUpdateRoom={handleUpdateRoom}
                onDeleteItem={handleDeleteItem}
                onOpenAddModal={() => setShowAddModal(true)}
              />
            )}

            {activeTab === 'drawings' && (
              <PdfSheetViewer
                pdfUrl={project.projectInfo.pdfUrl}
                fileName={project.projectInfo.fileName}
                drawings={project.drawings}
                activePage={activePage}
                onPageChange={setActivePage}
              />
            )}
          </div>

          {showSplitPdf && activeTab !== 'drawings' && (
            <div className="xl:sticky xl:top-[72px] no-print">
              <PdfSheetViewer
                pdfUrl={project.projectInfo.pdfUrl}
                fileName={project.projectInfo.fileName}
                drawings={project.drawings}
                activePage={activePage}
                onPageChange={setActivePage}
                compact
              />
            </div>
          )}
        </div>

        {/* Basis & Disclaimer Note */}
        <footer className="pt-1 pb-4 text-[11px] text-[#64748B] leading-relaxed">
          <span className="font-semibold text-[#475569]">Measurement note: </span>
          {project.projectInfo.disclaimer}
        </footer>
      </main>

      {showAddModal && (
        <AddItemModal
          walls={project.walls}
          onClose={() => setShowAddModal(false)}
          onAddWall={handleAddWall}
          onAddOpening={handleAddOpening}
          onAddRoom={handleAddRoom}
        />
      )}
    </div>
  );
}
