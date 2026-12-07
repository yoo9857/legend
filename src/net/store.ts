// 인물의 성장을 파일 하나(JSON)에 적어 둔다. 사가 모드에서 판 밖으로 들고 나온 것만 적는다.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Profile } from '../sim/types.ts';
import type { ProfileStore } from './server.ts';

export function fileStore(path: string): ProfileStore {
  let data: Record<string, Profile> = {};
  try {
    data = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Profile>;
  } catch {
    // 파일이 없으면 새로 시작한다
  }
  return {
    load: (key) => data[key],
    save: (key, profile) => {
      data[key] = profile;
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path + '.tmp', JSON.stringify(data));
      renameSync(path + '.tmp', path); // 쓰다 꺼져도 앞의 파일은 남는다
    },
  };
}

/** 테스트용: 메모리에만 둔다 */
export function memoryStore(): ProfileStore {
  const data = new Map<string, Profile>();
  return { load: (key) => data.get(key), save: (key, profile) => void data.set(key, JSON.parse(JSON.stringify(profile)) as Profile) };
}
