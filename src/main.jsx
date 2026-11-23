import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { createAppServices } from './services/appServices.js';
import './index.css';

const root = createRoot(document.getElementById('root'));

let services = null;
let configError = null;
try {
  services = createAppServices();
} catch (error) {
  configError = error;
}

root.render(
  <StrictMode>
    {configError ? (
      <main className="center-page">
        <div className="card narrow">
          <h1>설정 오류</h1>
          <pre className="error-box">{configError.message}</pre>
        </div>
      </main>
    ) : (
      <AppProvider services={services}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AppProvider>
    )}
  </StrictMode>,
);
