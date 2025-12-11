const PRESETS = {
  text: { widthRatio: 0.28, heightRatio: 0.06, label: 'Text' },
  signature: { widthRatio: 0.35, heightRatio: 0.12, label: 'Signature' },
  image: { widthRatio: 0.25, heightRatio: 0.15, label: 'Image' },
  date: { widthRatio: 0.18, heightRatio: 0.06, label: 'Date' },
  radio: { widthRatio: 0.08, heightRatio: 0.08, label: 'Radio' }
};

export default function FieldPalette({ onAdd }) {
  return (
    <div className="palette">
      <div className="palette__title">Drag fields</div>
      <div className="palette__list">
        {Object.entries(PRESETS).map(([type, preset]) => (
          <button
            key={type}
            className="palette__btn"
            onClick={() => onAdd(type, preset)}
            type="button"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export { PRESETS as FIELD_PRESETS };

