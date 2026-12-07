import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Profile } from '../sim/types.ts';
import type { ProfileStore } from './server.ts';

export function fileStore(path: string): ProfileStore {
  let data: Record<string, Profile> = {};
  try {
    data = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Profile>;
  } catch {
  }
  return {
    load: (key) => data[key],
    save: (key, profile) => {
      data[key] = profile;
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path + '.tmp', JSON.stringify(data));
      renameSync(path + '.tmp', path);
    },
  };
}

export function memoryStore(): ProfileStore {
  const data = new Map<string, Profile>();
  return { load: (key) => data.get(key), save: (key, profile) => void data.set(key, JSON.parse(JSON.stringify(profile)) as Profile) };
}
