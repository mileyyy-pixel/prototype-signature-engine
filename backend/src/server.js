const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const crypto = require('crypto');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const SignatureAudit = require('./models/SignatureAudit');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

const pdfDir = path.join(__dirname, '..', 'pdfs');
const signedDir = path.join(__dirname, '..', 'signed');

fs.mkdirSync(pdfDir, { recursive: true });
fs.mkdirSync(signedDir, { recursive: true });

app.use(
  cors({
    origin: CLIENT_ORIGIN.split(',').map((o) => o.trim()),
    credentials: false
  })
);
app.use(express.json({ limit: '15mb' }));
app.use('/pdfs', express.static(pdfDir));
app.use('/signed', express.static(signedDir));

const hashBuffer = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const normalizedBoxToPdfCoords = (coords, pageWidth, pageHeight) => {
  const width = (coords.widthRatio || 0) * pageWidth;
  const height = (coords.heightRatio || 0) * pageHeight;
  const x = (coords.xRatio || 0) * pageWidth;
  const yFromTop = (coords.yRatio || 0) * pageHeight;
  // PDF origin is bottom-left, browser overlay origin is top-left
  const y = pageHeight - yFromTop - height;
  return { x, y, width, height };
};

const fitImageWithinBox = (image, boxWidth, boxHeight) => {
  const scale = Math.min(boxWidth / image.width, boxHeight / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const offsetX = (boxWidth - width) / 2;
  const offsetY = (boxHeight - height) / 2;
  return { width, height, offsetX, offsetY };
};

const parseDataUrl = (dataUrl) => {
  const base64 = dataUrl.split(',')[1];
  if (!base64) throw new Error('Invalid signature payload');
  return Buffer.from(base64, 'base64');
};

const ensureSamplePdf = async () => {
  const samplePath = path.join(pdfDir, 'sample.pdf');
  if (fs.existsSync(samplePath)) return samplePath;

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 in points (72 DPI)
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { height } = page.getSize();

  page.drawText('BoloForms Signature Prototype', {
    x: 60,
    y: height - 80,
    size: 20,
    font
  });

  const body =
    'This sample PDF is generated on the fly for the prototype. Drag a signature field to any paragraph and the backend will burn the drawn signature exactly at that location, preserving aspect ratio and coordinate fidelity.';

  page.drawText(body, {
    x: 60,
    y: height - 120,
    size: 12,
    font,
    lineHeight: 16,
    maxWidth: 480
  });

  const bytes = await pdfDoc.save();
  fs.writeFileSync(samplePath, bytes);
  return samplePath;
};

const connectMongo = async () => {
  if (!process.env.MONGO_URI) {
    console.warn('MONGO_URI not provided; audit logs will not persist.');
    return;
  }
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');
  } catch (err) {
    console.error('Failed to connect to MongoDB', err.message);
  }
};

app.get('/api/health', (_req, res) =>
  res.json({ ok: true, connected: mongoose.connection.readyState === 1 })
);

app.get('/api/pdfs/:id', async (req, res) => {
  const { id } = req.params;
  const filePath = path.join(pdfDir, `${id}.pdf`);
  try {
    await ensureSamplePdf();
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'PDF not found' });
    }
    res.sendFile(filePath);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Unable to serve PDF' });
  }
});

app.post('/api/sign-pdf', async (req, res) => {
  const { pdfId, coordinates, signature } = req.body || {};
  if (!pdfId || !coordinates || !signature) {
    return res.status(400).json({ message: 'pdfId, coordinates, and signature are required' });
  }

  const pdfPath = path.join(pdfDir, `${pdfId}.pdf`);
  try {
    await ensureSamplePdf();
    if (!fs.existsSync(pdfPath)) {
      return res.status(404).json({ message: 'PDF not found' });
    }

    const originalBytes = fs.readFileSync(pdfPath);
    const originalHash = hashBuffer(originalBytes);

    const pdfDoc = await PDFDocument.load(originalBytes);
    const pageIndex = coordinates.pageIndex || 0;
    if (pageIndex < 0 || pageIndex >= pdfDoc.getPageCount()) {
      return res.status(400).json({ message: 'Invalid pageIndex' });
    }
    const page = pdfDoc.getPage(pageIndex);
    const pageWidth = page.getWidth();
    const pageHeight = page.getHeight();

    const box = normalizedBoxToPdfCoords(coordinates, pageWidth, pageHeight);

    const imageBytes = parseDataUrl(signature);
    const isPng = signature.startsWith('data:image/png');
    const embedded = isPng ? await pdfDoc.embedPng(imageBytes) : await pdfDoc.embedJpg(imageBytes);

    const fitted = fitImageWithinBox(embedded, box.width, box.height);

    page.drawImage(embedded, {
      x: box.x + fitted.offsetX,
      y: box.y + fitted.offsetY,
      width: fitted.width,
      height: fitted.height
    });

    const signedBytes = await pdfDoc.save();
    const signedHash = hashBuffer(signedBytes);

    const filename = `${pdfId}-signed-${Date.now()}.pdf`;
    const outputPath = path.join(signedDir, filename);
    fs.writeFileSync(outputPath, signedBytes);

    let auditSaved = false;
    if (mongoose.connection.readyState === 1) {
      try {
        await SignatureAudit.create({ pdfId, originalHash, signedHash });
        auditSaved = true;
      } catch (err) {
        console.warn('Audit log not saved:', err.message);
      }
    } else {
      console.warn('Audit log skipped: database not connected');
    }

    res.json({
      url: `${BASE_URL}/signed/${filename}`,
      originalHash,
      signedHash,
      auditSaved,
      pageSize: { width: pageWidth, height: pageHeight },
      coordsUsed: box
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Failed to sign PDF' });
  }
});

(async () => {
  await ensureSamplePdf();
  await connectMongo();
  app.listen(PORT, () => {
    console.log(`Server running on ${BASE_URL}`);
  });
})();

