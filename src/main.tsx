import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import OgTestPage from './OgTestPage.tsx';
import './index.css';

const path = window.location.pathname;
const root = document.getElementById('root')!;

if (path === '/og-test' || path === '/og-test.html') {
  createRoot(root).render(<OgTestPage />);
} else {
  createRoot(root).render(<App />);
}
