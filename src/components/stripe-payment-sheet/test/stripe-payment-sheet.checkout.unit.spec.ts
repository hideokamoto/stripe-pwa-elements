import { checkoutIgnoredOptionKeys, toCheckoutDefaultValues, toCheckoutElementsOptions, toCheckoutPaymentElementOptions } from '../stripe-payment-sheet.checkout';

describe('toCheckoutPaymentElementOptions', () => {
  it('returns no options without payment sheet options', () => {
    expect(toCheckoutPaymentElementOptions(undefined)).toEqual({});
  });

  it('maps the layout and drops options the Checkout Payment Element does not take', () => {
    expect(
      toCheckoutPaymentElementOptions({
        paymentMethodLayout: 'horizontal',
        merchantDisplayName: 'Example Inc.',
        defaultBillingDetails: { name: 'Jenny', email: 'jenny@example.com' },
      }),
    ).toEqual({ layout: 'tabs' });
  });
});

describe('checkoutIgnoredOptionKeys', () => {
  it('returns nothing without options', () => {
    expect(checkoutIgnoredOptionKeys(undefined)).toEqual([]);
    expect(checkoutIgnoredOptionKeys({ paymentMethodLayout: 'vertical', style: 'alwaysLight', returnURL: 'https://example.com' })).toEqual([]);
  });

  it('lists the options a Checkout Session does not use, keeping the details prefilled through defaultValues', () => {
    expect(checkoutIgnoredOptionKeys({ merchantDisplayName: 'Example', defaultBillingDetails: { email: 'jenny@example.com', name: 'Jenny', address: { country: 'JP' } } })).toEqual(
      ['merchantDisplayName'],
    );
    expect(checkoutIgnoredOptionKeys({ defaultBillingDetails: { email: 'jenny@example.com' } })).toEqual([]);
  });

  it('lists name and address that cannot be prefilled because they lack a country', () => {
    expect(
      checkoutIgnoredOptionKeys({
        merchantDisplayName: 'Example',
        defaultBillingDetails: { name: 'Jenny', phone: '+81 90 1234 5678', address: { city: 'Tokyo', postalCode: '100-0001' } },
      }),
    ).toEqual(['defaultBillingDetails.address', 'defaultBillingDetails.name', 'merchantDisplayName']);
  });

  it('lists the billing details, shipping and wallet options that only intent mode supports', () => {
    expect(
      checkoutIgnoredOptionKeys({
        billingDetailsCollectionConfiguration: { email: 'always' },
        shippingDetails: { name: 'Jenny', address: { country: 'JP' } },
        enableApplePay: true,
        enableGooglePay: false,
      }),
    ).toEqual(['billingDetailsCollectionConfiguration', 'enableApplePay', 'enableGooglePay', 'shippingDetails']);
  });
});

describe('toCheckoutDefaultValues', () => {
  it('returns undefined without default billing details', () => {
    expect(toCheckoutDefaultValues(undefined)).toBeUndefined();
    expect(toCheckoutDefaultValues({})).toBeUndefined();
    expect(toCheckoutDefaultValues({ defaultBillingDetails: {} })).toBeUndefined();
  });

  it('maps email and phone to the Checkout Elements default values', () => {
    expect(toCheckoutDefaultValues({ defaultBillingDetails: { email: 'jenny@example.com', phone: '+81 90 1234 5678' } })).toEqual({
      email: 'jenny@example.com',
      phoneNumber: '+81 90 1234 5678',
    });
  });

  it('maps the billing address with the Stripe field names, keeping the country', () => {
    expect(
      toCheckoutDefaultValues({
        defaultBillingDetails: {
          name: 'Jenny',
          address: { country: 'JP', city: 'Tokyo', line1: '1-1 Chiyoda', postalCode: '100-0001', state: 'Tokyo' },
        },
      }),
    ).toEqual({
      billingAddress: {
        name: 'Jenny',
        address: { country: 'JP', city: 'Tokyo', line1: '1-1 Chiyoda', postal_code: '100-0001', state: 'Tokyo' },
      },
    });
  });

  it('drops the name and address when the address has no country', () => {
    expect(toCheckoutDefaultValues({ defaultBillingDetails: { name: 'Jenny', address: { city: 'Tokyo' } } })).toBeUndefined();
    expect(toCheckoutDefaultValues({ defaultBillingDetails: { email: 'jenny@example.com', name: 'Jenny', address: { city: 'Tokyo' } } })).toEqual({
      email: 'jenny@example.com',
    });
  });
});

describe('toCheckoutElementsOptions', () => {
  it('returns undefined without a style', () => {
    expect(toCheckoutElementsOptions(undefined)).toBeUndefined();
    expect(toCheckoutElementsOptions({ merchantDisplayName: 'Example' })).toBeUndefined();
  });

  it('passes the style as the appearance', () => {
    expect(toCheckoutElementsOptions({ style: 'alwaysDark' })).toEqual({ appearance: { theme: 'night' } });
  });
});
