import type { App } from '../../core/app';
import type { Screen } from '../../core/screen';
import { characterIds, characterNames } from '../../avatar3d/names';
import { DEFAULTS, type Settings } from '../../settings';
import { byId, h } from '../dom';

type Choice<K extends keyof Settings> = { key: K; label: string; help?: string; options: [Settings[K], string][] };

const yesNo = (yes = 'Sim', no = 'Não'): [boolean, string][] => [
  [true, yes],
  [false, no],
];

/**
 * Configurações (PRD §8), para o adulto. Cada mudança é salva na hora no
 * localStorage e aplicada (câmera e modelo são recarregados se mudarem).
 */
export class SettingsScreen implements Screen {
  readonly el = byId('screen-settings');
  readonly needsCamera = false;
  private readonly form = byId<HTMLFormElement>('settings-form');
  /** Espelhar inverte as coordenadas: a calibração antiga deixa de valer. (Trocar de câmera já apaga a calibração.) */
  private mirrorChanged = false;

  constructor(private readonly app: App) {
    this.form.addEventListener('submit', (e) => e.preventDefault());
    this.el.querySelector('[data-action="back"]')!.addEventListener('click', () => this.back());
    this.el.querySelector('[data-action="reset"]')!.addEventListener('click', () => {
      const keepCamera = app.settings.cameraId;
      Object.assign(app.settings, structuredClone(DEFAULTS), { cameraId: keepCamera, players: app.settings.players });
      app.saveSettings();
      void app.reloadDetectorIfNeeded();
      this.build();
    });
  }

  enter(): void {
    this.mirrorChanged = false;
    this.build();
  }

  back(): void {
    const prev = this.app.previousId;
    // Sem câmera aberta, as telas de jogo não fazem sentido: volta ao início.
    if (!this.app.cameraReady) this.app.go('start');
    else if (prev === 'select' && (this.mirrorChanged || this.app.players.some((p) => !p.calibration))) this.app.go('calibration');
    else this.app.go(prev);
  }

