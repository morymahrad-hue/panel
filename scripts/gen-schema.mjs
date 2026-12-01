#!/usr/bin/env node
/** Regenerates schema.sql from src/lib/schema.js (single source of truth). */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { schemaToSql } from '../src/lib/schema.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
writeFileSync(join(root, 'schema.sql'), schemaToSql());
console.log('schema.sql regenerated');
