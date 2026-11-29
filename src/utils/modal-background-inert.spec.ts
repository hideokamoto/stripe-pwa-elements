import { setModalBackgroundInert } from './modal-background-inert';

describe('setModalBackgroundInert', () => {
  it('sets inert on sibling elements when opening', () => {
    document.body.innerHTML = '<main id="page"></main><stripe-modal id="modal"></stripe-modal><footer id="foot"></footer>';

    const modal = document.getElementById('modal') as HTMLElement;
    const main = document.getElementById('page') as HTMLElement;
    const foot = document.getElementById('foot') as HTMLElement;

    const marked = setModalBackgroundInert(modal, true);

    expect(marked).toEqual([main, foot]);
    expect(main.hasAttribute('inert')).toBe(true);
    expect(foot.hasAttribute('inert')).toBe(true);
    expect(modal.hasAttribute('inert')).toBe(false);
  });

  it('removes inert from siblings when closing', () => {
    document.body.innerHTML = '<main inert id="page"></main><stripe-modal id="modal"></stripe-modal>';

    const modal = document.getElementById('modal') as HTMLElement;
    const main = document.getElementById('page') as HTMLElement;

    setModalBackgroundInert(modal, false);

    expect(main.hasAttribute('inert')).toBe(false);
  });
});
