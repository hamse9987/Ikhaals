import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    school: 'Ikhlaas Primary, Intermediate & KG School',
    aiConfigured: !!getGeminiClient(),
    mobileMoneyGatewayConfigured: Boolean(process.env.MOBILE_MONEY_PROVIDER_API_URL && process.env.MOBILE_MONEY_PROVIDER_API_KEY),
  });
});

app.post('/api/ai/report-remark', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { studentName, className, averagePercent, subjects, attendanceRate } = req.body as {
      studentName?: string;
      className?: string;
      averagePercent?: number;
      subjects?: Array<{ name: string; score: number; maxScore: number; grade: string }>;
      attendanceRate?: number;
    };

    if (!studentName || typeof averagePercent !== 'number') {
      res.status(400).json({ error: 'studentName and averagePercent are required.' });
      return;
    }

    const subjectSummary = (subjects || [])
      .slice(0, 15)
      .map((s) => `${s.name}: ${s.score}/${s.maxScore} (${s.grade})`)
      .join(', ');

    const prompt = `Write a brief, encouraging, accurate academic report card remark for a student at Ikhlaas Primary, Intermediate & KG School ("Learn more, Grow more.").
Student: ${String(studentName).slice(0, 100)}
Class: ${String(className || 'Student').slice(0, 50)}
Average Score: ${averagePercent.toFixed(1)}%
Attendance Rate: ${typeof attendanceRate === 'number' ? attendanceRate.toFixed(1) + '%' : 'N/A'}
Subject Results: ${subjectSummary || 'General coursework'}

Provide both an English remark (2 sentences max) and an accurate, natural Somali translation (2 sentences max).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            englishRemark: { type: Type.STRING },
            somaliRemark: { type: Type.STRING },
          },
          required: ['englishRemark', 'somaliRemark'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      englishRemark?: string;
      somaliRemark?: string;
    };
    res.json({
      englishRemark: parsed.englishRemark || '',
      somaliRemark: parsed.somaliRemark || '',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate academic remark.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/translate', async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { title, body, targetLanguage } = req.body as {
      title?: string;
      body?: string;
      targetLanguage?: 'so' | 'en';
    };

    if (!body || !targetLanguage) {
      res.status(400).json({ error: 'body and targetLanguage are required.' });
      return;
    }

    const langLabel = targetLanguage === 'so' ? 'Somali' : 'English';
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate this school communication accurately and respectfully into ${langLabel}. Keep names and numbers exact.
Title: ${String(title || '').slice(0, 180)}
Message: ${String(body).slice(0, 2000)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedTitle: { type: Type.STRING },
            translatedBody: { type: Type.STRING },
          },
          required: ['translatedTitle', 'translatedBody'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      translatedTitle?: string;
      translatedBody?: string;
    };
    res.json({
      translatedTitle: parsed.translatedTitle || '',
      translatedBody: parsed.translatedBody || '',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to translate message.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/payments/verify-mobile-money', async (req, res) => {
  try {
    const { provider, reference, amount } = req.body as {
      provider?: string;
      reference?: string;
      amount?: number;
    };

    if (!provider || !reference || typeof amount !== 'number' || amount <= 0) {
      res.status(400).json({ error: 'Valid provider, transaction reference, and amount are required.' });
      return;
    }

    const gatewayUrl = process.env.MOBILE_MONEY_PROVIDER_API_URL;
    const gatewayKey = process.env.MOBILE_MONEY_PROVIDER_API_KEY;

    if (!gatewayUrl || !gatewayKey) {
      res.json({
        verified: false,
        status: 'pending_verification',
        requiresManualApproval: true,
        message: 'Live mobile money API gateway is not connected. Payment remains Pending Verification until the Accountant verifies the transaction SMS/receipt.',
      });
      return;
    }

    const parsedUrl = new URL(gatewayUrl);
    if (parsedUrl.protocol !== 'https:') {
      res.status(500).json({ error: 'Configured mobile money gateway URL must use HTTPS.' });
      return;
    }

    const gatewayRes = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gatewayKey}`,
      },
      body: JSON.stringify({ provider, reference, amount }),
    });

    if (!gatewayRes.ok) {
      res.status(502).json({
        verified: false,
        status: 'pending_verification',
        message: `Mobile money provider verification returned HTTP ${gatewayRes.status}.`,
      });
      return;
    }

    const gatewayData = (await gatewayRes.json()) as { verified?: boolean; transactionId?: string; message?: string };
    res.json({
      verified: gatewayData.verified === true,
      status: gatewayData.verified === true ? 'verified' : 'pending_verification',
      transactionId: gatewayData.transactionId || reference,
      message: gatewayData.message || (gatewayData.verified ? 'Confirmed by provider.' : 'Awaiting provider confirmation.'),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Mobile money verification failed.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ikhlaas SMS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
