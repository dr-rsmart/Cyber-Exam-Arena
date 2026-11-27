import fs from 'node:fs';
import path from 'node:path';
import { OPENAPI_SPEC } from './openapi.ts';

const outPath = path.resolve(process.cwd(), 'docs', 'openapi.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(OPENAPI_SPEC, null, 2)}\n`, 'utf8');
console.log(`Generated OpenAPI 3.1 contract -> ${outPath} (${Object.keys(OPENAPI_SPEC.paths).length} paths)`);
