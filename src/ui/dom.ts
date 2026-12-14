export type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string>> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  for (const child of children) {
    if (child !== null && child !== false && child !== undefined) {
      element.append(child);
    }
  }
  return element;
}

export function button(
  label: string,
  onClick: () => void,
  variant: 'primary' | 'secondary' = 'primary',
  attributes: Readonly<Record<string, string>> = {},
): HTMLButtonElement {
  const element = h(
    'button',
    { type: 'button', class: `btn btn-${variant}`, ...attributes },
    label,
  );
  element.addEventListener('click', onClick);
  return element;
}

export function link(
  label: string,
  href: string,
  className = 'btn btn-secondary',
): HTMLAnchorElement {
  return h('a', { class: className, href, target: '_blank', rel: 'noopener' }, label);
}
