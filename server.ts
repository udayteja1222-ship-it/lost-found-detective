import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/server/firebaseAdmin.ts';
import {
  analyzeItemWithDetectiveAgents,
  evaluateVerificationAnswers,
  runMultiAgentMatchCoordinator,
  type CampusLocationRef,
  type MatchCandidateInput,
} from './src/server/geminiEngine.ts';

dotenv.config();

const app = express();
const PORT = 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(express.json({ limit: '6mb' }));

// Static serving for uploaded item photos with nosniff
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);

// Multer setup in memory so we can inspect magic bytes before writing to disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

function detectImageType(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  res.json({
    ok: true,
    aiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
  });
});

app.post('/api/upload', requireAuth, upload.single('image'), (req: AuthRequest, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: 'No image file uploaded.' });
      return;
    }

    const detected = detectImageType(req.file.buffer);
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported file format. Please upload a valid JPEG, PNG, or WebP image (max 4MB).',
      });
      return;
    }

    const filename = `${crypto.randomUUID()}${detected.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(targetPath, req.file.buffer);
    res.json({
      imageUrl: `/uploads/${filename}`,
      mimeType: detected.mime,
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to store uploaded image.' });
  }
});

app.post('/api/ai/analyze-item', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const itemName = typeof body.itemName === 'string' ? body.itemName.trim().slice(0, 120) : '';
    const category = typeof body.category === 'string' ? body.category.trim().slice(0, 60) : '';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 1500) : '';

    if (!itemName || !category || !description) {
      res.status(400).json({ error: 'itemName, category, and description are required.' });
      return;
    }

    const result = await analyzeItemWithDetectiveAgents({
      itemName,
      category,
      description,
      visibleCharacteristics:
        typeof body.visibleCharacteristics === 'string'
          ? body.visibleCharacteristics.slice(0, 600)
          : undefined,
      imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl.slice(0, 500) : undefined,
      imageBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
      imageMimeType: typeof body.imageMimeType === 'string' ? body.imageMimeType : undefined,
    });

    res.json(result);
  } catch (error) {
    console.error('Analyze item endpoint error:', error);
    res.status(500).json({ error: 'AI analysis request failed.' });
  }
});

app.post('/api/ai/match', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as {
      source?: MatchCandidateInput;
      sourceType?: 'lost' | 'found';
      candidates?: MatchCandidateInput[];
      locations?: CampusLocationRef[];
    };

    if (!body.source || !body.sourceType || !Array.isArray(body.candidates)) {
      res.status(400).json({ error: 'source, sourceType, and candidates array are required.' });
      return;
    }

    const matches = await runMultiAgentMatchCoordinator(
      body.source,
      body.sourceType,
      body.candidates.slice(0, 25),
      Array.isArray(body.locations) ? body.locations.slice(0, 50) : [],
    );

    res.json({ matches });
  } catch (error) {
    console.error('Match endpoint error:', error);
    res.status(500).json({ error: 'Multi-agent matching failed.' });
  }
});

app.post('/api/ai/verify-answers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as {
      itemName?: string;
      category?: string;
      privateDetails?: string;
      visibleCharacteristics?: string;
      questions?: string[];
      answers?: string[];
    };

    if (!body.itemName || !Array.isArray(body.questions) || !Array.isArray(body.answers)) {
      res.status(400).json({ error: 'itemName, questions, and answers are required.' });
      return;
    }

    const result = await evaluateVerificationAnswers({
      itemName: String(body.itemName).slice(0, 120),
      category: String(body.category || 'Other').slice(0, 60),
      privateDetails: String(body.privateDetails || '').slice(0, 1500),
      visibleCharacteristics: String(body.visibleCharacteristics || '').slice(0, 600),
      questions: body.questions.slice(0, 5).map((q) => String(q).slice(0, 240)),
      answers: body.answers.slice(0, 5).map((a) => String(a).slice(0, 400)),
    });

    res.json(result);
  } catch (error) {
    console.error('Verify answers endpoint error:', error);
    res.status(500).json({ error: 'Verification evaluation failed.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`The Lost & Found Detective server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
