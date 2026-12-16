// Twin Gardens — hand-in program for the make.fun spot-the-difference bounty.
//
// The game is the static site under game/ (plain HTML/CSS/JS, no network, plays
// offline from file:// or any static server). Running this file stages the entry:
// it copies game/ and screenshots/ into the output directory and writes
// dossier.json there using the vendored make.fun library.
//
//   Play locally:   node serve.ts   then open http://localhost:8080
//   Stage locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22 standard library only; no install, no build step.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the scorer applies (gate.json). text_max_bytes shapes the dossier bytes;
// the rest make this program refuse exactly what the scorer would refuse:
// more than 4 screenshots or one over 256 KiB, over 993 entries under game/,
// over 48 MiB of game files, or a game/ path longer than 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntry(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(root, 'game'), join(outputDir, 'game'), { recursive: true });
  const shots = join(root, 'screenshots');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
}

try {
  stageEntry();
  console.log(`Twin Gardens staged in ${outputDir} (game/, screenshots/, dossier.json)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Twin Gardens hand-in refused: ${err.message}`);
    console.error('Fix the named cap, then run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
