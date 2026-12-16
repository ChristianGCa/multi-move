import { characterNames, type CharacterId } from './names';
import { GEO, INK, glow, type Look } from './puppet';

/*
 * Personagens 3D próprios, montados com esferas, cilindros, cones e caixas.
 * Cabeça: raio 1, olhando para +z (y para cima). Os animais vestem uma camiseta
 * na cor do jogador; os robôs têm detalhes nessa cor. Assim, em 2 jogadores,
 * cada criança se reconhece pela cor.
 */

export interface CharacterDef {
  id: CharacterId;
  look: Look;
}

const PINK = 0xff7aa8;
const WHITE = 0xffffff;
const half = Math.PI / 2;

const horse: CharacterDef = {
  id: 'horse',
  look: {
    skin: 0x9a5b2e,
    hand: 0x4a2a14,
    foot: 0x4a2a14,
    torso: 'shirt',
    head(k) {
      const SKIN = 0x9a5b2e;
      const SNOUT = 0xe9c9a0;
      const MANE = 0x3b2213;
      k.part(GEO.sphere, SKIN, [0, 0.1, 0], [0.85, 1, 0.85]);
      // Focinho comprido: a graça do cavalo.
      k.part(GEO.sphere, SNOUT, [0, -0.45, 0.65], [0.6, 0.5, 0.75]);
      // Narinas marrons e inclinadas (pretas pareciam um segundo par de olhos).
      for (const d of [-1, 1]) k.part(GEO.sphere, 0x6b3a1a, [d * 0.24, -0.45, 1.3], [0.07, 0.1, 0.04], { outline: 0, rot: [0, 0, d * 0.5] });
      k.eye([-0.42, 0.35, 0.62], 0.26, { rotY: -0.5 });
      k.eye([0.42, 0.35, 0.62], 0.26, { rotY: 0.5 });
      for (const d of [-1, 1]) {
        const ear = k.pivot([d * 0.38, 0.95, -0.05]);
        k.part(GEO.cone, SKIN, [0, 0.25, 0], [0.16, 0.5, 0.12], { parent: ear });
        ear.rotation.z = -d * 0.25;
        k.wobble(ear, 'z', 0.12, 0.8, d);
      }
      // Crina em tufos, do topo da cabeça para trás.
      for (let i = 0; i < 5; i++) {
        k.part(GEO.sphere, MANE, [0, 1.0 - i * 0.22, -0.2 - i * 0.18], [0.16, 0.24, 0.22]);
      }
      k.part(GEO.sphere, MANE, [0.12, 0.95, 0.35], [0.18, 0.14, 0.22], { rot: [0, 0, -0.4] });
      // Boca: sorriso fechado; feliz mostra os dentões.
      k.anim.normal.push(k.part(GEO.box, INK, [0, -0.72, 1.24], [0.32, 0.04, 0.04], { outline: 0 }));
      const teeth = k.pivot([0, -0.72, 1.24]);
      k.part(GEO.box, INK, [0, -0.04, 0], [0.42, 0.22, 0.06], { parent: teeth, outline: 0 });
      for (const d of [-1, 1]) k.part(GEO.box, WHITE, [d * 0.08, 0.02, 0.04], [0.14, 0.16, 0.04], { parent: teeth, outline: 0 });
      k.anim.happy.push(teeth);
    },
  },
};

