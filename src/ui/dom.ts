import { iconElement, type IconName } from './icons';

type Child = Node | string | null | undefined | false;

/** Cria um elemento com atributos e filhos (sem framework: só o DOM). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    el.setAttribute(key, value === true ? '' : value);
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

/** Troca cada `<i data-icon="nome" data-size="40">` por um ícone desenhado. */
export function hydrateIcons(root: ParentNode): void {
  for (const i of root.querySelectorAll<HTMLElement>('i[data-icon]')) {
    const size = Number(i.dataset.size ?? 32);
    const icon = iconElement(i.dataset.icon as IconName, size, i.dataset.color);
    i.replaceWith(icon);
  }
}

export const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
