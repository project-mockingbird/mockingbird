// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

vi.mock('@/lib/environmentsApi', () => ({
  listEnvs: vi.fn(async () => [{ id: 'env-1', name: 'dev', cmHost: 'cm.example.test' }]),
}));
vi.mock('@/lib/deploy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/deploy')>();
  return { ...actual, runDeploy: vi.fn(), previewDeploy: vi.fn() };
});

import { DeployDialog } from '@/components/sitecoreai/DeployDialog';
import { runDeploy, type DeployProgress, type DeploySource } from '@/lib/deploy';

const sources: DeploySource[] = [{
  id: 's', rootItemId: 'a', rootItemPath: '/sitecore/content/Site/Home', rootItemName: 'Home',
  scope: 'itemAndDescendants', database: 'master',
}];
const done: DeployProgress = { kind: 'done', completed: 2, total: 2, message: 'Installed 2 of 2 item(s)' };

const deployButton = () => screen.getByRole('button', { name: 'Deploy' });

async function renderReady() {
  render(<DeployDialog open onOpenChange={() => {}} sources={sources} />);
  await waitFor(() => expect(deployButton()).toBeEnabled());
}

describe('DeployDialog', () => {
  beforeEach(() => { vi.mocked(runDeploy).mockReset(); });

  it('disarms Deploy after a successful run so the result cannot be re-run over', async () => {
    vi.mocked(runDeploy).mockResolvedValue(done);
    await renderReady();

    fireEvent.click(deployButton());
    await screen.findByText('Done. Installed 2 of 2 item(s)');

    expect(deployButton()).toBeDisabled();
    fireEvent.click(deployButton());
    expect(runDeploy).toHaveBeenCalledTimes(1);
  });

  it('re-arms Deploy when the conflict strategy changes', async () => {
    vi.mocked(runDeploy).mockResolvedValue(done);
    await renderReady();

    fireEvent.click(deployButton());
    await screen.findByText('Done. Installed 2 of 2 item(s)');

    fireEvent.click(screen.getByLabelText('Overwrite existing'));
    expect(deployButton()).toBeEnabled();
  });

  it('starts only one install when Deploy is activated twice before re-rendering', async () => {
    let finish!: (p: DeployProgress) => void;
    vi.mocked(runDeploy).mockReturnValue(new Promise<DeployProgress>((resolve) => { finish = resolve; }));
    await renderReady();

    const button = deployButton();
    // Two activations in the same tick, before React commits the busy state.
    const props = Object.values(button).find((v) => v && typeof v === 'object' && 'onClick' in v) as { onClick: () => void };
    props.onClick(); props.onClick();

    expect(runDeploy).toHaveBeenCalledTimes(1);
    finish(done);
    await screen.findByText('Done. Installed 2 of 2 item(s)');
  });

  it('leaves Deploy armed after a failed run so it can be retried', async () => {
    vi.mocked(runDeploy).mockResolvedValue({ kind: 'error', completed: 0, total: 2, message: 'Install failed' });
    await renderReady();

    fireEvent.click(deployButton());
    await screen.findByText('Install failed');
    expect(deployButton()).toBeEnabled();
  });
});