const dog: CharacterDef = {
  id: 'dog',
  look: {
    skin: 0xd9a45b,
    hand: 0xf3e1c0,
    foot: 0x7a4a24,
    torso: 'shirt',
    head(k) {
      const SKIN = 0xd9a45b;
      const EAR = 0x7a4a24;
      k.part(GEO.sphere, SKIN, [0, 0, 0], 1);
      // Mancha em volta de um olho.
      // Fina e rente à cabeça: o olho fica por cima dela.
      k.part(GEO.sphere, EAR, [0.36, 0.22, 0.82], [0.34, 0.34, 0.12], { outline: 0 });
      k.part(GEO.sphere, 0xf3e1c0, [0, -0.38, 0.72], [0.46, 0.36, 0.42]);
      k.part(GEO.sphere, INK, [0, -0.22, 1.12], [0.16, 0.12, 0.1], { outline: 0.1 });
      k.eye([-0.34, 0.2, 0.9], 0.22);
      k.eye([0.34, 0.2, 0.9], 0.22);
      // Orelhas caídas que balançam.
      for (const d of [-1, 1]) {
        const ear = k.pivot([d * 0.78, 0.5, 0]);
        k.part(GEO.sphere, EAR, [d * 0.1, -0.5, 0], [0.24, 0.6, 0.38], { parent: ear });
        ear.rotation.z = d * 0.2;
        k.wobble(ear, 'z', 0.22, 1.6, d * 1.3);
      }
      k.anim.normal.push(k.part(GEO.box, INK, [0, -0.6, 1.0], [0.26, 0.04, 0.04], { outline: 0 }));
      // Feliz: boca aberta com a língua para fora.
      const mouth = k.pivot([0, -0.62, 1.0]);
      k.part(GEO.sphere, INK, [0, 0, 0], [0.2, 0.14, 0.06], { parent: mouth, outline: 0 });
      k.part(GEO.sphere, PINK, [0, -0.18, 0.04], [0.12, 0.2, 0.05], { parent: mouth, outline: 0.15 });
      k.anim.happy.push(mouth);
    },
  },
};

const cat: CharacterDef = {
  id: 'cat',
  look: {
    skin: 0x9ea3ad,
    hand: WHITE,
    foot: WHITE,
    torso: 'shirt',
    tail: 0x9ea3ad,
    head(k) {
      const SKIN = 0x9ea3ad;
      const STRIPE = 0x5d6270;
      k.part(GEO.sphere, SKIN, [0, 0, 0], [1, 0.9, 0.9]);
      for (const x of [-0.2, 0, 0.2]) k.part(GEO.box, STRIPE, [x, 0.75, 0.45], [0.08, 0.3, 0.1], { outline: 0, rot: [-0.6, 0, 0] });
      for (const d of [-1, 1]) {
        const ear = k.pivot([d * 0.55, 0.72, 0]);
        ear.rotation.z = -d * 0.35;
        k.part(GEO.cone, SKIN, [0, 0.28, 0], [0.32, 0.6, 0.2], { parent: ear });
        k.part(GEO.cone, PINK, [0, 0.24, 0.1], [0.18, 0.4, 0.06], { parent: ear, outline: 0 });
        k.wobble(ear, 'z', 0.08, 0.5, d * 2);
      }
      k.eye([-0.36, 0.12, 0.78], 0.25, { pupil: 0x2e7a3d });
      k.eye([0.36, 0.12, 0.78], 0.25, { pupil: 0x2e7a3d });
      for (const d of [-1, 1]) k.part(GEO.sphere, WHITE, [d * 0.15, -0.35, 0.78], [0.22, 0.18, 0.15]);
      k.part(GEO.sphere, PINK, [0, -0.2, 0.92], [0.1, 0.07, 0.06], { outline: 0.15 });
      // Bigodes
      for (const d of [-1, 1]) {
        for (const dy of [-0.06, 0.06]) {
          k.part(GEO.box, INK, [d * 0.6, -0.33 + dy, 0.75], [0.55, 0.025, 0.025], { outline: 0, rot: [0, -d * 0.4, d * dy * 3] });
        }
      }
      const mouth = k.pivot([0, -0.52, 0.86]);
      k.part(GEO.sphere, INK, [0, 0, 0], [0.13, 0.11, 0.05], { parent: mouth, outline: 0 });
      k.part(GEO.sphere, PINK, [0, -0.04, 0.03], [0.07, 0.05, 0.03], { parent: mouth, outline: 0 });
      k.anim.happy.push(mouth);
    },
  },
};

