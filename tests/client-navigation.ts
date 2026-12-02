import type { Page } from '@playwright/test';

export async function openClientChooser(page: Page) {
  const menu = page.getByRole('navigation', { name: 'Choose workspace' });
  if (!(await menu.isVisible()))
    await page
      .getByRole('complementary')
      .getByRole('button', { name: /^(Client|Workspace) / })
      .click();
  await menu.getByRole('link', { name: 'Choose your client', exact: true }).click();
}

export async function tryShellAction(page: Page, name: string) {
  if (name === 'Choose your client') await openClientChooser(page);
  else await page.getByRole('button', { name, exact: true }).click();
}
