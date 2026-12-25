import type { IStripeService } from '../services/interfaces';
import { whenStripeLoaded } from './when-stripe-loaded';

/**
 * Shows the Stripe element of a component again after the component moved to another place in the page.
 */
export class ShowAgain {
  private requested = false;

  private connection = 0;

  /**
   * Call it from `disconnectedCallback`, before the element is unmounted.
   * A request that was still waiting for Stripe.js stays open for the next connection.
   */
  disconnected(wasShown: boolean): void {
    this.connection++;
    this.requested = this.requested || wasShown;
  }

  /**
   * Call it from `connectedCallback`. Does nothing on the first connection.
   * @param isCurrent - False once the component started a newer init, which shows the element itself
   */
  connected(service: Pick<IStripeService, 'state' | 'onChange'>, show: () => Promise<void> | void, isCurrent: () => boolean): void {
    if (!this.requested) {
      return;
    }

    const connection = this.connection;

    void whenStripeLoaded(
      service,
      () => {
        this.requested = false;

        return show();
      },
      () => connection === this.connection && isCurrent(),
    );
  }
}
