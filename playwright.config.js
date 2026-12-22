// Configuration des tests de bout en bout.
// Le serveur de test est celui de Cloudflare en local (wrangler dev) : il sert le dossier
// public et applique les en-têtes de public/_headers, comme en ligne.
import { defineConfig, devices } from '@playwright/test';

// La 3D a besoin de WebGL. Sur une machine sans carte graphique (celle de GitHub Actions),
// Chrome sait la calculer avec le processeur si on le lui demande : c'est SwiftShader.
const lancement = {
  launchOptions: {
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  },
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Calculée par le processeur, la 3D est lente : on laisse du temps aux tests qui l'attendent.
  timeout: 90_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8787',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'], ...lancement } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...lancement } },
  ],
  webServer: {
    command: 'npx wrangler dev --port 8787 --ip 127.0.0.1',
    url: 'http://127.0.0.1:8787',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
