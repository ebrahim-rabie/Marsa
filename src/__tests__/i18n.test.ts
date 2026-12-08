import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      Object.assign(result, flattenKeys(v as Record<string, unknown>, key));
    } else {
      result[key] = String(v ?? '');
    }
  }
  return result;
}

describe('i18n dictionary parity', () => {
  const arPath = path.resolve(__dirname, '../messages/ar.json');
  const enPath = path.resolve(__dirname, '../messages/en.json');
  const ar = flattenKeys(JSON.parse(fs.readFileSync(arPath, 'utf8')));
  const en = flattenKeys(JSON.parse(fs.readFileSync(enPath, 'utf8')));

  it('has identical translation key sets in ar.json and en.json', () => {
    const arKeys = Object.keys(ar).sort();
    const enKeys = Object.keys(en).sort();
    expect(arKeys).toEqual(enKeys);
  });

  it('has no empty translation values in either locale', () => {
    for (const [k, v] of Object.entries(ar)) {
      expect(v.trim().length, `Empty ar.json value for ${k}`).toBeGreaterThan(0);
    }
    for (const [k, v] of Object.entries(en)) {
      expect(v.trim().length, `Empty en.json value for ${k}`).toBeGreaterThan(0);
    }
  });
});
