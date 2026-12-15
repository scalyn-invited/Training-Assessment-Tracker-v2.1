'use client';
import { learningWorkspace } from './learning-workspace';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ThemePicker, type Brand } from './brand-header';
import { OverviewIcon } from './overview-icon';
import { ClientsIcon } from './clients-icon';
import { PeopleIcon } from './people-icon';
import { AuditIcon } from './audit-icon';
import { Dialog } from './ui/dialog';
import { WorkspacePopover } from './workspace-popover';
import { ShellFocusFrame } from './shell-focus-frame';
import type { Context } from './auth-ui';
import { Icon } from './workspace-icon';
import { Button } from './ui/controls';
import styles from '../platform/overview.module.css';
import { globalAdminsHref } from './people-directory-navigation';
import shared from './ui/application-shell.module.css';
import loading from './ui/loading-state.module.css';
import { DevUserSwitcher, DevSessionChangeGuard } from './dev-user-switcher';
import devStyles from './ui/dev-user-switcher.module.css';

const groupedIcons: Record<string, string> = {
  home: 'Home',
  book: 'MenuBook',
  check: 'Checklist',
  bell: 'Notifications',
  users: 'Group',
  settings: 'Settings',
};

type Props = {
  context: Context;
  pathname: string;
  platform: boolean;
  themeClientId?: string;
  navigationBusy: boolean;
  activePage?: 'overview' | 'clients' | 'people' | 'audit' | 'settings';
  children: ReactNode;
  name: string;
  environment?: string;
  authMode?: string | null;
  brand: Brand | null;
  storageKey: string;
  reload: () => void;
  logout: () => void;
  signingOut: boolean;
  /** Persistent layout keeps route children in one fixed div; pages own main. */
  frame?: 'ready' | 'neutral' | 'standalone';
  themePending?: boolean;
};

