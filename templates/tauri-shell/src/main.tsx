import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
import './shell.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import product from '../product.config.json';
import { App } from './App';

document.title = product.name;
const root = document.getElementById('root');
if (!root) throw new Error('product-root-missing');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
