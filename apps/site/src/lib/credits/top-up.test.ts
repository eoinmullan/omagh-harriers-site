import { describe, expect, it } from 'vitest';
import { checkoutForm, idempotencyKeyFor, offersCardTopUp, planTopUp, topUpFromCheckout, type CheckoutSession } from './top-up';

const paidSession: CheckoutSession = {
  id: 'cs_test_1',
  payment_status: 'paid',
  currency: 'gbp',
  amount_total: 2000,
  metadata: { principal_id: 'account-1', login_id: 'login-1' },
};

describe('offersCardTopUp', () => {
  it('offers a top-up to an account that can take credit when Stripe is set up', () => {
    const offered = offersCardTopUp({ canAddCredit: true, stripeSecretKey: 'rk_live_x' });

    expect(offered).toBe(true);
  });

  it('offers nothing while Stripe has no key', () => {
    const offered = offersCardTopUp({ canAddCredit: true, stripeSecretKey: undefined });

    expect(offered).toBe(false);
  });

  it('offers nothing while the key is empty', () => {
    const offered = offersCardTopUp({ canAddCredit: true, stripeSecretKey: '' });

    expect(offered).toBe(false);
  });

  it('offers nothing to an account that cannot take credit', () => {
    const offered = offersCardTopUp({ canAddCredit: false, stripeSecretKey: 'rk_live_x' });

    expect(offered).toBe(false);
  });
});

describe('planTopUp', () => {
  it('accepts an amount on offer', () => {
    const plan = planTopUp({ amount: '2000', canAddCredit: true });

    expect(plan).toEqual({ amountPence: 2000 });
  });

  it('refuses an amount that is not on offer', () => {
    const plan = planTopUp({ amount: '1500', canAddCredit: true });

    expect(plan).toEqual({ problem: 'Choose £10, £20 or £40.' });
  });

  it('refuses something that is not a number', () => {
    const plan = planTopUp({ amount: '', canAddCredit: true });

    expect('problem' in plan).toBe(true);
  });

  it('refuses an account nobody on is a member of', () => {
    const plan = planTopUp({ amount: '1000', canAddCredit: false });

    expect(plan).toEqual({ problem: "Nobody on your account is a member at the moment, so it can't take more credit." });
  });
});

describe('checkoutForm', () => {
  const request = { amountPence: 1000, accountId: 'account-1', loginId: 'login-1', email: 'pat@example.com', origin: 'https://example.org' };

  it('asks for one payment of the amount in pounds sterling', () => {
    const form = checkoutForm(request);

    expect(form.get('mode')).toBe('payment');
    expect(form.get('line_items[0][price_data][currency]')).toBe('gbp');
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('1000');
    expect(form.get('line_items[0][quantity]')).toBe('1');
  });

  it('names the account and the login on the session and on the payment', () => {
    const form = checkoutForm(request);

    expect(form.get('metadata[principal_id]')).toBe('account-1');
    expect(form.get('metadata[login_id]')).toBe('login-1');
    expect(form.get('payment_intent_data[metadata][principal_id]')).toBe('account-1');
    expect(form.get('client_reference_id')).toBe('account-1');
  });

  it('comes back to the site, with the session for the success page', () => {
    const form = checkoutForm(request);

    expect(form.get('success_url')).toBe('https://example.org/members/topup/success?session_id={CHECKOUT_SESSION_ID}');
    expect(form.get('cancel_url')).toBe('https://example.org/members/topup?cancelled=yes');
  });

  it('fills in the email when there is one', () => {
    expect(checkoutForm(request).get('customer_email')).toBe('pat@example.com');
    expect(checkoutForm({ ...request, email: undefined }).has('customer_email')).toBe(false);
  });
});

describe('topUpFromCheckout', () => {
  it('records a paid session as a card top-up for the account', () => {
    const outcome = topUpFromCheckout(paidSession);

    expect(outcome).toEqual({
      row: {
        principal_id: 'account-1',
        amount_pence: 2000,
        type: 'top_up_stripe',
        idempotency_key: 'stripe:cs_test_1',
        created_by: 'login-1',
      },
    });
  });

  it('keys the row on the Checkout session, so every event for it writes one row', () => {
    const outcome = topUpFromCheckout(paidSession);

    expect('row' in outcome && outcome.row.idempotency_key).toBe(idempotencyKeyFor('cs_test_1'));
  });

  it('ignores a session that has not been paid yet', () => {
    const outcome = topUpFromCheckout({ ...paidSession, payment_status: 'unpaid' });

    expect(outcome).toEqual({ ignored: 'payment is unpaid' });
  });

  it('ignores another currency', () => {
    const outcome = topUpFromCheckout({ ...paidSession, currency: 'eur' });

    expect('ignored' in outcome).toBe(true);
  });

  it('ignores a session with no amount', () => {
    const outcome = topUpFromCheckout({ ...paidSession, amount_total: 0 });

    expect('ignored' in outcome).toBe(true);
  });

  it('ignores a session that names no account, such as one made in the dashboard', () => {
    const outcome = topUpFromCheckout({ ...paidSession, metadata: {} });

    expect(outcome).toEqual({ ignored: 'no account in metadata' });
  });

  it('records nobody as the payer when the login is missing', () => {
    const outcome = topUpFromCheckout({ ...paidSession, metadata: { principal_id: 'account-1' } });

    expect('row' in outcome && outcome.row.created_by).toBeNull();
  });
});
