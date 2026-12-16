import * as THREE from 'three';
import type { Rig } from '../avatar/rig';
import { characters } from './characters';
import { DEFAULT_CHARACTER, type CharacterId } from './names';
import { Puppet } from './puppet';

export interface AvatarEntry {
  slot: number;
  /** Rig já em pixels do canvas dos personagens. */
  rig: Rig;
  character: CharacterId;
  /** Cor do jogador (camiseta, LEDs…). */
  color: number;
}

/**
 * Desenha os personagens 3D numa tela WebGL do tamanho da tela (limitado em
 * telas muito grandes), com fundo transparente. Câmera ortográfica:
 * 1 unidade = 1 pixel desse canvas, então o rig 2D vira posição 3D direto.
 */
export class Avatar3DRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1, 0, -1, 0.1, 4000);
  private readonly puppets = new Map<number, { key: string; puppet: Puppet }>();
  private readonly nextBlink: number[] = [];
  private readonly blinkUntil: number[] = [];

  /** Lança erro se o WebGL não estiver disponível. */
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.set(0, 0, 1000);

    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a3a63, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-0.5, 0.8, 1);
    this.scene.add(sun);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  setSize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    // y do mundo = -y da camada, então a câmera vai de 0 (topo) a -h (base).
    this.camera.left = 0;
    this.camera.right = w;
    this.camera.top = 0;
    this.camera.bottom = -h;
    this.camera.updateProjectionMatrix();
  }

  private blink(slot: number, now: number): boolean {
    this.nextBlink[slot] ??= now + 1000 + Math.random() * 2000;
    if (now >= this.nextBlink[slot]) {
      this.blinkUntil[slot] = now + 140;
      this.nextBlink[slot] = now + 2200 + Math.random() * 3000;
    }
    return now < (this.blinkUntil[slot] ?? 0);
  }

  render(entries: AvatarEntry[], now: number): HTMLCanvasElement {
    const seen = new Set<number>();
    for (const e of entries) {
      seen.add(e.slot);
      const id = characters[e.character] ? e.character : DEFAULT_CHARACTER;
      const key = `${id}|${e.color}`;
      let entry = this.puppets.get(e.slot);
      if (!entry || entry.key !== key) {
        entry?.puppet.dispose();
        entry = { key, puppet: new Puppet(characters[id].look, e.color) };
        this.puppets.set(e.slot, entry);
        this.scene.add(entry.puppet.root);
      }
      entry.puppet.root.visible = true;
      entry.puppet.update(e.rig, now, this.blink(e.slot, now));
    }
    for (const [slot, entry] of this.puppets) if (!seen.has(slot)) entry.puppet.root.visible = false;

    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement;
  }

  dispose(): void {
    for (const { puppet } of this.puppets.values()) puppet.dispose();
    this.puppets.clear();
    this.renderer.dispose();
  }
}
