'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, useContext, Guest, Pending } from './auth-ui';
import { Button, PageHeader, Feedback } from './ui/controls';
import styles from './ui/client-settings.module.css';
import { ClientSettingsHeader } from './client-settings';
import { ClientAppearanceForm } from './client-appearance-form';
import { SettingsLayout, PlatformAppearanceForm } from './platform-settings';
import { requestWorkLeave } from './work-guard';
export type AppearanceBrand = {
  version: number;
  savedTheme: string;
  customLogo: boolean;
  displayName: string;
  appName: string;
  mode: string;
  accent: string;
  theme: string;
  selectedTheme: string;
  preferenceVersion: number;
  preference: string | null;
  themes: Record<string, string>;
  canEdit: boolean;
  logo: string | null;
};
export function Appearance({ platform = false }: { platform?: boolean }) {
  const { context, error, load } = useContext(),
    router = useRouter(),
    [brand, setBrand] = useState<AppearanceBrand | null>(null),
    [failure, setFailure] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false),
    [needsReload, setNeedsReload] = useState(false),
    [revision, setRevision] = useState(0),
    [accent, setAccent] = useState('#1d4668');
  const client = platform ? null : context?.client?.id;
  useEffect(() => {
    if (context && !context.user) router.replace('/login');
  }, [context, router]);
  useEffect(() => {
    if (!context?.user || (platform && !context.user.global_admin) || (!platform && !client))
      return;
    let cancelled = false;
    setFailure('');
    api<AppearanceBrand>('/branding' + (client ? '?clientId=' + client : ''))
      .then((data) => {
        if (!cancelled) {
          setBrand(data);
          setAccent(data.accent);
          setNeedsReload(false);
        }
      })
      .catch((e) => {
        if (!cancelled) setFailure(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [context?.user?.id, client, platform, revision]);
  function refresh() {
    setRevision((n) => n + 1);
    window.dispatchEvent(new Event('brandingchanged'));
  }
  async function choose(theme: string | null) {
    if (!context || !client || !brand || busy) return;
    setBusy(true);
    setFailure('');
    try {
      await api('/branding/preference', {
        csrf: context.csrf,
        clientId: client,
        version: brand.preferenceVersion,
        theme,
      });
      setSuccess('Your theme preference was saved.');
      refresh();
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!context || !brand || busy || (platform && needsReload)) return false;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setFailure('');
    setSuccess('');
    try {
      const file = values.get('logo') as File;
      let logo: string | undefined;
      if (file?.size) {
        if (file.size > 2097152) throw new Error('Logo must be no larger than 2 MB.');
        logo = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = () => reject(new Error('The logo could not be read.'));
          reader.readAsDataURL(file);
        });
      }
      await api('/branding', {
        csrf: context.csrf,
        clientId: client ?? null,
        version: brand.version,
        displayName: String(values.get('displayName')),
        appName: String(values.get('appName')),
        mode: platform ? 'white-label' : String(values.get('mode')),
        accent,
        theme: String(values.get('theme')),
        reason: String(values.get('reason') ?? ''),
        removeLogo: values.get('removeLogo') === 'on',
        logo,
      });
      setSuccess(
        platform
          ? 'Platform appearance saved.'
          : 'Client branding saved. Personal theme choices remain unchanged.',
      );
      if (platform) {
        // Keep the form disabled until the saved baseline has been read. A failed read
        // must not masquerade as a failed save or restore an older baseline.
        try {
          const saved = await api<AppearanceBrand>('/branding');
          setBrand(saved);
          setAccent(saved.accent);
        } catch {
          setNeedsReload(true);
          setFailure(
            'Appearance was saved, but the updated settings could not be loaded. Reload appearance before editing again.',
          );
        }
        window.dispatchEvent(new Event('brandingchanged'));
      } else refresh();
      return true;
    } catch (e) {
      setFailure((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  if (platform)
    return (
      <SettingsLayout tab="appearance">
        <Feedback error={failure} success={success} />
        {failure && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              if (!(await requestWorkLeave())) return;
              setBrand(null);
              setRevision((n) => n + 1);
            }}
          >
            Reload appearance
          </Button>
        )}
        {!brand && !failure && <p role="status">Loading appearance settings...</p>}
        {brand?.canEdit && (
          <PlatformAppearanceForm
            key={brand.version}
            brand={brand}
            accent={accent}
            setAccent={setAccent}
            busy={busy}
            locked={needsReload}
            save={save}
            discard={() => {
              setFailure('');
              setSuccess('');
            }}
          />
        )}
        {brand && !brand.canEdit && (
          <p>Global Admin access is required to change platform appearance.</p>
        )}
      </SettingsLayout>
    );
  return (
    <Guest>
      {!context?.user ? (
        <Pending error={error} retry={load} />
      ) : !platform && !client ? (
        <>
          <PageHeader title="Choose a client" />
          <Link href="/clients">Choose your client</Link>
        </>
      ) : (
        <div className={styles.page}>
          <ClientSettingsHeader tab="appearance" client={context.client?.name} />
          <Feedback error={failure} success={success} />
          {failure && (
            <Button variant="secondary" onClick={() => setRevision((n) => n + 1)}>
              Reload appearance
            </Button>
          )}
          {!brand && !failure && <p role="status">Loading appearance settings…</p>}
          {brand && (
            <ClientAppearanceForm
              brand={brand}
              accent={accent}
              setAccent={setAccent}
              busy={busy}
              choose={choose}
              save={save}
              discard={() => {
                setBrand(null);
                setFailure('');
                setSuccess('');
                setRevision((n) => n + 1);
              }}
            />
          )}
        </div>
      )}
    </Guest>
  );
}
