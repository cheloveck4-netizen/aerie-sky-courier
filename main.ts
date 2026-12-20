import { cpSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const source = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  const shots = join(source, 'screenshots');
  const names = readdirSync(shots).filter(name => !name.startsWith('.'));
  if (names.length !== 4 || names.some(name =>
    !/^0[1-4]-[a-z]+\.jpg$/.test(name) || !lstatSync(join(shots, name)).isFile()
  )) {
    throw new Error('Expected the four numbered Chrome screenshots under screenshots/.');
  }
  for (const directory of ['game', 'screenshots']) {
    if (resolve(source, directory) === join(output, directory)) {
      throw new Error('MAKEFUN_OUTPUT_DIR must be separate from the source directories.');
    }
    mkdirSync(output, { recursive: true });
    cpSync(join(source, directory), join(output, directory), { recursive: true });
  }
  const dossier = buildDossier(output, caps);
  if (Buffer.byteLength(dossier) > 1572864) throw new Error('Dossier exceeds the competition cap.');
  writeFileSync(join(output, 'dossier.json'), dossier);
  console.log('AERIE dossier written with four Chrome screenshots.');
}

handIn();
