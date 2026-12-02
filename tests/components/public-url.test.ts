import { afterEach, describe, expect, it, vi } from 'vitest';
import { publicAssetUrl } from '../../src/assets/publicUrl';

describe('public asset URL', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('keeps public assets under the GitHub Pages repository path', () => {
    vi.stubEnv('BASE_URL', '/FX/');
    expect(publicAssetUrl('/assets/events/e01.svg')).toBe('/FX/assets/events/e01.svg');
  });
});
