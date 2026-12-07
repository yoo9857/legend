import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Comment = { start: number; end: number; line: number; text: string };

const REGEX_AFTER_CHAR = new Set('(,=:[!&|?{};+-*%<>~^'.split(''));
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'case', 'in', 'of', 'void', 'delete', 'throw', 'new', 'yield', 'await', 'else', 'do']);

export function findComments(source: string): Comment[] {
  const found: Comment[] = [];
  const templateDepths: number[] = [];
  let braceDepth = 0;
  let lastSignificant = '';
  let lastWord = '';
  let line = 1;
  let i = 0;
  const n = source.length;

  const skipQuoted = (quote: string) => {
    i++;
    while (i < n && source[i] !== quote) {
      if (source[i] === '\\') i++;
      if (source[i] === '\n') line++;
      i++;
    }
    i++;
  };
  const skipTemplateText = () => {
    while (i < n) {
      const c = source[i];
      if (c === '\\') {
        i += 2;
      } else if (c === '`') {
        i++;
        return;
      } else if (c === '$' && source[i + 1] === '{') {
        i += 2;
        templateDepths.push(braceDepth);
        braceDepth = 0;
        return;
      } else {
        if (c === '\n') line++;
        i++;
      }
    }
  };
  const skipRegex = () => {
    i++;
    let inClass = false;
    while (i < n && source[i] !== '\n') {
      const c = source[i];
      if (c === '\\') i++;
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      i++;
    }
    i++;
  };

  while (i < n) {
    const c = source[i];
    const next = source[i + 1];
    if (c === '\n') {
      line++;
      i++;
    } else if (c === ' ' || c === '\t' || c === '\r') {
      i++;
    } else if (c === '/' && next === '/') {
      const start = i;
      while (i < n && source[i] !== '\n') i++;
      found.push({ start, end: i, line, text: source.slice(start, i) });
    } else if (c === '/' && next === '*') {
      const start = i;
      const startLine = line;
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') line++;
        i++;
      }
      i += 2;
      found.push({ start, end: i, line: startLine, text: source.slice(start, i) });
    } else if (c === "'" || c === '"') {
      skipQuoted(c);
      lastSignificant = c;
      lastWord = '';
    } else if (c === '`') {
      i++;
      skipTemplateText();
      lastSignificant = '`';
      lastWord = '';
    } else if (c === '/' && (lastSignificant === '' || REGEX_AFTER_CHAR.has(lastSignificant) || REGEX_AFTER_WORD.has(lastWord))) {
      skipRegex();
      lastSignificant = '/';
      lastWord = '';
    } else if (/[A-Za-z_$]/.test(c)) {
      const start = i;
      while (i < n && /[\w$]/.test(source[i])) i++;
      lastWord = source.slice(start, i);
      lastSignificant = 'a';
    } else {
      if (c === '{') braceDepth++;
      if (c === '}') {
        if (braceDepth === 0 && templateDepths.length > 0) {
          braceDepth = templateDepths.pop() as number;
          i++;
          skipTemplateText();
          lastSignificant = '`';
          lastWord = '';
          continue;
        }
        braceDepth--;
      }
      lastSignificant = c;
      lastWord = '';
      i++;
    }
  }
  return found;
}

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CODE = new Set(['.ts', '.mjs']);
const KEEPS_USAGE_HEADER = (path: string) => /^(tools\/[^/]+|src\/[^/]+-main\.ts)$/.test(path);

export function codeFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (CODE.has(extname(p))) out.push(p);
    }
  };
  for (const dir of ['src', 'test', 'tools']) walk(join(ROOT, dir));
  return out;
}

export const repoPath = (p: string) => relative(ROOT, p).replaceAll('\\', '/');

export function forbiddenComments(path: string, source: string): Comment[] {
  const all = findComments(source);
  if (!KEEPS_USAGE_HEADER(path)) return all;
  let headerEnd = 0;
  for (const c of all) {
    if (source.slice(headerEnd, c.start).trim() !== '') break;
    headerEnd = c.end;
  }
  return all.filter((c) => c.start >= headerEnd);
}

export function stripComments(path: string, source: string): string {
  let out = source;
  for (const c of forbiddenComments(path, source).reverse()) {
    const lineStart = out.lastIndexOf('\n', c.start - 1) + 1;
    const lineEnd = out.indexOf('\n', c.end);
    const before = out.slice(lineStart, c.start);
    const after = out.slice(c.end, lineEnd < 0 ? out.length : lineEnd);
    if (before.trim() === '' && after.trim() === '') out = out.slice(0, lineStart) + out.slice(lineEnd < 0 ? out.length : lineEnd + 1);
    else out = out.slice(0, c.start).replace(/[ \t]+$/, after.trim() === '' ? '' : ' ') + out.slice(c.end);
  }
  return out.replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes('--strip')) {
  let removed = 0;
  for (const p of codeFiles()) {
    const source = readFileSync(p, 'utf8');
    const count = forbiddenComments(repoPath(p), source).length;
    if (count === 0) continue;
    writeFileSync(p, stripComments(repoPath(p), source));
    removed += count;
    console.log(`${String(count).padStart(4)}  ${repoPath(p)}`);
  }
  console.log(`주석 ${removed}개를 지움`);
}
