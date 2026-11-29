// The two things the site asks of Stripe, over its HTTP API with fetch. The
// Node library would be one more dependency to keep working on a Worker, for
// one call and one signature check.

const STRIPE_API = 'https://api.stripe.com/v1';

export interface StripeKeys {
  secretKey: string | undefined;
  webhookSecret: string | undefined;
}

// A secret arrives on the Cloudflare runtime, not in import.meta.env, as the
// service-role key does (lib/supabase/admin.ts).
export function stripeKeys(locals: App.Locals): StripeKeys {
  const env = locals.runtime?.env;
  return {
    secretKey: env?.STRIPE_SECRET_KEY ?? import.meta.env.STRIPE_SECRET_KEY,
    webhookSecret: env?.STRIPE_WEBHOOK_SECRET ?? import.meta.env.STRIPE_WEBHOOK_SECRET,
  };
}

export type CreatedCheckout = { url: string } | { failure: string };

// The idempotency key makes a double click open one Checkout, not two.
export async function createCheckoutSession(secretKey: string, form: URLSearchParams, idempotencyKey: string): Promise<CreatedCheckout> {
  let response: Response;
  try {
    response = await fetch(`${STRIPE_API}/checkout/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': idempotencyKey,
      },
      body: form,
    });
  } catch (error) {
    return { failure: error instanceof Error ? error.message : String(error) };
  }
  const body = (await response.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
  if (!response.ok || !body.url) return { failure: body.error?.message ?? `Stripe answered ${response.status}` };
  return { url: body.url };
}
