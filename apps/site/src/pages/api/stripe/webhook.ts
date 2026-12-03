import type { APIRoute } from 'astro';
import { createSupabaseAdminClientFromLocals } from '../../../lib/supabase/admin';
import { CHECKOUT_EVENTS_THAT_PAY, topUpFromCheckout, type CheckoutSession } from '../../../lib/credits/top-up';
import { isSignedByStripe } from '../../../lib/stripe/signature';
import { stripeKeys } from '../../../lib/stripe/api';
import { nudgeTheRegistrarApp } from '../../../lib/training/admin-nudge';

// Stripe tells the site a card top-up is paid (Phase 4). This is the only
// place a top_up_stripe row is written. Outside /members and /admin, so the
// middleware lets Stripe in; the signature is the gate.
//
// Stripe retries anything but a 2xx for three days, so a failure to write
// answers 500 and the payment arrives again. A repeat of one already written
// hits the unique idempotency_key and answers 200.
//
// A recorded top-up nudges the registrar app, so a parent who pays at the
// gate shows on the registrar's phone within a second, not at its next poll.

const UNIQUE_VIOLATION = '23505';

export const POST: APIRoute = async (context) => {
  const { webhookSecret } = stripeKeys(context.locals);
  if (!webhookSecret) return new Response('Webhook secret not set', { status: 500 });

  const payload = await context.request.text();
  const signed = await isSignedByStripe(payload, context.request.headers.get('stripe-signature'), webhookSecret, Math.floor(Date.now() / 1000));
  if (!signed) return new Response('Bad signature', { status: 400 });

  const event = JSON.parse(payload) as { id: string; type: string; data: { object: CheckoutSession } };
  if (!(CHECKOUT_EVENTS_THAT_PAY as readonly string[]).includes(event.type)) return new Response('Not a payment', { status: 200 });

  const outcome = topUpFromCheckout(event.data.object);
  if ('ignored' in outcome) return new Response(`Ignored: ${outcome.ignored}`, { status: 200 });

  const adminClient = createSupabaseAdminClientFromLocals(context.locals);
  const { error } = await adminClient.from('credit_transactions').insert(outcome.row);
  if (error?.code === UNIQUE_VIOLATION) return new Response('Already recorded', { status: 200 });
  if (error) {
    console.error('Card top-up not recorded', event.id, error.message);
    return new Response('Not recorded', { status: 500 });
  }
  await nudgeTheRegistrarApp(adminClient);
  return new Response('Recorded', { status: 200 });
};
