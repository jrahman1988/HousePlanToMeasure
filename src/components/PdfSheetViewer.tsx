import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw, FileWarning } from 'lucide-react';
import type { DrawingSheet } from '../types/takeoff.ts';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfSheetViewerProps {
  pdfUrl: string | null;
  fileName: string;
  drawings: DrawingSheet[];
  activePage: number;
  onPageChange: (page: number) => void;
  compact?: boolean;
}

export function PdfSheetViewer({
  pdfUrl,
  fileName,
  drawings,
  activePage,
  onPageChange,
  compact = false,
}: PdfSheetViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(compact ? 0.9 : 1.15);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pdfUrl) {
      setPdfDoc(null);
      setNumPages(0);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoadingDoc(true);
    setError(null);

    const loadingTask = pdfjsLib.getDocument({ url: pdfUrl });
    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          return;
        }
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoadingDoc(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load PDF preview.');
        setLoadingDoc(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy().catch(() => {});
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    const clampedPage = Math.max(1, Math.min(activePage, pdfDoc.numPages));
    let cancelled = false;
    setRenderingPage(true);

    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
      } catch {
        // Ignore cancellation errors
      }
    }

    pdfDoc
      .getPage(clampedPage)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTaskRef.current = task;
        return task.promise;
      })
      .then(() => {
        if (!cancelled) setRenderingPage(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err && typeof err === 'object' && 'name' in err && err.name === 'RenderingCancelledException') {
          return;
        }
        setRenderingPage(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, activePage, zoom]);

  const activeSheet = drawings.find((d) => d.pageNumber === activePage);
  const clampedActive = numPages > 0 ? Math.max(1, Math.min(activePage, numPages)) : activePage;

  if (!pdfUrl) {
    return (
      <div className="bg-white border border-[#DDE3EA] rounded-md p-10 text-center">
        <FileWarning className="w-8 h-8 text-[#94A3B8] mx-auto mb-2" />
        <p className="text-sm font-medium text-[#334155]">No PDF preview loaded</p>
        <p className="text-xs text-[#64748B] mt-1">Upload a construction drawing PDF to inspect individual sheets.</p>
      </div>
    );
  }

  return (
    <div className={`bg-white border border-[#DDE3EA] rounded-md overflow-hidden flex ${compact ? 'flex-col h-[700px]' : 'flex-col lg:flex-row h-[760px]'}`}>
      {/* Sheet Index Sidebar */}
      {!compact && (
        <aside className="w-full lg:w-[270px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] flex flex-col bg-[#F8FAFC] max-h-[200px] lg:max-h-none">
          <div className="px-3.5 py-2.5 border-b border-[#E2E8F0]">
            <div className="text-xs font-semibold text-[#0F172A] truncate" title={fileName}>
              {fileName}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              {numPages || drawings.length} drawing sheets
            </div>
          </div>
          <div className="overflow-y-auto flex-1 divide-y divide-[#E2E8F0]">
            {drawings.map((sheet) => {
              const isSelected = sheet.pageNumber === clampedActive;
              return (
                <button
                  key={`${sheet.sheetNo}-${sheet.pageNumber}`}
                  type="button"
                  onClick={() => onPageChange(sheet.pageNumber)}
                  className={`w-full text-left px-3.5 py-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'hover:bg-white text-[#334155]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold">{sheet.sheetNo}</span>
                    <span className="font-mono text-[10px] text-[#64748B]">p.{sheet.pageNumber}</span>
                  </div>
                  <div className="text-[11px] truncate mt-0.5">{sheet.title}</div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Main Canvas Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#E8EDF2]">
        {/* Toolbar */}
        <div className="px-3 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              disabled={clampedActive <= 1}
              onClick={() => onPageChange(clampedActive - 1)}
              className="p-1.5 rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
              aria-label="Previous sheet"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-xs text-[#0F172A] px-2 tabular-nums whitespace-nowrap">
              {clampedActive} / {numPages || '—'}
            </span>
            <button
              type="button"
              disabled={numPages > 0 && clampedActive >= numPages}
              onClick={() => onPageChange(clampedActive + 1)}
              className="p-1.5 rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
              aria-label="Next sheet"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {activeSheet && (
              <span className="text-xs text-[#475569] truncate ml-2">
                <strong className="font-mono text-[#0F172A]">{activeSheet.sheetNo}</strong> — {activeSheet.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}
              className="p-1.5 rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11px] text-[#334155] w-12 text-center tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(2)))}
              className="p-1.5 rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(compact ? 0.85 : 1.15)}
              className="p-1.5 rounded border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] cursor-pointer"
              aria-label="Reset zoom"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Active Sheet Key Finding Note */}
        {activeSheet && (
          <div className="px-3.5 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] text-[#475569]">
            <span className="font-semibold text-[#334155]">Sheet takeaway: </span>
            {activeSheet.keyFindings}
          </div>
        )}

        {/* PDF Canvas Scroll Viewport */}
        <div className="flex-1 overflow-auto p-4 flex items-start justify-center relative">
          {loadingDoc && (
            <div className="bg-white border border-[#DDE3EA] rounded px-5 py-4 text-xs text-[#475569] mt-16">
              Loading construction drawing PDF…
            </div>
          )}
          {error && (
            <div className="bg-white border border-[#FECACA] text-[#991B1B] rounded px-5 py-4 text-xs mt-16 max-w-md">
              {error}
            </div>
          )}
          {!loadingDoc && !error && (
            <div className={`relative bg-white shadow-sm border border-[#CBD5E1] transition-opacity ${renderingPage ? 'opacity-65' : 'opacity-100'}`}>
              <canvas ref={canvasRef} className="block" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