const robot: CharacterDef = {
  id: 'robot',
  look: {
    skin: 0x9aa6b2,
    hand: 0x4a5560,
    foot: 0x4a5560,
    torso: 0xb8c2cc,
    torsoBox: true,
    armR: 0.12,
    legR: 0.14,
    head(k, shirt) {
      const METAL = 0xb8c2cc;
      const DARK = 0x3a4450;
      k.part(GEO.box, METAL, [0, 0, 0], [1.7, 1.45, 1.4], { outline: 0.06 });
      k.part(GEO.box, DARK, [0, 0.12, 0.71], [1.35, 0.6, 0.06], { outline: 0 });
      // Olhos de LED na cor do jogador.
      for (const d of [-1, 1]) {
        const eye = k.pivot([d * 0.33, 0.12, 0.76]);
        k.part(GEO.box, glow(shirt), [0, 0, 0], [0.28, 0.28, 0.04], { parent: eye, outline: 0 });
        k.anim.eyes.push(eye);
      }
      // Boca de grade; quando comemora, acende.
      const grill = k.pivot([0, -0.42, 0.72]);
      k.part(GEO.box, DARK, [0, 0, 0], [0.6, 0.16, 0.04], { parent: grill, outline: 0 });
      for (const x of [-0.15, 0, 0.15]) k.part(GEO.box, METAL, [x, 0, 0.02], [0.04, 0.16, 0.04], { parent: grill, outline: 0 });
      k.anim.happy.push(k.part(GEO.box, glow(0xffd23f), [0, -0.42, 0.75], [0.5, 0.2, 0.02], { outline: 0 }));
      // Parafusos nas laterais e antena com luz piscando.
      for (const d of [-1, 1]) k.part(GEO.cylinder, DARK, [d * 0.9, 0, 0], [0.2, 0.15, 0.2], { rot: [0, 0, half] });
      k.part(GEO.cylinder, DARK, [0, 0.95, 0], [0.05, 0.5, 0.05]);
      const bulb = k.part(GEO.sphere, glow(0xd8461b), [0, 1.25, 0], 0.14, { outline: 0.25 });
      k.anim.lights.push({ mesh: bulb, colors: [0xd8461b, 0xffd23f], period: 450 });
    },
    chest(k, shirt) {
      k.part(GEO.box, shirt, [0, 0.1, 0.5], [0.6, 0.4, 0.05], { outline: 0.1 });
      const colors = [0x5bc24a, 0xffd23f, 0xc22f5c];
      colors.forEach((c, i) => {
        const led = k.part(GEO.box, glow(c), [-0.18 + i * 0.18, -0.25, 0.51], [0.1, 0.08, 0.02], { outline: 0 });
        k.anim.lights.push({ mesh: led, colors: [c, 0xf5ead2], period: 300 + i * 120 });
      });
    },
  },
};

const bip: CharacterDef = {
  id: 'bip',
  look: {
    skin: 0xe8e6df,
    hand: 0x3a4450,
    foot: 0x3a4450,
    torso: 0xf2f0ea,
    armR: 0.11,
    legR: 0.12,
    head(k, shirt) {
      const SHELL = 0xf2f0ea;
      k.part(GEO.sphere, SHELL, [0, 0, 0], [1.05, 0.95, 0.95]);
      k.part(GEO.cylinder, shirt, [0, -0.15, 0], [1.07, 0.18, 0.97], { outline: 0.04 });
      // Um olho só, enorme, de ciclope.
      const eye = k.pivot([0, 0.25, 0.82]);
      k.part(GEO.cylinder, INK, [0, 0, 0], [0.42, 0.12, 0.42], { parent: eye, rot: [half, 0, 0], outline: 0.08 });
      k.part(GEO.cylinder, glow(0x2fd6e8), [0, 0, 0.07], [0.26, 0.04, 0.26], { parent: eye, rot: [half, 0, 0], outline: 0 });
      k.part(GEO.cylinder, glow(0xffffff), [-0.1, 0.1, 0.1], [0.07, 0.02, 0.07], { parent: eye, rot: [half, 0, 0], outline: 0 });
      k.anim.eyes.push(eye);
      // Duas antenas de mola com bolinhas, balançando sem parar.
      for (const d of [-1, 1]) {
        const ant = k.pivot([d * 0.4, 0.8, 0]);
        ant.rotation.z = -d * 0.35;
        k.part(GEO.cylinder, INK, [0, 0.3, 0], [0.04, 0.6, 0.04], { parent: ant, outline: 0 });
        k.part(GEO.sphere, d < 0 ? 0xffd23f : 0xff7aa8, [0, 0.66, 0], 0.16, { parent: ant });
        k.wobble(ant, 'z', 0.3, 2.2, d);
      }
      k.anim.normal.push(k.part(GEO.box, INK, [0, -0.45, 0.82], [0.24, 0.05, 0.04], { outline: 0 }));
      k.anim.happy.push(k.part(GEO.sphere, INK, [0, -0.46, 0.82], [0.18, 0.14, 0.06], { outline: 0 }));
    },
    chest(k, shirt) {
      k.part(GEO.cylinder, shirt, [0, -0.1, 0], [1.02, 0.25, 1.02], { outline: 0.03 });
      k.part(GEO.sphere, glow(0x2fd6e8), [0, 0.35, 0.92], [0.14, 0.14, 0.06], { outline: 0.2 });
    },
  },
};

