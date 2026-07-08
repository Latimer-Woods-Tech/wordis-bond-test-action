/**
 * wordis-bond-test-action — entry point.
 * GitHub Actions executes the bundled `dist/index.js`; this file just invokes the runner.
 */
import { run } from './main.js';

void run();
