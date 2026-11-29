import { describe, expect, it } from 'vitest';
import { wipIsShown } from './wip';

describe('wipIsShown', () => {
  it('shows work in progress in dev and hides it in production', () => {
    expect(wipIsShown(null, true)).toBe(true);
    expect(wipIsShown(null, false)).toBe(false);
  });

  it('follows the choice stored in the browser, whichever build it is', () => {
    expect(wipIsShown('true', false)).toBe(true);
    expect(wipIsShown('false', true)).toBe(false);
  });
});
