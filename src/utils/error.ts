import { StripeError } from '@stripe/stripe-js';

/**
 * Read a user-facing message from a caught value (Error, Stripe error object, or unknown).
 */
export const errorMessageFromUnknown = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'object' && error != null && 'message' in error) {
    try {
      const message = (error as { message?: unknown }).message;

      if (typeof message === 'string' && message !== '') {
        return message;
      }
    } catch {
      // A hostile or buggy `message` getter: fall back below.
    }
  }

  return String(error);
};

export class StripeAPIError extends Error {
  code: string;
  docUrl: string;
  message: string;
  param: string;
  requestLogUrl: string;
  type: string;

  constructor(error: StripeError) {
    super(error.message);
    this.code = error.code;
    this.docUrl = error.doc_url;
    this.message = error.message;
    this.param = error.param;
    this.requestLogUrl = error.request_log_url;
    this.type = error.type;
  }
}
