// Playwright is only needed for the developer tools, so it is not a project dependency.
// Uses a global install when there is one; otherwise: npm i --no-save playwright && npx playwright install chromium
import { createRequire } from 'node:module';
export const { chromium } = createRequire(import.meta.url)('playwright');
export const GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
