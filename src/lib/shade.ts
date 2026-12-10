/**
 * Project-card "sunroof shade": the details panel lives inside each card and
 * slides across that same card (CSS, keyed on .is-open). This class only
 * manages state:
 *
 *   mouse     hover the centred card opens it; leaving closes it.
 *   touch     tap the card (or its Details chip) toggles; ✕ or a tap on the
 *             shade closes; any rail movement closes.
 *   keyboard  Enter/Space on the card toggles; Escape or tabbing away closes.
 *
 * Only the centred card opens. Clicking an off-centre card brings it to the
 * centre instead.
 */
export interface ShadeOptions {
  /** Called whenever a shade opens or closes (e.g. hold autoplay). */
  onChange: (open: boolean) => void;
  /** Bring a real card index to the centre. */
  goTo: (index: number) => void;
}

export class Shades {
  private open: HTMLElement | null = null;

  constructor(
    cards: HTMLElement[],
    private opts: ShadeOptions,
  ) {
    cards.forEach((card) => this.bind(card));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.open) {
        const card = this.open;
        this.close(card);
        this.toggleOf(card).focus({ preventScroll: true });
      }
    });
  }

  /** Close whatever is open, e.g. as soon as the rails move. */
  closeAll() {
    if (this.open) this.close(this.open);
  }

  private toggleOf(card: HTMLElement) {
    return card.querySelector<HTMLButtonElement>('[data-shade-toggle]')!;
  }

  private isCurrent(card: HTMLElement) {
    return card.classList.contains('is-current');
  }

  private bind(card: HTMLElement) {
    const toggle = this.toggleOf(card);
    const shade = card.querySelector<HTMLElement>('[data-shade]')!;
    const closeBtn = card.querySelector<HTMLButtonElement>('[data-shade-close]');

    card.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && this.isCurrent(card)) this.openCard(card);
    });
    card.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && card === this.open) this.close(card);
    });

    toggle.addEventListener('click', (e) => {
      if (!this.isCurrent(card)) {
        this.opts.goTo(Number(card.dataset.index));
        return;
      }
      // Mouse already opened it on hover; a click must not close it again.
      if ((e as PointerEvent).pointerType === 'mouse') {
        this.openCard(card);
        return;
      }
      if (card === this.open) this.close(card);
      else this.openCard(card);
    });

    closeBtn?.addEventListener('click', () => {
      this.close(card);
      toggle.focus({ preventScroll: true });
    });

    // Touch: a tap on the shade's empty area closes it too.
    shade.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') return;
      if ((e.target as HTMLElement).closest('a, button')) return;
      this.close(card);
    });

    card.addEventListener('focusout', (e) => {
      if (card === this.open && !card.contains(e.relatedTarget as Node | null)) {
        // Keep it open while the pointer is still over it.
        if (!card.matches(':hover')) this.close(card);
      }
    });
  }

  private openCard(card: HTMLElement) {
    if (this.open === card) return;
    if (this.open) this.close(this.open);
    this.open = card;
    card.classList.add('is-open');
    this.toggleOf(card).setAttribute('aria-expanded', 'true');
    card.querySelector<HTMLElement>('[data-shade]')!.inert = false;
    this.opts.onChange(true);
  }

  private close(card: HTMLElement) {
    if (this.open !== card) return;
    this.open = null;
    card.classList.remove('is-open');
    this.toggleOf(card).setAttribute('aria-expanded', 'false');
    card.querySelector<HTMLElement>('[data-shade]')!.inert = true;
    this.opts.onChange(false);
  }
}
