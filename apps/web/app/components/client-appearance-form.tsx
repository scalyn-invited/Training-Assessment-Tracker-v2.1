'use client';
import type { CSSProperties, FormEvent } from 'react';
import type { AppearanceBrand } from './appearance';
import { Button, Input, Select } from './ui/controls';
import { SettingsCard, SettingsIcon } from './client-settings';
import { generate } from '../../../../packages/domain/src/theme';
import styles from './ui/client-settings.module.css';

export function ClientAppearanceForm({
  brand,
  accent,
  setAccent,
  busy,
  choose,
  save,
  discard,
}: {
  brand: AppearanceBrand;
  accent: string;
  setAccent: (value: string) => void;
  busy: boolean;
  choose: (theme: string | null) => void;
  save: (event: FormEvent<HTMLFormElement>) => void;
  discard: () => void;
}) {
  const palettes = /^#[0-9a-f]{6}$/i.test(accent) ? generate(accent) : null;
  return (
    <div className={styles.columns}>
      <div className={styles.forms}>
        <SettingsCard title="Your theme">
          <div className={styles.body}>
            <p className={styles.help}>
              Choose a look for your account in this client, across devices. Use the client default
              to follow your administrator’s choice.
            </p>
            <div className={styles.gallery} role="group" aria-label="Workspace theme">
              {Object.entries(brand.themes).map(([key, label]) => (
                <Button
                  key={key}
                  className={styles.tile}
                  aria-pressed={brand.selectedTheme === key}
                  disabled={busy}
                  onClick={() => choose(key)}
                >
                  <span className={`${styles.swatch} sample-${key}`} aria-hidden="true" />
                  <span>{label}</span>
                  {brand.selectedTheme === key && <SettingsIcon name="check" />}
                </Button>
              ))}
            </div>
            <div className={styles.actions}>
              <Button disabled={busy} onClick={() => choose(null)}>
                Use client default
              </Button>
            </div>
          </div>
        </SettingsCard>
        {brand.canEdit && (
          <SettingsCard title="Client branding">
            <form key={brand.version} onSubmit={save} className={styles.body}>
              <p className={styles.help}>
                Everyone in this client sees saved changes on their next page load. Personal theme
                choices remain unchanged.
              </p>
              <div className={styles.pair}>
                <label>
                  Client default theme
                  <Select name="theme" defaultValue={brand.savedTheme}>
                    <option value="">Use configured default</option>
                    {Object.entries({
                      light: 'Light',
                      dark: 'Dark',
                      'neon-cyan': 'Neon Cyan',
                      'neon-emerald': 'Neon Emerald',
                      'neon-amber': 'Neon Amber',
                      'client-light': 'Client Light',
                      'client-dark': 'Client Dark',
                    }).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  Branding mode
                  <Select name="mode" defaultValue={brand.mode}>
                    <option value="cerebru">Cerebru</option>
                    <option value="co-branded">Client + Cerebru</option>
                    <option value="white-label">Client only (white-label)</option>
                  </Select>
                </label>
              </div>
              <div className={styles.pair}>
                <label>
                  Client name
                  <Input
                    name="displayName"
                    defaultValue={brand.displayName}
                    required
                    maxLength={120}
                  />
                </label>
                <label>
                  Application name
                  <Input name="appName" defaultValue={brand.appName} required maxLength={120} />
                </label>
              </div>
              <div>
                <label htmlFor="brand-accent">Brand colour</label>
                <div className={styles.colour}>
                  <Input
                    aria-label="Brand colour picker"
                    type="color"
                    value={palettes ? accent : '#1d4668'}
                    onChange={(e) => setAccent(e.target.value)}
                  />
                  <Input
                    id="brand-accent"
                    aria-label="Brand colour hex value"
                    type="text"
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    required
                    pattern="#[0-9a-fA-F]{6}"
                    maxLength={7}
                  />
                </div>
              </div>
              <p className={styles.help}>
                One colour. We adjust its shades to make readable light and dark themes.
              </p>
              <div className={styles.upload}>
                <SettingsIcon name="upload" />
                <label>
                  Client logo (optional)
                  <Input name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
                  <span className={styles.help}>
                    PNG, JPEG or WebP · max 2 MB · up to 4096 × 4096 px · one logo for all themes
                  </span>
                </label>
              </div>
              {brand.customLogo && brand.logo && (
                <>
                  <img className={styles.logo} src={brand.logo} alt="Current logo" />
                  <label>
                    <Input type="checkbox" name="removeLogo" />
                    Remove custom logo
                  </label>
                </>
              )}
              <div className={styles.actions}>
                <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>
                  {busy ? 'Saving appearance...' : 'Save client branding'}
                </Button>
                <Button disabled={busy} onClick={discard}>
                  Discard changes
                </Button>
              </div>
            </form>
          </SettingsCard>
        )}
      </div>
      <SettingsCard title="Live preview">
        <div className={styles.body}>
          <p className={styles.help}>Preview only until you save.</p>
          {palettes ? (
            Object.entries(palettes).map(([variant, tokens]) => (
              <div key={variant} className={styles.forms}>
                <h3 className={styles.previewTitle}>
                  {variant === 'light' ? 'Client Light' : 'Client Dark'}
                </h3>
                <section
                  className={styles.preview}
                  aria-label={`${variant} theme preview`}
                  style={
                    Object.fromEntries(
                      Object.entries(tokens).map(([key, value]) => ['--preview-' + key, value]),
                    ) as CSSProperties
                  }
                >
                  <span className={styles.previewNav}>Active navigation</span>
                  <h4>Your learning workspace</h4>
                  <p>Readable text and comfortable cards.</p>
                  <span className={styles.previewButton}>Button preview</span>
                </section>
              </div>
            ))
          ) : (
            <p>Enter a valid six-digit hex colour to preview your themes.</p>
          )}
        </div>
      </SettingsCard>
    </div>
  );
}
