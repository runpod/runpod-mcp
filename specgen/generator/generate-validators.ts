// Writes the precompiled validators into dist/, after tsup has built it.
import { writeFileSync } from 'node:fs';
import { validatedInputSchemas } from '#src/specgen/server';
import { buildValidatorsModule, VALIDATORS_TYPES } from './validators.js';

writeFileSync(
  'dist/validators.mjs',
  buildValidatorsModule(validatedInputSchemas())
);
writeFileSync('dist/validators.d.ts', VALIDATORS_TYPES);
