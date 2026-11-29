import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StripeCheckoutElementsSdk } from '@stripe/stripe-js';
import { isRecoverableConfirmError } from '../components/stripe-payment-sheet/stripe-payment-sheet.helpers';
import { StripeAPIError } from './error';
import { assertCheckoutSessionOpen, confirmCheckoutActions, isCheckoutReturnUrlConflict } from './checkout-confirm';

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('checkout confirm callers', () => {
  it('calls confirmCheckoutActions directly', () => {
    const paymentElement = readFileSync(join(srcRoot, 'components/stripe-payment-element/stripe-payment-element.tsx'), 'utf8');
    const paymentHelpers = readFileSync(join(srcRoot, 'components/stripe-payment-element/stripe-payment-element.helpers.ts'), 'utf8');
    const sheet = readFileSync(join(srcRoot, 'components/stripe-payment-sheet/stripe-payment-sheet.tsx'), 'utf8');
    const sheetCheckout = readFileSync(join(srcRoot, 'components/stripe-payment-sheet/stripe-payment-sheet.checkout.ts'), 'utf8');

    expect(paymentElement).toContain('confirmCheckoutActions(');
    expect(sheet).toContain('confirmCheckoutActions(');
    expect(paymentHelpers).not.toContain('export const confirmCheckoutSession');
    expect(sheetCheckout).not.toContain('export const confirmCheckoutSessionSheet');
  });
});

describe('isCheckoutReturnUrlConflict', () => {
  it('detects the conflict on a thrown Error', () => {
    expect(isCheckoutReturnUrlConflict(new Error('You cannot provide `returnUrl` when the session has return_url'))).toBe(true);
  });

  it('detects the conflict on a non-Error object with a message', () => {
    expect(isCheckoutReturnUrlConflict({ message: 'cannot provide `returnUrl`' })).toBe(true);
  });

  it('is false when there is no string message', () => {
    expect(isCheckoutReturnUrlConflict({ code: 'failed' })).toBe(false);
    expect(isCheckoutReturnUrlConflict(null)).toBe(false);
    expect(isCheckoutReturnUrlConflict(undefined)).toBe(false);
  });
});

describe('assertCheckoutSessionOpen', () => {
  it('does nothing for an open or unknown session', () => {
    expect(() => assertCheckoutSessionOpen(undefined)).not.toThrow();
    expect(() => assertCheckoutSessionOpen({ type: 'open' } as any)).not.toThrow();
  });

  it('uses a default message when none is given', () => {
    expect(() => assertCheckoutSessionOpen({ type: 'expired' } as any)).toThrow(StripeAPIError);

    try {
      assertCheckoutSessionOpen({ type: 'complete' } as any);
    } catch (error) {
      expect(error).toMatchObject({
        type: 'invalid_request_error',
        code: 'checkout_session_complete',
        message: 'The Checkout Session is complete and can no longer be paid.',
      });
    }
  });

  it('prefers the confirm error message when provided', () => {
    try {
      assertCheckoutSessionOpen({ type: 'expired' } as any, 'session expired');
    } catch (error) {
      expect(error).toMatchObject({ message: 'session expired', code: 'checkout_session_expired' });
    }
  });
});