const chicken: CharacterDef = {
  id: 'chicken',
  look: {
    skin: 0xf4f1ea,
    hand: 0xf4f1ea,
    foot: 0xf5a623,
    torso: 'shirt',
    // Braços de asa (grossos e brancos), pernas finas de galinha.
    armR: 0.2,
    legR: 0.07,
    head(k) {
      const WHITE_F = 0xf4f1ea;
      const RED = 0xd8312b;
      const BEAK = 0xf5a623;
      k.part(GEO.sphere, WHITE_F, [0, 0, 0], [0.9, 1, 0.9]);
      // Crista
      k.part(GEO.sphere, RED, [0, 1.0, 0.25], 0.2);
      k.part(GEO.sphere, RED, [0, 1.1, 0], 0.24);
      k.part(GEO.sphere, RED, [0, 1.0, -0.28], 0.2);
      k.eye([-0.38, 0.25, 0.74], 0.2);
      k.eye([0.38, 0.25, 0.74], 0.2);
      // Bico de duas partes: a de baixo abre quando comemora.
      k.part(GEO.cone, BEAK, [0, -0.1, 1.05], [0.2, 0.45, 0.14], { rot: [half, 0, 0] });
      const lower = k.pivot([0, -0.2, 0.88]);
      k.part(GEO.cone, 0xd98a14, [0, 0, 0.14], [0.14, 0.3, 0.1], { parent: lower, rot: [half, 0, 0] });
      k.anim.open.push({ obj: lower, axis: 'x', closed: 0, opened: 0.6 });
      // Barbela
      const wattle = k.pivot([0, -0.35, 0.86]);
      k.part(GEO.sphere, RED, [0, -0.15, 0], [0.11, 0.2, 0.08], { parent: wattle });
      k.wobble(wattle, 'z', 0.25, 2.5);
      // Bochechas
      for (const d of [-1, 1]) k.part(GEO.sphere, PINK, [d * 0.6, -0.15, 0.62], [0.14, 0.1, 0.06], { outline: 0 });
    },
  },
};

const bear: CharacterDef = {
  id: 'bear',
  look: {
    skin: 0x7b4a2a,
    hand: 0xd9b48a,
    foot: 0x5a3219,
    torso: 'shirt',
    armR: 0.19,
    legR: 0.22,
    head(k) {
      const FUR = 0x7b4a2a;
      const MUZZLE = 0xd9b48a;
      k.part(GEO.sphere, FUR, [0, 0, 0], [1.05, 0.95, 0.95]);
      for (const d of [-1, 1]) {
        const ear = k.pivot([d * 0.7, 0.72, 0]);
        k.part(GEO.sphere, FUR, [0, 0, 0], [0.3, 0.3, 0.2], { parent: ear });
        k.part(GEO.sphere, MUZZLE, [0, 0, 0.12], [0.16, 0.16, 0.1], { parent: ear, outline: 0 });
        k.wobble(ear, 'z', 0.06, 0.4, d);
      }
      k.part(GEO.sphere, MUZZLE, [0, -0.32, 0.75], [0.45, 0.34, 0.32]);
      k.part(GEO.sphere, INK, [0, -0.16, 1.04], [0.16, 0.1, 0.08], { outline: 0 });
      k.eye([-0.34, 0.2, 0.83], 0.18);
      k.eye([0.34, 0.2, 0.83], 0.18);
      k.anim.normal.push(k.part(GEO.box, INK, [0, -0.48, 1.04], [0.2, 0.04, 0.04], { outline: 0 }));
      const mouth = k.pivot([0, -0.5, 1.02]);
      k.part(GEO.sphere, INK, [0, 0, 0], [0.16, 0.12, 0.05], { parent: mouth, outline: 0 });
      k.part(GEO.sphere, PINK, [0, -0.05, 0.03], [0.09, 0.05, 0.03], { parent: mouth, outline: 0 });
      k.anim.happy.push(mouth);
    },
  },
};

export const characters: Record<CharacterId, CharacterDef> = { horse, dog, cat, robot, bip, chicken, bear };
export { characterNames };
