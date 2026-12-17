import './style.css';
import { App } from './core/app';
import { loadSettings } from './settings';
import { hydrateIcons } from './ui/dom';
import { CalibrationStep } from './ui/screens/calibrate';
import { CountdownScreen } from './ui/screens/countdown';
import { MatchScreen } from './ui/screens/match';
import { PlayersScreen } from './ui/screens/players';
import { ResultScreen } from './ui/screens/result';
import { SelectScreen } from './ui/screens/select';
import { SettingsScreen } from './ui/screens/settings';
import { StartScreen } from './ui/screens/start';

// Máquina de telas (PRD §4), configurações salvas e seleção por gesto.
// Início → Jogadores → Calibração → Escolha → Contagem → Partida → Resultado.

hydrateIcons(document);
// O canvas só usa a pixel font depois de carregada: pede logo no começo.
void document.fonts.load("16px 'Press Start 2P'");
const app = new App(loadSettings());
app.register('start', new StartScreen(app));
app.register('settings', new SettingsScreen(app));
app.register('players', new PlayersScreen(app));
app.register('calibration', new CalibrationStep(app));
app.register('select', new SelectScreen(app));
app.register('countdown', new CountdownScreen(app));
app.register('match', new MatchScreen(app));
app.register('result', new ResultScreen(app));
app.start('start');
// Avisa public/boot-check.js que o jogo abriu.
document.documentElement.dataset.booted = 'true';
