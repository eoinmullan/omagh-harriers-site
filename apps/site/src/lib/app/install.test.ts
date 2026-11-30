import { describe, expect, it } from 'vitest';
import { installGuide, offersGetTheApp, type InstallContext } from './install';

const phone: InstallContext = { inApp: false, dismissed: false, asked: false, isApple: false, hasTouch: true, canPrompt: false };

describe('installGuide', () => {
  it('tells an iPhone to use the Share sheet', () => {
    const guide = installGuide({ ...phone, isApple: true });

    expect(guide).toBe('share-sheet');
  });

  it("offers a button on a phone whose browser has an install prompt", () => {
    const guide = installGuide({ ...phone, canPrompt: true });

    expect(guide).toBe('prompt');
  });

  it('says nothing on a phone with neither', () => {
    const guide = installGuide(phone);

    expect(guide).toBe('none');
  });

  it('says nothing once the app is installed and opened', () => {
    const guide = installGuide({ ...phone, isApple: true, inApp: true });

    expect(guide).toBe('none');
  });

  it('says nothing once dismissed', () => {
    const guide = installGuide({ ...phone, canPrompt: true, dismissed: true });

    expect(guide).toBe('none');
  });

  it('says nothing on a desktop, even one with an install prompt', () => {
    const guide = installGuide({ ...phone, hasTouch: false, canPrompt: true });

    expect(guide).toBe('none');
  });

  it('shows again when asked for, even once dismissed', () => {
    const guide = installGuide({ ...phone, isApple: true, dismissed: true, asked: true });

    expect(guide).toBe('share-sheet');
  });

  it("points to the browser's menu when asked for on a phone with no install prompt", () => {
    const guide = installGuide({ ...phone, asked: true });

    expect(guide).toBe('browser-menu');
  });

  it('prefers the install prompt to the menu when asked for', () => {
    const guide = installGuide({ ...phone, canPrompt: true, asked: true });

    expect(guide).toBe('prompt');
  });

  it('says nothing on a desktop, even when asked', () => {
    const guide = installGuide({ ...phone, hasTouch: false, asked: true });

    expect(guide).toBe('none');
  });
});

describe('offersGetTheApp', () => {
  it('offers the link on a phone once the guide has been dismissed', () => {
    const offered = offersGetTheApp({ ...phone, canPrompt: true, dismissed: true });

    expect(offered).toBe(true);
  });

  it('offers the link on a phone whose browser has no install prompt', () => {
    const offered = offersGetTheApp(phone);

    expect(offered).toBe(true);
  });

  it("doesn't offer it while the guide is already showing", () => {
    const offered = offersGetTheApp({ ...phone, isApple: true });

    expect(offered).toBe(false);
  });

  it("doesn't offer it inside the app", () => {
    const offered = offersGetTheApp({ ...phone, inApp: true, dismissed: true });

    expect(offered).toBe(false);
  });

  it("doesn't offer it on a desktop", () => {
    const offered = offersGetTheApp({ ...phone, hasTouch: false });

    expect(offered).toBe(false);
  });
});
