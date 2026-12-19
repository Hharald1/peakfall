// Boot: read URL flags, apply saved tuning, start the game.
import './style.css';
import { loadSavedTuning } from './debug/debugPanel';
import { Game } from './game';

const params = new URLSearchParams(location.search);
const smoke = params.has('smoke');
if (!smoke) loadSavedTuning();

const app = document.getElementById('app')!;
const game = new Game(app, {
  autopilot: params.has('autopilot'),
  smoke,
  debug: params.has('debug'),
  level: params.get('level') ?? undefined,
});
game.start();

// For the smoke test and debugging in the console.
(window as unknown as { peakfall: Game }).peakfall = game;
