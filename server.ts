import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB upload cap
const INLINE_TARGET_BYTES = 10 * 1024 * 1024; // Downsample via Ghostscript if > 10 MB for fast Gemini ingestion

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype === 'application/pdf' || ext === '.pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF construction drawing files (.pdf) are supported.'));
    }
  },
});

const TAKEOFF_JSON_SCHEMA = {
  type: 'object',
  properties: {
    projectInfo: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Project or building title from title block' },
        subtitle: { type: 'string', description: 'Subtitle or drawing set description' },
        projectNumber: { type: 'string' },
        pageCount: { type: 'integer' },
        storeys: { type: 'string' },
        unitSystem: { type: 'string', description: 'e.g., Metric & Imperial (mm / ft-in)' },
        netLivingAreaSqFt: { type: 'number', description: 'Total living floor area in decimal sq ft' },
        netLivingAreaSqM: { type: 'number' },
        grossFootprintSqFt: { type: 'number', description: 'Gross building footprint in decimal sq ft' },
        grossFootprintSqM: { type: 'number' },
        exteriorPerimeterFt: { type: 'number', description: 'Total exterior perimeter in decimal feet' },
        structuralPerimeterFt: { type: 'number' },
        buildingHeightFt: { type: 'number', description: 'Peak ridge height in decimal feet' },
        eavePlateHeightFt: { type: 'number', description: 'Standard eave wall height in decimal feet' },
        disclaimer: { type: 'string' },
      },
      required: [
        'title',
        'pageCount',
        'netLivingAreaSqFt',
        'grossFootprintSqFt',
        'exteriorPerimeterFt',
        'buildingHeightFt',
        'eavePlateHeightFt',
      ],
    },
    drawings: {
      type: 'array',
      description: 'Each architectural/structural/MEP sheet found inside the PDF',
      items: {
        type: 'object',
        properties: {
          sheetNo: { type: 'string' },
          title: { type: 'string' },
          pageNumber: { type: 'integer' },
          category: {
            type: 'string',
            enum: ['Cover', 'Schedule', 'Site', 'Floor Plan', 'Elevation', 'Section', 'Structural', 'Detail', 'MEP'],
          },
          keyFindings: { type: 'string' },
        },
        required: ['sheetNo', 'title', 'pageNumber', 'category', 'keyFindings'],
      },
    },
    rooms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          areaSqFt: { type: 'number' },
          areaSqM: { type: 'number' },
          dimensionsLabel: { type: 'string' },
          sheetRef: { type: 'string' },
          pageNumber: { type: 'integer' },
          howMeasured: { type: 'string', description: 'Explicit explanation of how the area was read or computed' },
        },
        required: ['id', 'name', 'areaSqFt', 'areaSqM', 'dimensionsLabel', 'sheetRef', 'pageNumber', 'howMeasured'],
      },
    },
    walls: {
      type: 'array',
      description: 'Every external wall (one per side) and measurable internal partition wall',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          category: { type: 'string', enum: ['external', 'internal'] },
          side: {
            type: 'string',
            enum: ['Front (South)', 'Rear (North)', 'Side 1 (East)', 'Side 2 (West)', 'Interior'],
          },
          assemblyType: { type: 'string' },
          grossLengthFt: { type: 'number', description: 'Length in decimal feet (e.g. 10\'-6" = 10.5)' },
          heightFt: { type: 'number', description: 'Wall plate/eave height in decimal feet' },
          peakHeightFt: { type: 'number', description: 'Optional ridge peak height for gable walls' },
          isGable: { type: 'boolean' },
          heightNote: { type: 'string' },
          originalDim: { type: 'string', description: 'Original dimension string from drawing (e.g., 7425 mm / 24\'-4 3/8")' },
          sheetRef: { type: 'string' },
          pageNumber: { type: 'integer' },
          howMeasured: { type: 'string', description: 'Clearly explain measurement datum (cladding face vs centerline/grid) and sheet' },
        },
        required: [
          'id',
          'name',
          'category',
          'side',
          'assemblyType',
          'grossLengthFt',
          'heightFt',
          'heightNote',
          'originalDim',
          'sheetRef',
          'pageNumber',
          'howMeasured',
        ],
      },
    },
    openings: {
      type: 'array',
      description: 'All windows and doors linked to their host wall id so openings can be subtracted accurately',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          tag: { type: 'string' },
          kind: { type: 'string', enum: ['window', 'door'] },
          subtype: { type: 'string' },
          locationSide: {
            type: 'string',
            enum: ['Front (South)', 'Rear (North)', 'Side 1 (East)', 'Side 2 (West)', 'Interior'],
          },
          hostWallId: { type: 'string', description: 'Exact id of the parent wall in walls[]' },
          widthFt: { type: 'number', description: 'Opening width in decimal feet' },
          heightFt: { type: 'number', description: 'Opening height in decimal feet' },
          sillHeightFt: { type: 'number' },
          qty: { type: 'integer' },
          originalSpec: { type: 'string', description: 'Original schedule size (mm and ft-in)' },
          sheetRef: { type: 'string' },
          pageNumber: { type: 'integer' },
          howMeasured: { type: 'string', description: 'Schedule reference and host wall placement explanation' },
          notes: { type: 'string' },
        },
        required: [
          'id',
          'tag',
          'kind',
          'subtype',
          'locationSide',
          'hostWallId',
          'widthFt',
          'heightFt',
          'qty',
          'originalSpec',
          'sheetRef',
          'pageNumber',
          'howMeasured',
        ],
      },
    },
  },
  required: ['projectInfo', 'drawings', 'rooms', 'walls', 'openings'],
};

