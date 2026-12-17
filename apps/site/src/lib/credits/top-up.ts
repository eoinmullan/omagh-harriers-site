import type { CreditTransactionInsert } from '../supabase/types';
import { cashLabel } from './cash-label';

// Topping up training credit by card through Stripe Checkout (Phase 4). The
// page asks planTopUp whether to offer it and builds Stripe's request with
// checkoutForm; the webhook hands Stripe's Checkout session to
// topUpFromCheckout and writes the row it gets back. Nothing else decides.

// Pending final confirmation from the committee.
export const TOP_UP_AMOUNTS_PENCE = [1000, 2000, 4000] as const;

export const CHECKOUT_EVENTS_THAT_PAY = ['checkout.session.completed', 'checkout.session.async_payment_succeeded'] as const;

export type TopUpPlan = { amountPence: number } | { problem: string };

// Card top-ups are switched on by giving Pages a Stripe key, and off by
// taking it away: with no key, Home offers no button.
export function offersCardTopUp(account: { canAddCredit: boolean; stripeSecretKey: string | undefined }): boolean {
  return account.canAddCredit && Boolean(account.stripeSecretKey);
}

export function planTopUp(request: { amount: string; canAddCredit: boolean }): TopUpPlan {
  if (!request.canAddCredit) {
    return { problem: "Nobody on your account is a member at the moment, so it can't take more credit." };
  }
  const amountPence = Number(request.amount);
  if (!TOP_UP_AMOUNTS_PENCE.some((offered) => offered === amountPence)) {
    return { problem: `Choose ${amountChoices()}.` };
  }
  return { amountPence };
}

export interface CheckoutRequest {
  amountPence: number;
  accountId: string;
  loginId: string;
  email: string | undefined;
  origin: string;
}

/** Stripe's create-a-Checkout-session parameters, form encoded. */
export function checkoutForm(request: CheckoutRequest): URLSearchParams {
  const metadata = { principal_id: request.accountId, login_id: request.loginId };
  const form = new URLSearchParams({
    mode: 'payment',
    client_reference_id: request.accountId,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'gbp',
    'line_items[0][price_data][unit_amount]': String(request.amountPence),
    'line_items[0][price_data][product_data][name]': 'Training credit',
    'line_items[0][price_data][product_data][description]': 'Omagh Harriers training sessions',
    success_url: `${request.origin}/members/topup/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${request.origin}/members/topup?cancelled=yes`,
  });
  for (const [key, value] of Object.entries(metadata)) {
    form.set(`metadata[${key}]`, value);
    form.set(`payment_intent_data[metadata][${key}]`, value);
  }
  if (request.email) form.set('customer_email', request.email);
  return form;
}

/** The parts of a Stripe Checkout session the ledger needs. */
export interface CheckoutSession {
  id: string;
  payment_status: string;
  currency: string | null;
  amount_total: number | null;
  metadata: Record<string, string> | null;
}

export type CheckoutOutcome = { row: CreditTransactionInsert } | { ignored: string };

// Keyed on the Checkout session, not the event: one payment can arrive as more
// than one event ("completed", then "async payment succeeded"), and a resent
// event is a new delivery of the same one. Either way the unique index on
// idempotency_key keeps it to one row.
export function idempotencyKeyFor(checkoutSessionId: string): string {
  return `stripe:${checkoutSessionId}`;
}

// Once Stripe says a payment is paid the money has been taken, so it is
// recorded even if the account has lapsed since Checkout opened: the credit
// still pays for sessions, or the committee refunds it. Refusing it would
// leave money in Stripe that the ledger never heard of.
export function topUpFromCheckout(session: CheckoutSession): CheckoutOutcome {
  if (session.payment_status !== 'paid') return { ignored: `payment is ${session.payment_status}` };
  if (session.currency !== 'gbp') return { ignored: `currency is ${session.currency}` };
  if (!session.amount_total || session.amount_total <= 0) return { ignored: 'no amount' };
  const accountId = session.metadata?.principal_id;
  if (!accountId) return { ignored: 'no account in metadata' };

  return {
    row: {
      principal_id: accountId,
      amount_pence: session.amount_total,
      type: 'top_up_stripe',
      idempotency_key: idempotencyKeyFor(session.id),
      created_by: session.metadata?.login_id || null,
    },
  };
}

function amountChoices(): string {
  const labels = TOP_UP_AMOUNTS_PENCE.map(cashLabel);
  return `${labels.slice(0, -1).join(', ')} or ${labels.at(-1)}`;
}
