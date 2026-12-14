import { installAudio } from './audio/engine';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// No <StrictMode>: its double effect pass unmounts drei <Html> overlays inside the R3F canvas.
installAudio();
createRoot(document.getElementById('root')!).render(<App />);
