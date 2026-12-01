import type { ReactNode } from 'react';
import type { SectionKey } from '../../lib/app/sections';
import { SectionSwitcher } from '../app/SectionSwitcher';

// One frame for every screen, so the gutters never shift as the app moves
// between them. In the app its header has the logo and, on the main screen,
// the switcher (`switcher`, naming the section it's in). In a browser that
// row hides: OfflineSectionLayout.astro draws the site's nav and the section
// bar above, as Layout.astro does for Home and Admin.
export function Screen({
  children,
  title,
  switcher,
  status,
  logo = '/registrar/logo.jpg',
}: {
  children: ReactNode;
  title?: string;
  switcher?: SectionKey;
  /** Beside the title, such as whether the phone's writes have landed. */
  status?: ReactNode;
  /** Each offline section serves its own copy, so its worker keeps it. */
  logo?: string;
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-8">
      <header>
        <div className="app-only flex items-center justify-between gap-4">
          {/* Served from /registrar/, so the service worker keeps it for a
              phone opened with no signal. */}
          <img src={logo} alt="Omagh Harriers" width={428} height={167} className="h-8 w-auto" />
          {switcher && <SectionSwitcher current={switcher} />}
        </div>
        {title && (
          <div className="flex items-center [.in-app_&]:mt-4 justify-between gap-4">
            <h1 className="text-3xl font-bold text-white">{title}</h1>
            {status}
          </div>
        )}
      </header>
      {children}
    </main>
  );
}

// Every tap target comes through here or matches it: at least 3.5rem tall, high
// contrast, no precision required. Cold fingers, floodlights, rain.
export function BigButton({
  children,
  onClick,
  href,
  tone = 'primary',
  disabled,
  submit = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  /** Submits the form it sits in, so the keyboard's Go key works too. */
  submit?: boolean;
  /**
   * `outline` is for an action that sits beside things to pick, such as the
   * session list's "Create a new session": transparent, so the sessions are
   * the only filled cards on the screen.
   */
  tone?: 'primary' | 'quiet' | 'outline';
  disabled?: boolean;
}) {
  const tones = {
    primary: 'bg-neutral-100 text-black active:bg-neutral-300',
    quiet: 'border border-neutral-800 bg-neutral-900 text-neutral-100 active:bg-neutral-800',
    outline: 'border border-neutral-700 bg-transparent text-neutral-200 active:bg-neutral-900',
  };
  const shared = `flex min-h-14 w-full items-center justify-center rounded-xl px-5 text-lg font-semibold transition-colors disabled:opacity-50 ${tones[tone]}`;

  if (href) {
    return (
      <a href={href} className={shared}>
        {children}
      </a>
    );
  }

  return (
    <button type={submit ? 'submit' : 'button'} onClick={onClick} disabled={disabled} className={shared}>
      {children}
    </button>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-3 text-base text-neutral-300">
      {children}
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-red-950 px-4 py-3 text-base text-red-200">
      {children}
    </p>
  );
}
