'use client';
import type { ReactNode } from 'react';
import { PageHeader, Panel, RouteTabs } from './ui/controls';
import styles from './ui/client-settings.module.css';

export function ClientSettingsHeader({ tab, client }: { tab: string; client?: string }) {
  return (
    <>
      <PageHeader title="Settings">
        Appearance, AI providers and your password{client ? ` for ${client}` : ''}.
      </PageHeader>
      <RouteTabs
        label="Client settings"
        items={[
          { href: '/settings/appearance', label: 'Appearance', active: tab === 'appearance' },
          { href: '/settings/ai', label: 'AI providers', active: tab === 'ai' },
          { href: '/settings/password', label: 'Password', active: tab === 'password' },
        ]}
      />
    </>
  );
}

export function SettingsCard({
  title,
  children,
  className = '',
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Panel className={`${styles.card} ${className}`}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {children}
    </Panel>
  );
}

export function SettingsIcon({ name }: { name: string }) {
  return <img src={`/images/client-settings/${name}.svg`} alt="" className={styles.icon} />;
}