  private set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.app.settings[key] = value;
    this.app.saveSettings();
    if (key === 'mirror') this.mirrorChanged = !this.mirrorChanged;
    if (key === 'cameraId') void this.app.switchCamera();
    if (key === 'modelQuality') void this.app.reloadDetectorIfNeeded();
  }

  /** Grupo de botões (um só fica marcado). */
  private choice<K extends keyof Settings>({ key, label, help, options }: Choice<K>): HTMLElement {
    const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
    const buttons = options.map(([value, text]) => {
      const b = h('button', { type: 'button', role: 'radio' }, text);
      const sync = () => b.setAttribute('aria-checked', String(this.app.settings[key] === value));
      sync();
      b.addEventListener('click', () => {
        this.set(key, value);
        buttons.forEach((x) => x.sync());
      });
      return { el: b, sync };
    });
    group.append(...buttons.map((b) => b.el));
    return this.field(label, group, help);
  }

  private field(label: string, control: HTMLElement, help?: string): HTMLElement {
    return h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), control, help && h('small', {}, help));
  }

  private select(label: string, options: [string, string][], value: string, onChange: (v: string) => void): HTMLElement {
    const sel = h('select', { 'aria-label': label });
    for (const [v, text] of options) sel.append(h('option', { value: v, selected: v === value }, text));
    sel.addEventListener('change', () => onChange(sel.value));
    return this.field(label, sel);
  }

  /** Preenche a lista de câmeras quando o navegador responder (sem segurar o formulário). */
  private async fillCameras(sel: HTMLSelectElement): Promise<void> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const current = this.app.settings.cameraId;
      devices
        .filter((d) => d.kind === 'videoinput' && d.deviceId)
        .forEach((d, i) => sel.append(h('option', { value: d.deviceId, selected: d.deviceId === current }, d.label || `Câmera ${i + 1}`)));
    } catch {
      // Sem permissão ainda: só o padrão.
    }
  }

  private build(): void {
    const s = this.app.settings;
    const camera = this.select('Câmera', [['', 'Padrão do sistema']], '', (v) => this.set('cameraId', v));
    void this.fillCameras(camera.querySelector('select')!);
    const characterOptions: [string, string][] = characterIds.map((id) => [id, characterNames[id]]);
    const setCharacter = (slot: 0 | 1) => (v: string) => {
      const next = [...s.characters] as Settings['characters'];
      next[slot] = v as Settings['characters'][number];
      this.set('characters', next);
    };

    const section = (title: string, ...fields: HTMLElement[]) => h('fieldset', {}, h('legend', {}, title), ...fields);

    this.form.replaceChildren(
      section(
        'Partida',
        this.choice({ key: 'difficulty', label: 'Dificuldade', options: [['easy', 'Fácil'], ['medium', 'Médio'], ['hard', 'Difícil']] }),
        this.choice({ key: 'roundSeconds', label: 'Duração', options: [[45, '45 s'], [60, '60 s'], [90, '90 s']] }),
        this.choice({
          key: 'twoPlayerMode',
          label: 'Com 2 jogadores',
          help: 'Cooperativo soma os pontos do time.',
          options: [['coop', 'Cooperativo'], ['versus', 'Competitivo']],
        }),
      ),
      section(
        'Tela',
        this.choice({
          key: 'view',
          label: 'Mostrar',
          help: 'Personagens: as crianças não aparecem, só os bonecos 3D.',
          options: [['camera', 'Câmera'], ['avatar', 'Personagens']],
        }),
        this.select('Personagem do jogador 1', characterOptions, s.characters[0], setCharacter(0)),
        this.select('Personagem do jogador 2', characterOptions, s.characters[1], setCharacter(1)),
        this.choice({ key: 'mirror', label: 'Espelhar a imagem', options: yesNo() }),
        this.choice({ key: 'crtFrame', label: 'Moldura de TV antiga', options: yesNo() }),
        this.choice({ key: 'retroCameraFilter', label: 'Câmera pixelada', options: yesNo() }),
      ),
      section(
        'Som',
        this.choice({ key: 'muted', label: 'Som', help: 'Também no botão do canto da tela ou na tecla M.', options: yesNo('Mudo', 'Ligado') }),
        this.field('Volume', this.volume()),
      ),
      section(
        'Câmera e detecção',
        camera,
        this.choice({
          key: 'modelQuality',
          label: 'Modelo',
          help: 'O completo é mais preciso, mas pesa mais no computador.',
          options: [['lite', 'Leve'], ['full', 'Completo']],
        }),
        this.choice({ key: 'smoothing', label: 'Suavizar movimentos', options: yesNo() }),
      ),
      section(
        'Depuração',
        this.choice({ key: 'showBackground', label: 'Fundo (câmera ou cenário)', options: yesNo('Mostrar', 'Esconder') }),
        this.choice({
          key: 'showCharacters',
          label: 'Personagens 3D',
          help: 'Só no modo personagens.',
          options: yesNo('Mostrar', 'Esconder'),
        }),
        this.choice({ key: 'debugSkeleton', label: 'Esqueleto', options: yesNo('Mostrar', 'Esconder') }),
        this.choice({ key: 'showHandMarkers', label: 'Marcador das mãos', options: yesNo('Mostrar', 'Esconder') }),
        this.choice({
          key: 'debugHitboxes',
          label: 'Áreas de colisão',
          help: 'Verde: o que conta para tocar e para bater nos minijogos.',
          options: yesNo('Mostrar', 'Esconder'),
        }),
        this.choice({ key: 'debugPanel', label: 'Painel técnico', options: yesNo('Mostrar', 'Esconder') }),
        this.choice({
          key: 'debugKeys',
          label: 'Teclas de depuração',
          help: 'Na partida: trocar personagens, visão, dificuldade, tempo, reiniciar… Um quadro mostra as teclas.',
          options: yesNo('Ligar', 'Desligar'),
        }),
      ),
    );
  }

  private volume(): HTMLElement {
    const input = h('input', { type: 'range', min: '0', max: '100', step: '5', value: String(this.app.settings.volume), 'aria-label': 'Volume' });
    const out = h('output', {}, `${this.app.settings.volume}`);
    input.addEventListener('input', () => {
      out.textContent = input.value;
      this.set('volume', Number(input.value));
    });
    // Ao soltar, um som curto para ouvir o volume escolhido.
    input.addEventListener('change', () => this.app.sfx.select());
    return h('div', { class: 'range' }, input, out);
  }
}
