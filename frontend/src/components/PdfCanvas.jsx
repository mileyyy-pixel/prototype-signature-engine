import { useMemo, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { Rnd } from 'react-rnd';
import axios from 'axios';
import { useElementSize } from '../hooks/useElementSize';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.js?url';
import FieldPalette, { FIELD_PRESETS } from './FieldPalette';
import SignaturePadModal from './SignaturePadModal';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

const typeColors = {
  text: '#0ea5e9',
  signature: '#22c55e',
  image: '#f97316',
  date: '#a855f7',
  radio: '#ef4444'
};

const displayLabel = {
  text: 'Text',
  signature: 'Signature',
  image: 'Image',
  date: 'Date',
  radio: 'Radio'
};

const makeId = (type) =>
  (crypto.randomUUID ? crypto.randomUUID() : `${type}-${Date.now() + Math.random()}`);

export default function PdfCanvas({ apiBase }) {
  const pdfUrl = `${apiBase}/api/pdfs/sample`;
  const containerRef = useRef(null);
  const size = useElementSize(containerRef);
  const [pageDims, setPageDims] = useState(null);
  const [fields, setFields] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [signedUrl, setSignedUrl] = useState('');
  const [hashes, setHashes] = useState(null);
  const [status, setStatus] = useState('');
  const [presetWidth, setPresetWidth] = useState('auto');

  const renderWidth = useMemo(() => {
    if (presetWidth === 'mobile') return 430;
    if (presetWidth === 'tablet') return 720;
    return size.width || 900;
  }, [presetWidth, size.width]);

  const renderHeight = useMemo(() => {
    if (!pageDims || !renderWidth) return 0;
    return renderWidth * (pageDims.height / pageDims.width);
  }, [renderWidth, pageDims]);

  const addField = (type, preset = FIELD_PRESETS[type]) => {
    if (!renderWidth || !renderHeight) return;
    const defaults = preset || { widthRatio: 0.25, heightRatio: 0.08 };
    const field = {
      id: makeId(type),
      type,
      pageIndex: 0,
      xRatio: 0.35,
      yRatio: 0.25 + fields.length * 0.05,
      widthRatio: defaults.widthRatio,
      heightRatio: defaults.heightRatio
    };
    setFields((prev) => [...prev, field]);
    setSelectedId(field.id);
  };

  const updateField = (id, updates) =>
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));

  const removeField = (id) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleLoad = (page) => {
    const [, , width, height] = page.view;
    setPageDims({ width, height });
  };

  const handleSign = async () => {
    const sigField = fields.find((f) => f.type === 'signature');
    if (!sigField) {
      setStatus('Place a signature field first.');
      return;
    }
    if (!signatureDataUrl) {
      setModalOpen(true);
      setStatus('Add a drawn signature to continue.');
      return;
    }

    setStatus('Sending to backend...');
    try {
      const payload = {
        pdfId: 'sample',
        coordinates: {
          pageIndex: sigField.pageIndex || 0,
          xRatio: sigField.xRatio,
          yRatio: sigField.yRatio,
          widthRatio: sigField.widthRatio,
          heightRatio: sigField.heightRatio
        },
        signature: signatureDataUrl
      };
      const res = await axios.post(`${apiBase}/api/sign-pdf`, payload);
      setSignedUrl(res.data?.url);
      setHashes({
        original: res.data?.originalHash,
        signed: res.data?.signedHash
      });
      setStatus('Signed PDF ready.');
    } catch (err) {
      console.error(err);
      setStatus('Failed to sign PDF. Check backend logs.');
    }
  };

  const renderField = (field) => {
    if (!renderWidth || !renderHeight) return null;
    const widthPx = field.widthRatio * renderWidth;
    const heightPx = field.heightRatio * renderHeight;
    const xPx = field.xRatio * renderWidth;
    const yPx = field.yRatio * renderHeight;
    const color = typeColors[field.type] || '#334155';
    const isSelected = selectedId === field.id;
    return (
      <Rnd
        key={field.id}
        bounds="parent"
        size={{ width: widthPx, height: heightPx }}
        position={{ x: xPx, y: yPx }}
        onDragStop={(e, d) => {
          updateField(field.id, {
            xRatio: d.x / renderWidth,
            yRatio: d.y / renderHeight
          });
        }}
        onResizeStop={(e, dir, ref, delta, position) => {
          const newWidth = parseFloat(ref.style.width);
          const newHeight = parseFloat(ref.style.height);
          updateField(field.id, {
            widthRatio: newWidth / renderWidth,
            heightRatio: newHeight / renderHeight,
            xRatio: position.x / renderWidth,
            yRatio: position.y / renderHeight
          });
        }}
        onClick={() => setSelectedId(field.id)}
        style={{
          border: `2px solid ${color}`,
          backgroundColor: 'rgba(255,255,255,0.65)',
          boxShadow: isSelected ? '0 0 0 2px #0f172a inset' : 'none',
          borderRadius: field.type === 'radio' ? '50%' : '6px',
          padding: '4px',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          fontSize: '12px',
          color: '#0f172a',
          fontWeight: 600,
          cursor: 'move'
        }}
      >
        <div className="field-label">
          {displayLabel[field.type] || field.type}
          <span className="field-coords">
            {field.xRatio.toFixed(2)}, {field.yRatio.toFixed(2)}
          </span>
        </div>
      </Rnd>
    );
  };

  return (
    <div className="editor">
      <div className="editor__controls">
        <div className="control-row">
          <label>Preview size</label>
          <div className="segmented">
            <button
              type="button"
              className={presetWidth === 'auto' ? 'active' : ''}
              onClick={() => setPresetWidth('auto')}
            >
              Desktop
            </button>
            <button
              type="button"
              className={presetWidth === 'tablet' ? 'active' : ''}
              onClick={() => setPresetWidth('tablet')}
            >
              Tablet
            </button>
            <button
              type="button"
              className={presetWidth === 'mobile' ? 'active' : ''}
              onClick={() => setPresetWidth('mobile')}
            >
              Mobile
            </button>
          </div>
        </div>
        <FieldPalette onAdd={addField} />
        <div className="control-row">
          <button className="primary" type="button" onClick={() => setModalOpen(true)}>
            Draw signature
          </button>
          <button className="primary" type="button" onClick={handleSign}>
            Sign &amp; Burn
          </button>
          {selectedId && (
            <button className="ghost" type="button" onClick={() => removeField(selectedId)}>
              Delete selected
            </button>
          )}
        </div>
        {status && <div className="status">{status}</div>}
        {hashes && (
          <div className="hashes">
            <div><strong>Original hash</strong> {hashes.original}</div>
            <div><strong>Signed hash</strong> {hashes.signed}</div>
          </div>
        )}
        {signedUrl && (
          <div className="signed">
            <a href={signedUrl} target="_blank" rel="noreferrer">
              View signed PDF
            </a>
          </div>
        )}
      </div>

      <div className="pdf-wrapper" style={{ width: presetWidth === 'auto' ? '100%' : 'fit-content' }}>
        <div ref={containerRef} className="pdf-stage">
          <Document file={pdfUrl} onLoadError={(e) => setStatus(e.message)}>
            <Page
              pageNumber={1}
              width={renderWidth}
              renderAnnotationLayer={false}
              renderTextLayer={false}
              onLoadSuccess={handleLoad}
            />
          </Document>
          {pageDims && (
            <div
              className="overlay"
              style={{ width: renderWidth, height: renderHeight }}
            >
              {fields.map(renderField)}
            </div>
          )}
        </div>
      </div>
      <SignaturePadModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={(data) => setSignatureDataUrl(data)}
      />
    </div>
  );
}