const SYSTEM_INSTRUCTION = `You are a senior architectural quantity surveyor and construction estimator.
Your task is to carefully inspect every drawing sheet in the uploaded construction drawing PDF and extract an accurate dimensional takeoff strictly in decimal feet (for example: 10'-6" = 10.50 ft, 3'-3" = 3.25 ft, 1524 mm = 5.00 ft; conversion: 1 ft = 304.8 mm, 1 m² = 10.7639 sq ft).

Rules for maximum accuracy:
1. Check Cover Sheet, Site Plan, Schedules (Door & Window Schedules), Floor Plans, Elevations, Building Sections, and Structural Plans.
2. Separate External Walls (one clear entry for each side: Front (South), Rear (North), Side 1 (East), Side 2 (West)) from Internal Partition Walls (using centerline or stud-to-stud dimensions shown on plan).
3. Record exact wall lengths AND wall heights (including eave plate height and ridge peak height for gable walls).
4. Record every single window and door occurrence (or grouped per wall placement), matching its hostWallId EXACTLY to the parent wall's id so the client engine can automatically subtract opening widths and areas to produce net wall lengths!
5. Extract every labeled room's area in both sq ft and m².
6. For EVERY item (room, wall, window, door), write a concise, crystal-clear "howMeasured" explanation stating the exact datum/basis (e.g., "Exterior finished cladding face between Grid 1-2", "Stud centerline between Grid A-B", "Rough schedule size from Door Schedule") and exact sheet reference.
7. Never invent fake measurements. If an internal wall height is not explicitly dimensioned, use the standard ceiling/plate height noted in the sections and state that explicitly in heightNote and howMeasured.`;

async function compressPdfIfNeeded(inputBuffer: Buffer): Promise<Buffer> {
  if (inputBuffer.length <= INLINE_TARGET_BYTES) {
    return inputBuffer;
  }

  const tmpId = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `takeoff-in-${tmpId}.pdf`);
  const outPath = path.join(os.tmpdir(), `takeoff-out-${tmpId}.pdf`);

  try {
    await fs.promises.writeFile(inPath, inputBuffer);
    await execFileAsync('gs', [
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      '-dPDFSETTINGS=/ebook',
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${outPath}`,
      inPath,
    ]);
    const compressed = await fs.promises.readFile(outPath);
    return compressed.length > 0 && compressed.length < inputBuffer.length ? compressed : inputBuffer;
  } catch (err) {
    console.warn('PDF compression skipped, using original buffer:', err instanceof Error ? err.message : String(err));
    return inputBuffer;
  } finally {
    await fs.promises.rm(inPath, { force: true }).catch(() => {});
    await fs.promises.rm(outPath, { force: true }).catch(() => {});
  }
}

function isValidPdfHeader(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  return buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API key check failed. Please verify the Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Please retry in a moment or check quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `Could not complete drawing analysis: ${raw}`,
  };
}

async function analyzePdfBuffer(pdfBuffer: Buffer, fileName: string) {
  const preparedBuffer = await compressPdfIfNeeded(pdfBuffer);
  const base64Data = preparedBuffer.toString('base64');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: SYSTEM_INSTRUCTION,
    store: false,
    input: [
      {
        type: 'document',
        mime_type: 'application/pdf',
        data: base64Data,
      },
      {
        type: 'text',
        text: `Analyze this complete construction drawing PDF ("${fileName}"). Inspect every architectural, structural, schedule, elevation, and section sheet inside it. Extract all rooms, external walls (each side), internal partition walls, windows, and doors with exact decimal-feet dimensions, sheet references, and measurement provenance following the JSON schema.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: TAKEOFF_JSON_SCHEMA,
    },
  });

  const jsonText = interaction.output_text?.trim();
  if (!jsonText) {
    throw new Error('The drawing analysis returned an empty response.');
  }

  const parsed = JSON.parse(jsonText);
  return {
    ...parsed,
    projectInfo: {
      ...parsed.projectInfo,
      fileName,
      pdfUrl: null,
      analysisDate: new Date().toISOString().slice(0, 10),
      disclaimer:
        parsed.projectInfo?.disclaimer ||
        'Extracted from uploaded construction drawings. Verify dimensions on-site before fabrication or permitting.',
    },
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/analyze', (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid file upload.' });
        return;
      }
      next();
    });
  }, async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
        });
        return;
      }

      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'Please select a PDF construction drawing file to analyze.' });
        return;
      }

      if (!isValidPdfHeader(req.file.buffer)) {
        res.status(400).json({ error: 'The uploaded file does not appear to be a valid PDF document.' });
        return;
      }

      const safeFileName = path.basename(req.file.originalname || 'drawing.pdf').replace(/[^\w.\- ()]/g, '_');
      const result = await analyzePdfBuffer(req.file.buffer, safeFileName);
      res.json(result);
    } catch (err) {
      const mapped = extractGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Takeoff Studio listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