describe('confirmCheckoutActions', () => {
  const mockCheckout = (confirm: ReturnType<typeof vi.fn>, status: { type: string } = { type: 'open' }) =>
    ({
      loadActions: vi.fn().mockResolvedValue({
        type: 'success',
        actions: {
          confirm,
          getSession: () => ({ status }),
        },
      }),
    }) as unknown as StripeCheckoutElementsSdk;

  it('omits email when it is missing or empty', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'success' });

    await confirmCheckoutActions(mockCheckout(confirm), 'https://example.com/return');
    await confirmCheckoutActions(mockCheckout(confirm), 'https://example.com/return', '');

    expect(confirm).toHaveBeenCalledTimes(2);
    expect('email' in confirm.mock.calls[0][0]).toBe(false);
    expect('email' in confirm.mock.calls[1][0]).toBe(false);
  });

  it('passes a non-empty email to confirm', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'success' });

    await confirmCheckoutActions(mockCheckout(confirm), 'https://example.com/return', 'jenny@example.com');

    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'jenny@example.com',
        returnUrl: 'https://example.com/return',
      }),
    );
  });

  const RETURN_URL = 'https://example.com/return';
  const RETURN_URL_CONFLICT_MESSAGE = 'You cannot provide `returnUrl` to confirm() when `return_url` was already provided when creating the Checkout Session.';

  const checkoutWith = (loadActionsResult: unknown) =>
    ({
      loadActions: vi.fn().mockResolvedValue(loadActionsResult),
    }) as unknown as StripeCheckoutElementsSdk;

  const openActions = (confirm: ReturnType<typeof vi.fn>, getSession?: ReturnType<typeof vi.fn>) => ({
    confirm,
    getSession: getSession ?? vi.fn(() => ({ id: 'cs_test_a1', status: { type: 'open' } })),
  });

  it('confirms with returnUrl and email and returns the session', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'success', session: { id: 'cs_test_a1' } });

    const result = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL, 'jenny@example.com');

    expect(result).toEqual({ type: 'success', session: { id: 'cs_test_a1' } });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveBeenCalledWith({ redirect: 'if_required', returnUrl: RETURN_URL, email: 'jenny@example.com' });
  });

  it('confirms without email when none is given', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'success', session: { id: 'cs_test_a1' } });

    await expect(confirmCheckoutActions(checkoutWith({ type: 'success', actions: { confirm } }), RETURN_URL)).resolves.toEqual({
      type: 'success',
      session: { id: 'cs_test_a1' },
    });
    expect(confirm).toHaveBeenCalledWith({ returnUrl: RETURN_URL, redirect: 'if_required' });
  });

  it('omits returnUrl and email when they are empty', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'success', session: {} });

    await confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), '');

    expect(confirm).toHaveBeenCalledWith({ redirect: 'if_required' });
  });

  it('retries without returnUrl when a session created with return_url rejects it with a thrown error', async () => {
    const confirm = vi.fn().mockRejectedValueOnce(new Error(RETURN_URL_CONFLICT_MESSAGE)).mockResolvedValueOnce({ type: 'success', session: {} });

    const result = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL, 'jenny@example.com');

    expect(result).toEqual({ type: 'success', session: {} });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenNthCalledWith(1, { redirect: 'if_required', returnUrl: RETURN_URL, email: 'jenny@example.com' });
    expect(confirm).toHaveBeenNthCalledWith(2, { redirect: 'if_required', email: 'jenny@example.com' });
  });

  it('retries without returnUrl when the conflict is returned as an error result', async () => {
    const confirm = vi
      .fn()
      .mockResolvedValueOnce({ type: 'error', error: { code: null, message: RETURN_URL_CONFLICT_MESSAGE } })
      .mockResolvedValueOnce({ type: 'success', session: {} });

    await expect(confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL)).resolves.toEqual({ type: 'success', session: {} });
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenNthCalledWith(2, { redirect: 'if_required' });
  });

  it('throws a recoverable card_error for a declined payment on an open session', async () => {
    const confirm = vi
      .fn()
      .mockResolvedValue({ type: 'error', error: { code: 'paymentFailed', message: 'Your card was declined.', paymentFailed: { declineCode: 'generic_decline' } } });

    const error = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL).catch(e => e);

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({ type: 'card_error', code: 'paymentFailed', message: 'Your card was declined.' });
    expect(isRecoverableConfirmError(error)).toBe(true);
  });

  it('throws a recoverable api_error for other confirm errors', async () => {
    const confirm = vi.fn().mockResolvedValue({ type: 'error', error: { code: null, message: 'An email address is required to confirm this Checkout Session.' } });

    const error = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL).catch(e => e);

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({
      type: 'api_error',
      code: 'checkout_session_error',
      message: 'An email address is required to confirm this Checkout Session.',
    });
    expect(isRecoverableConfirmError(error)).toBe(true);
  });

  it('does not retry a thrown error that is not the return_url conflict', async () => {
    const networkError = new Error('Network error');
    const confirm = vi.fn().mockRejectedValue(networkError);

    await expect(confirmCheckoutActions(checkoutWith({ type: 'success', actions: openActions(confirm) }), RETURN_URL)).rejects.toBe(networkError);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('throws a recoverable api_error without confirming when the actions cannot be loaded', async () => {
    const error = await confirmCheckoutActions(checkoutWith({ type: 'error', error: { code: null, message: 'Network error' } }), RETURN_URL).catch(e => e);

    expect(error).toMatchObject({ type: 'api_error', code: 'checkout_session_error', message: 'Network error' });
    expect(isRecoverableConfirmError(error)).toBe(true);
  });

  describe('a session that can no longer be paid', () => {
    const DECLINED = { type: 'error', error: { code: 'paymentFailed', message: 'Your card was declined.', paymentFailed: { declineCode: 'generic_decline' } } };
    const OTHER = { type: 'error', error: { code: null, message: 'This Checkout Session is no longer active.' } };

    const actionsWithStatus = (result: unknown, before: object, after: object = before) => {
      let status = before;
      const confirm = vi.fn().mockImplementation(async () => {
        status = after;

        return result;
      });

      return { confirm, actions: { confirm, getSession: vi.fn(() => ({ id: 'cs_test_a1', status })) } };
    };

    it.each([
      ['expired', { type: 'expired' }],
      ['complete', { type: 'complete', paymentStatus: 'paid' }],
    ])('throws an unrecoverable invalid_request_error without confirming when the session is already %s', async (status, sessionStatus) => {
      const { confirm, actions } = actionsWithStatus(OTHER, sessionStatus);
      const error = await confirmCheckoutActions(checkoutWith({ type: 'success', actions }), RETURN_URL).catch(e => e);

      expect(confirm).not.toHaveBeenCalled();
      expect(error).toMatchObject({ type: 'invalid_request_error', code: `checkout_session_${status}` });
      expect(isRecoverableConfirmError(error)).toBe(false);
    });

    it.each([
      ['expired', { type: 'expired' }],
      ['complete', { type: 'complete', paymentStatus: 'unpaid' }],
    ])('throws an unrecoverable invalid_request_error when the session is %s after a failed confirm', async (status, sessionStatus) => {
      const { actions } = actionsWithStatus(OTHER, { type: 'open' }, sessionStatus);
      const error = await confirmCheckoutActions(checkoutWith({ type: 'success', actions }), RETURN_URL).catch(e => e);

      expect(error).toMatchObject({ type: 'invalid_request_error', code: `checkout_session_${status}`, message: 'This Checkout Session is no longer active.' });
      expect(isRecoverableConfirmError(error)).toBe(false);
    });

    it('treats a decline as unrecoverable when the session expired with it', async () => {
      const { actions } = actionsWithStatus(DECLINED, { type: 'open' }, { type: 'expired' });
      const error = await confirmCheckoutActions(checkoutWith({ type: 'success', actions }), RETURN_URL).catch(e => e);

      expect(error).toMatchObject({ type: 'invalid_request_error', code: 'checkout_session_expired', message: 'Your card was declined.' });
      expect(isRecoverableConfirmError(error)).toBe(false);
    });

    it('keeps declines and other errors recoverable while the session stays open', async () => {
      const declined = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: actionsWithStatus(DECLINED, { type: 'open' }).actions }), RETURN_URL).catch(e => e);
      const other = await confirmCheckoutActions(checkoutWith({ type: 'success', actions: actionsWithStatus(OTHER, { type: 'open' }).actions }), RETURN_URL).catch(e => e);

      expect(declined).toMatchObject({ type: 'card_error', code: 'paymentFailed' });
      expect(other).toMatchObject({ type: 'api_error' });
      expect(isRecoverableConfirmError(declined)).toBe(true);
      expect(isRecoverableConfirmError(other)).toBe(true);
    });
  });
});
