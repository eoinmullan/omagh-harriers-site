import { describe, expect, it } from 'vitest';
import { isSignedByStripe, stripeSignatureHeader } from './signature';

const secret = 'whsec_test_secret';
const payload = '{"id":"evt_1","type":"checkout.session.completed"}';
const now = 1_800_000_000;

describe('isSignedByStripe', () => {
  it('accepts a body signed with the secret just now', async () => {
    const header = await stripeSignatureHeader(payload, secret, now);

    expect(await isSignedByStripe(payload, header, secret, now)).toBe(true);
  });

  it('refuses a body that was changed after signing', async () => {
    const header = await stripeSignatureHeader(payload, secret, now);

    expect(await isSignedByStripe(payload.replace('evt_1', 'evt_2'), header, secret, now)).toBe(false);
  });

  it('refuses a signature made with another secret', async () => {
    const header = await stripeSignatureHeader(payload, 'whsec_other', now);

    expect(await isSignedByStripe(payload, header, secret, now)).toBe(false);
  });

  it('refuses a signature more than five minutes old', async () => {
    const header = await stripeSignatureHeader(payload, secret, now - 301);

    expect(await isSignedByStripe(payload, header, secret, now)).toBe(false);
  });

  it('accepts any one of several v1 signatures, as during a secret roll', async () => {
    const good = await stripeSignatureHeader(payload, secret, now);
    const header = `t=${now},v1=${'0'.repeat(64)},${good.split(',')[1]}`;

    expect(await isSignedByStripe(payload, header, secret, now)).toBe(true);
  });

  it('refuses a missing or malformed header, or no secret', async () => {
    const header = await stripeSignatureHeader(payload, secret, now);

    expect(await isSignedByStripe(payload, null, secret, now)).toBe(false);
    expect(await isSignedByStripe(payload, 'v1=abc', secret, now)).toBe(false);
    expect(await isSignedByStripe(payload, header, '', now)).toBe(false);
  });
});
