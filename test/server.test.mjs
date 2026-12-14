import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/index.mjs';

test('server accepts events and serves state', async () => {
  const floor = await startServer({ port: 0, log: () => {} });
  const { port } = floor.server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const res = await fetch(`${base}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([{ type: 'join', agent: 'a', team: 'T' }, { type: 'bogus' }]),
    });
    assert.equal(res.status, 202);
    assert.deepEqual(await res.json(), { accepted: 1, rejected: 1 });
    const state = await (await fetch(`${base}/state`)).json();
    assert.ok(state.agents.a);

    const bad = await fetch(`${base}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
    assert.equal(bad.status, 400);

    const simple = await fetch(`${base}/events`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"type":"join","agent":"x"}' });
    assert.equal(simple.status, 415, 'non-JSON posts are refused');
  } finally {
    await floor.close();
  }
});

test('server serves a theme only from AGENT_FLOOR_THEME_DIR', async () => {
  const { mkdtemp, writeFile, mkdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = await mkdtemp(join(tmpdir(), 'agent-floor-theme-'));
  await writeFile(join(dir, 'theme.json'), JSON.stringify({ name: 'Acme', accent: '#0f766e' }));
  await mkdir(join(dir, 'sub'));

  const none = await startServer({ port: 0, log: () => {}, themeDir: '' });
  try {
    const res = await fetch(`http://127.0.0.1:${none.server.address().port}/theme/theme.json`);
    assert.equal(res.status, 404, 'no theme directory: 404, not the app page');
  } finally {
    await none.close();
  }

  const themed = await startServer({ port: 0, log: () => {}, themeDir: dir });
  const base = `http://127.0.0.1:${themed.server.address().port}`;
  try {
    const res = await fetch(`${base}/theme/theme.json`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /json/);
    assert.deepEqual(await res.json(), { name: 'Acme', accent: '#0f766e' });
    assert.equal((await fetch(`${base}/theme/missing.css`)).status, 404);
    assert.equal((await fetch(`${base}/theme/sub`)).status, 404, 'directories are not served');
    assert.equal((await fetch(`${base}/theme/..%2Fpackage.json`)).status, 404, 'nothing outside the directory');
    // Dot segments are resolved before routing: this is /etc/passwd, answered by the app.
    assert.doesNotMatch(await (await fetch(`${base}/theme/%2e%2e/%2e%2e/etc/passwd`)).text(), /root:/);
  } finally {
    await themed.close();
  }
});