export function ApplicationShell({
  context,
  pathname,
  platform,
  themeClientId,
  navigationBusy,
  activePage,
  children,
  name,
  environment,
  authMode,
  brand,
  storageKey,
  reload,
  logout,
  signingOut,
  frame,
  themePending = false,
}: Props) {
  const decorated = !frame || frame === 'ready';
  const [devSwitchOpen, setDevSwitchOpen] = useState(false);
  const devSwitchTrigger = useRef<HTMLButtonElement>(null);
  const devBannerTrigger = useRef<HTMLButtonElement>(null);
  const devSwitchFromMenu = useRef(false);
  const coordinator = !platform && learningWorkspace(context) === 'coordinator';
  const coordinatorShell =
    (pathname === '/enrolments' ||
      pathname === '/dashboard' ||
      pathname === '/dashboard/learners' ||
      pathname.startsWith('/dashboard/learners/')) &&
    coordinator;
  const standalone = frame === 'standalone';
  const menu = useRef<HTMLDialogElement>(null);
  const workspaceName = platform ? 'Platform administration' : 'Learning workspace';
  const switchLabel = platform ? 'Workspace' : 'Client';
  const switchName = platform ? workspaceName : (context.client?.name ?? 'Choose your client');
  const home = platform ? '/platform' : '/dashboard';
  const canManageAccounts = Boolean(context.user?.global_admin || context.canAdmin);
  const clientAdmin = !platform && learningWorkspace(context) === 'admin';
  const grouped = clientAdmin || coordinator;
  const [plansHash, setPlansHash] = useState(false);
  useEffect(() => {
    if (!clientAdmin || pathname !== '/dashboard') return;
    const sync = () => setPlansHash(window.location.hash === '#learning-plans');
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [clientAdmin, pathname]);
  const HomeLink = clientAdmin && pathname === '/dashboard' && plansHash ? 'a' : Link;
  const learningLinks = [
    ...(context.user?.global_admin && !coordinator
      ? [{ href: '/platform', label: 'Platform administration', icon: 'grid' }]
      : []),
    { href: '/dashboard', label: 'Overview', icon: 'home' },
    {
      href:
        learningWorkspace(context) === 'coordinator' ? '/enrolments' : '/dashboard#learning-plans',
      label: 'Learning plans',
      icon: 'book',
    },
    ...(context.canCoordinate && !coordinator
      ? [
          { href: '/dashboard/learners', label: 'My Learners', icon: 'users' },
          { href: '/learning-reviews', label: 'Review queue', icon: 'check' },
        ]
      : []),
    { href: '/assessments', label: 'Assessments', icon: 'check' },
    { href: '/notifications', label: 'Updates', icon: 'bell' },
  ];
  const manageLinks = [
    coordinator
      ? { href: '/dashboard/learners', label: 'My Learners', icon: 'users' }
      : { href: '/people', label: 'People', icon: 'users' },
    { href: '/settings/appearance', label: 'Settings', icon: 'settings' },
  ];
  const otherLinks = [
    ...(context.canAdmin
      ? [
          { href: '/people', label: 'People', icon: 'users' },
          { href: '/administration', label: 'Administration', icon: 'grid' },
          { href: '/accounts', label: 'Account access', icon: 'shield' },
          { href: '/settings/ai', label: 'AI settings', icon: 'spark' },
        ]
      : []),
    { href: '/settings/appearance', label: 'Appearance', icon: 'settings' },
    ...(authMode === 'local_password'
      ? [{ href: '/account/security', label: 'Account security', icon: 'shield' }]
      : []),
  ];
  const groups = grouped
    ? [
        { title: 'Learn', links: learningLinks },
        { title: 'Manage', links: manageLinks },
      ]
    : [{ title: '', links: [...learningLinks, ...otherLinks] }];
  function isCurrent(href: string) {
    if (href === '/dashboard#learning-plans') {
      return (
        (clientAdmin && pathname === '/dashboard' && plansHash) ||
        pathname === '/enrolments' ||
        pathname.startsWith('/enrolments/')
      );
    }
    if (clientAdmin && href === '/dashboard') return pathname === href && !plansHash;
    if (grouped && href === '/settings/appearance') return pathname.startsWith('/settings/');
    const matchChildren = grouped
      ? href !== '/dashboard'
      : href === '/people' || href === '/dashboard/learners';
    return pathname === href || (matchChildren && pathname.startsWith(href + '/'));
  }
  function learningNavigation(mobile = false) {
    return (
      <nav
        className={styles.navigation + (mobile ? ' ' + shared.menuLinks : '')}
        aria-label={mobile ? 'Mobile learning navigation' : 'Main navigation'}
      >
        {groups.map(({ title, links }) => (
          <Fragment key={title}>
            {title && <h2 className={shared.sectionLabel}>{title}</h2>}
            {links.map((item) => {
              const plans = item.href === '/dashboard#learning-plans';
              const current = isCurrent(item.href);
              // Native fragment navigation reveals the closed dashboard disclosure.
              const Anchor =
                item.href === '/dashboard'
                  ? HomeLink
                  : clientAdmin && pathname === '/dashboard' && plans
                    ? 'a'
                    : Link;
              return (
                <Anchor
                  key={item.href}
                  href={item.href}
                  aria-current={current ? 'page' : undefined}
                  onClick={() => menu.current?.close()}
                >
                  {grouped ? (
                    <span
                      aria-hidden="true"
                      className={shared.navIcon}
                      style={{
                        maskImage: `url("/client-workspace/Nav${groupedIcons[item.icon]}.svg")`,
                      }}
                    />
                  ) : (
                    <Icon name={item.icon} />
                  )}
                  <span>{item.label}</span>
                </Anchor>
              );
            })}
          </Fragment>
        ))}
      </nav>
    );
  }

  const settings = useRef<HTMLDialogElement>(null);
  const brandName = brand?.mode === 'cerebru' ? 'Cerebru' : (brand?.displayName ?? 'Scalyn');
  const customLogo = brand?.logo && brand.logo !== '/images/scalyn-opc-logo.png';

  function navigation(mobile = false) {
    return (
      <nav
        className={mobile ? styles.bottomNav : styles.navigation}
        aria-label={mobile ? 'Mobile platform navigation' : 'Main navigation'}
      >
        <Link href="/platform" aria-current={activePage === 'overview' ? 'page' : undefined}>
          {activePage === 'overview' ? (
            <OverviewIcon name="overview" />
          ) : (
            <ClientsIcon name="overview-inactive" />
          )}
          <span>Overview</span>
        </Link>
        <Link href="/platform/clients" aria-current={activePage === 'clients' ? 'page' : undefined}>
          {activePage === 'clients' ? (
            <ClientsIcon name="clients-active" />
          ) : (
            <OverviewIcon name="clients" />
          )}
          <span>Clients</span>
        </Link>
        <Link
          href="/platform/people"
          aria-label="People & access"
          aria-current={activePage === 'people' ? 'page' : undefined}
        >
          {activePage === 'people' ? (
            <PeopleIcon name="people-active" />
          ) : (
            <OverviewIcon name="people" />
          )}
          <span>{mobile ? 'People' : 'People & access'}</span>
        </Link>
        <Link
          href="/platform/audit"
          aria-label="Audit log"
          aria-current={activePage === 'audit' ? 'page' : undefined}
        >
          {activePage === 'audit' ? (
            <AuditIcon name="audit-active" />
          ) : (
            <OverviewIcon name="audit" />
          )}
          <span>{mobile ? 'Audit' : 'Audit log'}</span>
        </Link>
        <Link
          href="/platform/settings"
          aria-current={activePage === 'settings' ? 'page' : undefined}
        >
          {activePage === 'settings' ? (
            <img src="/images/settings/settings-active.svg" alt="" aria-hidden="true" />
          ) : (
            <OverviewIcon name="settings" />
          )}
          <span>Settings</span>
        </Link>
      </nav>
    );
  }
  function themePicker() {
    return (
      <ThemePicker
        brand={themePending ? null : brand}
        client={themeClientId}
        csrf={context.csrf}
        storageKey={storageKey}
        reload={reload}
        icon={<OverviewIcon name="moon" />}
      />
    );
  }
  return (
    <ShellFocusFrame
      className={standalone ? undefined : styles.shell}
      data-shell-frame={frame}
      data-application-shell={standalone ? undefined : platform ? 'platform' : 'learning'}
    >
      <aside
        className={styles.sidebar}
        style={standalone ? { display: 'none' } : undefined}
        aria-label={
          decorated ? (platform ? 'Platform workspace' : 'Learning workspace') : 'Workspace'
        }
      >
        {decorated && (
          <>
            <HomeLink href={home} className={styles.brand} aria-label={`${brandName} — Overview`}>
              <span className={styles.brandMark}>
                {customLogo ? (
                  <img src={brand!.logo!} alt="" />
                ) : (
                  brandName.slice(0, 1).toUpperCase()
                )}
              </span>
              <span className={styles.brandCopy}>
                <strong>{brandName}</strong>
                <small>{brand?.appName ?? 'Assessment Training Tracker'}</small>
              </span>
            </HomeLink>
            {brand?.mode === 'co-branded' && <p className={shared.coBrand}>Part of Cerebru</p>}
            <WorkspacePopover
              label={switchLabel + ' ' + switchName}
              triggerContent={
                <>
                  <span className={styles.workspaceIcon}>
                    <OverviewIcon name={platform ? 'workspace' : 'clients'} />
                  </span>
                  <span className={styles.workspaceCopy}>
                    <small>{switchLabel}</small>
                    <strong>{switchName}</strong>
                  </span>
                  <OverviewIcon name="switch" />
                </>
              }
            >
              {context.user?.global_admin && (
                <Link href="/platform" aria-current={platform ? 'page' : undefined}>
                  Platform administration
                </Link>
              )}
              <HomeLink href="/dashboard">Learning workspace</HomeLink>
              {coordinator && (
                <Link
                  href="/learning-reviews"
                  aria-current={isCurrent('/learning-reviews') ? 'page' : undefined}
                >
                  Review queue
                </Link>
              )}
              {coordinator &&
                otherLinks
                  .filter(({ href }) => href !== '/accounts' && href !== '/settings/appearance')
                  .map(({ href, label }) => (
                    <Link key={href} href={href} aria-current={isCurrent(href) ? 'page' : undefined}>
                      {label}
                    </Link>
                  ))}
              {coordinatorShell && (
                <button
                  className={shared.coordinatorMenu}
                  onClick={(e) => {
                    e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
                    menu.current?.showModal();
                  }}
                >
                  Workspace menu
                </button>
              )}
              <Link href="/clients">Choose your client</Link>
              {canManageAccounts && <Link href="/accounts">Manage account access</Link>}
              {brand && brand.mode !== 'white-label' && (
                <a href="https://opsbrain-eosin.vercel.app/home">Back to Cerebru</a>
              )}
            </WorkspacePopover>
            {!platform && (
              <Button
                className={shared.menuToggle}
                aria-label="Open navigation"
                aria-haspopup="dialog"
                onClick={() => menu.current?.showModal()}
              >
                <Icon name="menu" /> Menu
              </Button>
            )}
            {!grouped && <p className={styles.navLabel}>{workspaceName}</p>}
            {platform ? navigation() : learningNavigation()}
            <div className={styles.desktopTheme}>{themePicker()}</div>
          </>
        )}
      </aside>
      <div
        className={
          standalone ? undefined : styles.main + (!platform ? ' ' + shared.learningMain : '')
        }
      >
        <header
          className={
            coordinatorShell ? styles.topbar + ' ' + shared.coordinatorTopbar : styles.topbar
          }
          style={standalone ? { display: 'none' } : undefined}
        >
          {decorated && (
            <>
              {environment === 'test' ? (
                <div className={styles.sandbox}>
                  <span className={styles.sandboxBadge}>
                    <OverviewIcon name="dot" />
                    Local sandbox
                  </span>
                  <span className={styles.sandboxDetail}>
                    Synthetic people ·{' '}
                    {authMode === 'mock' ? 'Mock sign-in' : 'Local password sign-in'} · No email
                    delivery
                  </span>
                </div>
              ) : (
                <span className={styles.platformLabel}>{workspaceName}</span>
              )}
              <div className={styles.profile}>
                <button
                  type="button"
                  className={styles.avatar}
                  aria-label="Personal settings"
                  aria-haspopup="dialog"
                  onClick={() => settings.current?.showModal()}
                >
                  {name.slice(0, 1).toUpperCase()}
                </button>
                <span className={styles.profileCopy}>
                  <strong title={name}>{name}</strong>
                  <small>
                    {platform
                      ? 'Global administration'
                      : learningWorkspace(context) === 'coordinator'
                        ? 'Coordinator'
                        : 'Current client access'}
                  </small>
                </span>
                <button
                  type="button"
                  className={styles.logout}
                  onClick={logout}
                  disabled={navigationBusy}
                  aria-busy={signingOut}
                  aria-label={signingOut ? 'Signing out...' : 'Sign out'}
                >
                  <OverviewIcon name="logout" />
                </button>
              </div>
            </>
          )}
        </header>
        {decorated && context.devUserSwitchEnabled && (
          <div className={devStyles.indicator}>
            Development user switching enabled · {context.user?.name} ({context.user?.email}){' '}
            <Button
              ref={devBannerTrigger}
              onClick={() => {
                devSwitchFromMenu.current = false;
                setDevSwitchOpen(true);
              }}
            >
              Switch user
            </Button>
          </div>
        )}
        <div data-route-slot className={loading.routeSlot}>
          {frame ? (
            children
          ) : (
            <main id="main" className={styles.content} tabIndex={-1}>
              {children}
            </main>
          )}
        </div>
        <footer className={styles.footer} style={!decorated ? { display: 'none' } : undefined}>
          {decorated && (
            <>
              <span>{brand?.appName ?? 'Assessment Training Tracker'}</span>
              <span>Learning with purpose. Progress with evidence.</span>
            </>
          )}
        </footer>
      </div>
      {decorated && platform && navigation(true)}
      {decorated && !platform && (
        <Dialog dialogRef={menu} titleId="workspace-menu-title" className={styles.shellDialog}>
          <div className={styles.dialogHeader}>
            <h2 id="workspace-menu-title">Workspace menu</h2>
            <Button onClick={() => menu.current?.close()}>Close navigation</Button>
          </div>
          {learningNavigation(true)}
          {coordinatorShell && (
            <Button onClick={logout} disabled={navigationBusy}>
              Sign out
            </Button>
          )}
        </Dialog>
      )}
      {decorated && (
        <Dialog
          dialogRef={settings}
          titleId="overview-settings-title"
          className={styles.shellDialog}
        >
          <div className={styles.dialogHeader}>
            <h2 id="overview-settings-title">Personal settings</h2>
            <button type="button" className="secondary" onClick={() => settings.current?.close()}>
              Close
            </button>
          </div>
          <nav className={styles.settingsLinks} aria-label="Account settings">
            {context.devUserSwitchEnabled && (
              <Button
                ref={devSwitchTrigger}
                onClick={() => {
                  devSwitchFromMenu.current = true;
                  settings.current?.close();
                  setDevSwitchOpen(true);
                }}
              >
                Switch user
              </Button>
            )}
            {context.user?.global_admin && (
              <>
                <Link href="/platform/settings">Platform appearance</Link>
                <Link href={globalAdminsHref} onNavigate={() => settings.current?.close()}>
                  Global admins
                </Link>
              </>
            )}
            {canManageAccounts && (
              <Link href="/accounts" onNavigate={() => settings.current?.close()}>
                Manage account access
              </Link>
            )}
            {authMode === 'local_password' && (
              <Link href="/account/security" onNavigate={() => settings.current?.close()}>
                Account security
              </Link>
            )}
          </nav>
          {themePicker()}
        </Dialog>
      )}
      {decorated && context.devUserSwitchEnabled && (
        <DevUserSwitcher
          context={context}
          open={devSwitchOpen}
          onClose={() => {
            setDevSwitchOpen(false);
            if (devSwitchFromMenu.current) {
              settings.current?.showModal();
              devSwitchTrigger.current?.focus();
            } else devBannerTrigger.current?.focus();
          }}
        />
      )}
      <DevSessionChangeGuard />
    </ShellFocusFrame>
  );
}
