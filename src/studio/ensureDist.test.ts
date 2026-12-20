import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { shouldRebuildDist } from '../../scripts/ensure-dist.mjs';

function makeTempProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kds-ensure-dist-'));
  const write = (rel: string, content = 'x', mtimeSec?: number) => {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    if (mtimeSec !== undefined) {
      const t = new Date(mtimeSec * 1000);
      fs.utimesSync(full, t, t);
    }
    return full;
  };
  const setMtime = (rel: string, mtimeSec: number) => {
    const full = path.join(root, rel);
    const t = new Date(mtimeSec * 1000);
    fs.utimesSync(full, t, t);
  };
  const cleanup = () => fs.rmSync(root, { recursive: true, force: true });
  return { root, write, setMtime, cleanup };
}

function seedFreshProject() {
  const proj = makeTempProject();
  const base = 1_700_000_000;
  const distTime = base + 100;
  proj.write('src/app.ts', 'export {};', base);
  proj.write('public/assets/fonts/demo.woff2', 'font', base);
  proj.write('public/assets/icons/keep.png', 'png', base);
  proj.write('index.html', '<!doctype html>', base);
  proj.write('package.json', '{}', base);
  proj.write('vite.config.ts', '', base);
  proj.write('scripts/sync-export-template.mjs', '', base);
  proj.write('dist/index.html', '<!doctype html>', distTime);
  proj.write('dist/assets/aistudio/presentation-v59_9d3051d9.html', '<!doctype html>', distTime);

  // Set nested directory timestamps explicitly older than distTime so mutations stand out deterministically.
  for (const dir of [
    'src',
    'public/assets/fonts',
    'public/assets/icons',
    'public/assets',
    'public',
    'scripts',
  ]) {
    proj.setMtime(dir, base);
  }
  return { ...proj, base, distTime };
}

describe('ensure-dist recursive freshness detection', () => {
  it('reuses a fresh build when no watched inputs or nested public assets changed', () => {
    const proj = seedFreshProject();
    try {
      const res = shouldRebuildDist(proj.root, {});
      assert.equal(res.rebuild, false);
      assert.equal(res.reason, 'fresh');
    } finally {
      proj.cleanup();
    }
  });

  it('triggers rebuild when a file under src/ is modified', () => {
    const proj = seedFreshProject();
    try {
      proj.write('src/app.ts', 'export const changed = true;', proj.distTime + 10);
      const res = shouldRebuildDist(proj.root, {});
      assert.equal(res.rebuild, true);
      assert.equal(res.reason, 'stale-input');
    } finally {
      proj.cleanup();
    }
  });

  it('triggers rebuild when a nested file under public/ is modified', () => {
    const proj = seedFreshProject();
    try {
      proj.write('public/assets/fonts/demo.woff2', 'font-updated', proj.distTime + 10);
      const res = shouldRebuildDist(proj.root, {});
      assert.equal(res.rebuild, true);
      assert.equal(res.reason, 'stale-input');
    } finally {
      proj.cleanup();
    }
  });

  it('triggers rebuild when a new nested file is added inside public/', () => {
    const proj = seedFreshProject();
    try {
      proj.write('public/assets/icons/new-badge.png', 'new-png', proj.distTime + 10);
      const res = shouldRebuildDist(proj.root, {});
      assert.equal(res.rebuild, true);
      assert.equal(res.reason, 'stale-input');
    } finally {
      proj.cleanup();
    }
  });

  it('triggers rebuild when a nested file is deleted inside public/ (directory mtime check)', () => {
    const proj = seedFreshProject();
    try {
      fs.unlinkSync(path.join(proj.root, 'public/assets/icons/keep.png'));
      proj.setMtime('public/assets/icons', proj.distTime + 10);
      const res = shouldRebuildDist(proj.root, {});
      assert.equal(res.rebuild, true);
      assert.equal(res.reason, 'stale-input');
    } finally {
      proj.cleanup();
    }
  });

  it('preserves SKIP_E2E_BUILD=1 and CI artifact reuse semantics', () => {
    const proj = seedFreshProject();
    try {
      proj.write('public/assets/fonts/demo.woff2', 'font-updated', proj.distTime + 10);
      assert.deepEqual(shouldRebuildDist(proj.root, { SKIP_E2E_BUILD: '1' }), {
        rebuild: false,
        reason: 'skip-flag',
      });
      assert.deepEqual(shouldRebuildDist(proj.root, { CI: 'true' }), {
        rebuild: false,
        reason: 'ci-artifact-present',
      });
      fs.unlinkSync(path.join(proj.root, 'dist/index.html'));
      const missing = shouldRebuildDist(proj.root, { CI: 'true' });
      assert.equal(missing.rebuild, false);
      assert.equal(missing.reason, 'ci-missing-dist');
      assert.ok(missing.error);
    } finally {
      proj.cleanup();
    }
  });
});
