import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/global.css';
import './styles/game.css';
import './styles/integration.css';
import './styles/session.css';
import './styles/trade-feedback.css';
import './styles/character-art.css';
import './styles/currency-art.css';
import './styles/market-events.css';
import './styles/supplied-art.css';
import './styles/chart-supplement.css';
import './styles/settlement-scene.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element was not found');
createRoot(rootElement).render(<StrictMode><App /></StrictMode>);
