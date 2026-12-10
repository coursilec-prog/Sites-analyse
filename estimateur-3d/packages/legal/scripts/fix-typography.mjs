#!/usr/bin/env node
// Applies the French typography (non-breaking spaces) to the Markdown drafts of templates/.
// Usage: pnpm --filter @e3d/legal fix:typography
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { frenchTypography } from '../src/typography.ts';

const directory = new URL('../templates/', import.meta.url);
for (const file of readdirSync(directory).filter((name) => name.endsWith('.md'))) {
  const url = new URL(file, directory);
  const before = readFileSync(url, 'utf8');
  const after = frenchTypography(before);
  if (after !== before) {
    writeFileSync(url, after);
    console.log(`fixed ${file}`);
  }
}
