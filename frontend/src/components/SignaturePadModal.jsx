import { useRef } from 'react';
import SignatureCanvas from 'react-signature-canvas';

export default function SignaturePadModal({ isOpen, onClose, onSave }) {
  const sigRef = useRef(null);

  if (!isOpen) return null;

  const handleSave = () => {
    const dataUrl = sigRef.current?.getTrimmedCanvas().toDataURL('image/png');
    onSave(dataUrl);
    onClose();
  };

  const handleClear = () => sigRef.current?.clear();

  return (
    <div className="modal__backdrop">
      <div className="modal">
        <div className="modal__header">
          <h3>Draw your signature</h3>
          <button className="ghost" onClick={onClose} type="button">
            ✕
          </button>
        </div>
        <SignatureCanvas
          ref={sigRef}
          penColor="#0f172a"
          backgroundColor="#fff"
          canvasProps={{ width: 500, height: 180, className: 'sig-canvas' }}
        />
        <div className="modal__actions">
          <button className="ghost" onClick={handleClear} type="button">
            Clear
          </button>
          <button className="primary" onClick={handleSave} type="button">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

