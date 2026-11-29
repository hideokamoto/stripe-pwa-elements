export const setModalBackgroundInert = (modalHost: HTMLElement, inert: boolean): HTMLElement[] => {
  const parent = modalHost.parentElement;

  if (parent == null) {
    return [];
  }

  const siblings = Array.from(parent.children).filter((node): node is HTMLElement => {
    return node !== modalHost && node.nodeType === Node.ELEMENT_NODE;
  }) as HTMLElement[];

  if (inert) {
    siblings.forEach(element => element.setAttribute('inert', ''));

    return siblings;
  }

  siblings.forEach(element => element.removeAttribute('inert'));

  return [];
};
