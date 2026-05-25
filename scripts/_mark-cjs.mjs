// The project is an ESM package ("type":"module"), but tsconfig.scripts.json
// emits CommonJS. Mark the output directory as CommonJS so Node runs it correctly.
import { writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('dist-scripts', { recursive: true });
writeFileSync('dist-scripts/package.json', '{\n  "type": "commonjs"\n}\n');
