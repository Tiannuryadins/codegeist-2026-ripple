// Local manifest validation using the CLI's own validator (@forge/manifest).
// This is the same schema validation `forge lint` runs, minus the parts
// that need a login. Run from the ripple/ directory:
//   node scripts/validate-manifest.mjs
import { validate } from '@forge/manifest';

const result = await validate(false, 'manifest.yml');
if (result.success) {
  console.log('MANIFEST VALID (full schema validation passed)');
} else {
  console.error('MANIFEST INVALID:');
  for (const e of result.errors || []) {
    console.error(`- [${e.level}] ${e.reference}: ${e.message} (line ${e.line}, col ${e.column})`);
  }
  process.exit(1);
}
