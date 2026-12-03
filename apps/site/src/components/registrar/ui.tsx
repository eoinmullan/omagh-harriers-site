import type { ReactNode } from 'react';
import type { SectionKey } from '../../lib/app/sections';
import { SectionSwitcher } from '../app/SectionSwitcher';

// One frame for every screen, so the gutters never shift as the app moves
// between them. In the app it has the club app's header (AppHeader), with the
// switcher on the main screen (`switcher`, naming the section it's in). In a
// browser OfflineSectionLayout.astro draws the site's nav and the section bar
// above instead, as Layout.astro does for Home and Admin.
export function Screen({
  children,
  title,
  switcher,
  status,
  logo = '/registrar/logo.jpg',
  startupReady = true,
}: {
  children: ReactNode;
  title?: string;
  switcher?: SectionKey;
  /** Beside the title, such as whether the phone's writes have landed. */
  status?: ReactNode;
  /** Each offline section serves its own copy, so its worker keeps it. */
  logo?: string;
  startupReady?: boolean;
}) {
  return (
    <>
      <AppHeader logo={logo} switcher={switcher} />
      <main data-startup-ready={startupReady ? '' : undefined} className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-8">
        {title && (
          <header className="flex items-center justify-between gap-4">
            <h1 className="text-3xl font-bold text-white">{title}</h1>
            {status}
          </header>
        )}
        {children}
      </main>
    </>
  );
}

// The club app's header, in the app only, drawn to match the one SiteNav.astro
// gives Home and Admin there: the same height, gutters, logo and switcher, so
// switching section never moves them. Change one, change the other. The logo
// is yellow by SiteNav's duotone filter, which OfflineSectionLayout.astro puts
// on the page.
function AppHeader({ logo, switcher }: { logo: string; switcher?: SectionKey }) {
  return (
    <header className="app-only bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          {/* Served from the section's own folder, so its worker keeps it
              for a phone opened with no signal. */}
          <a href="/members" className="flex items-center">
            <img src={logo} alt="Omagh Harriers AC, Home" width={428} height={167} className="logo-duotone h-12 w-auto" />
          </a>
          {switcher && <SectionSwitcher current={switcher} />}
        </div>
      </div>
    </header>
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
