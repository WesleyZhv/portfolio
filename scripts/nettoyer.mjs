// Vide public/js avant chaque assemblage : esbuild nomme les fichiers d'après leur
// contenu, donc sans ce ménage les anciennes versions s'accumuleraient en ligne.
import { rmSync } from 'node:fs';

rmSync(new URL('../public/js', import.meta.url), { recursive: true, force: true });
