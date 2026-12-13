import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui';
import './style.css';

const Root = import.meta.env.MODE === 'pages' ? React.lazy(() => import('./cloud-app')) : App;
createRoot(document.getElementById('root')!).render(
  <React.StrictMode><React.Suspense fallback="Loading Finorama…"><Root /></React.Suspense></React.StrictMode>
);
