/**
 * Optional theme: lets someone who hosts Agent Floor give it their name and accent
 * colour without forking it.
 *
 * The page reads `/theme/theme.json` once, before the scene is built. The server serves
 * `/theme/*` from the directory in AGENT_FLOOR_THEME_DIR; without one there is no theme
 * and Agent Floor looks as it always does. Every key is optional:
 *
 *   {
 *     "name": "Acme Agents",           // top bar, lobby sign and page title
 *     "accent": "#0f766e",             // the one accent: HUD, lamps, selection, lead's shirt
 *     "stylesheet": "/theme/theme.css" // loaded after the built-in styles, to override
 *   }                                  // HUD custom properties (--bg, --text, --glass …)
 *
 * The stylesheet must be a path on the same host: a theme never loads anything from
 * elsewhere. Invalid values are ignored.
 */

export interface Theme {
  name: string;
  accent: string;
}

export const THEME: Theme = {
  name: 'Agent Floor',
  accent: '#ff5f2e',
};

/** The accent of the 3D world and the HUD; read when something is drawn, after loadTheme(). */
export const accent = () => THEME.accent;

const HEX = /^#[0-9a-f]{6}$/i;
const WAIT_MS = 2000;

function sameOrigin(url: unknown): string {
  if (typeof url !== 'string' || !url) return '';
  try {
    const u = new URL(url, location.href);
    return u.origin === location.origin ? u.pathname + u.search : '';
  } catch {
    return '';
  }
}

function timeout<T>(p: Promise<T>, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), WAIT_MS))]);
}

function stylesheet(href: string): Promise<void> {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  const done = new Promise<void>((resolve) => {
    link.onload = () => resolve();
    link.onerror = () => {
      link.remove();
      resolve();
    };
  });
  document.head.append(link);
  return timeout(done, undefined);
}

/** Read the theme, if there is one. Never fails: on any problem the defaults stay. */
export async function loadTheme() {
  let data: Record<string, unknown> = {};
  try {
    const res = await timeout(fetch('/theme/theme.json', { cache: 'no-cache' }), null);
    if (res?.ok && (res.headers.get('content-type') || '').includes('json')) {
      const body = await res.json();
      if (body && typeof body === 'object' && !Array.isArray(body)) data = body;
    }
  } catch {
    /* no theme */
  }
  if (typeof data.name === 'string' && data.name.trim()) {
    THEME.name = data.name.trim().slice(0, 40);
    document.title = THEME.name;
  }
  if (typeof data.accent === 'string' && HEX.test(data.accent)) {
    THEME.accent = data.accent;
    document.documentElement.style.setProperty('--accent', THEME.accent);
  }
  const href = sameOrigin(data.stylesheet);
  if (href) await stylesheet(href);
}
