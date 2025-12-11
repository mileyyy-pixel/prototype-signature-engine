import PdfCanvas from './components/PdfCanvas';

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function App() {
  return (
    <div className="app">
      <header className="hero">
        <div>
          <p className="eyebrow">BoloForms Prototype</p>
          <h1>Signature Injection Engine</h1>
          <p className="lede">
            Drag fields onto the PDF, resize freely, and burn a drawn signature while keeping the
            coordinates stable across breakpoints.
          </p>
        </div>
        <div className="pill">Frontend: React + react-pdf · Backend: Express + pdf-lib</div>
      </header>
      <PdfCanvas apiBase={apiBase} />
    </div>
  );
}

export default App;

