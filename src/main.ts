import './styles.css';
import { MouseBrainGame } from './game/game';
import { GameHud } from './ui/hud';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root') as HTMLElement;

let game: MouseBrainGame | null = null;
const hud = new GameHud(hudRoot, {
  onPlay: () => game?.startRun(),
  onInspect: () => game?.enterInspect(),
  onOpenShop: () => game?.openShop(),
  onEquipHat: (id) => game?.buyOrEquipHat(id),
  onExitToTitle: () => game?.exitToTitle(),
  onInspectAnim: (name) => game?.setInspectAnim(name),
  onPause: () => game?.togglePause(),
  onMute: () => game?.toggleMute(),
  onJump: () => game?.triggerJump(),
  onSlide: () => game?.triggerSlide(),
  onLaserDown: () => game?.startLaserHold(),
  onLaserUp: () => game?.releaseLaserHold(),
});

game = new MouseBrainGame(canvas, (snap) => hud.render(snap));
window.addEventListener('beforeunload', () => game?.dispose());
