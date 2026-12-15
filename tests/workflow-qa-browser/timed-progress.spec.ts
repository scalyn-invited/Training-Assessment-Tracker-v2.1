import { expect, test } from '@playwright/test';
import { build } from 'esbuild';

test('the countdown stays visible on question 150 across screen sizes', async ({ page }) => {
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: 'tsx',
      contents: `
        import { createRoot } from 'react-dom/client';
        import { TimedAssessment } from './apps/web/app/components/timed-assessment';
        const now = Date.now();
        const questions = Array.from({ length: 150 }, (_, i) => ({ id: 'q' + i }));
        Object.assign(questions[149], { type: 'open_response', prompt: 'Last question', choices: [] });
        createRoot(document.getElementById('root')).render(
          <TimedAssessment title="Long assessment" id="fixture" serverNow={now}
            initial={{ index: 149, deadline: now + 60000, expired: [], submissionKey: 'fixture' }}
            definition={{ questions, sections: null }} />
        );`,
    },
    bundle: true,
    external: ['/images/*', '/figma/*'],
    write: false,
    outdir: '.runtime/workflow-qa-bundle',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  });
  await page.setContent('<!doctype html><div id="root"></div>');
  await page.addStyleTag({ content: outputFiles.find((f) => f.path.endsWith('.css'))!.text });
  await page.addScriptTag({ content: outputFiles.find((f) => f.path.endsWith('.js'))!.text });
  const progress = page.getByRole('list', { name: 'Question progress' });
  for (const [width, height] of [
    [768, 768],
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 });
    await expect(page.getByText('Last question', { exact: true })).toBeInViewport();
    if (width > 640) {
      await expect(progress.getByRole('listitem')).toHaveCount(150);
      await expect(progress.locator('[aria-current="step"]')).toBeInViewport();
    } else await expect(progress).toBeHidden();
  }
});
