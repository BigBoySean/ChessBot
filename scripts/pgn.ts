import https from 'node:https';
import readline from 'node:readline';
import { createReadStream } from 'node:fs';
import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';
import type { IncomingMessage, ClientRequest } from 'node:http';

export interface RawGame {
  headers: Record<string, string>;
  movetext: string;
  /** The original PGN block, for re-emitting a filtered .pgn file. */
  raw: string;
}

const HEADER_RE = /^\[(\w+)\s+"(.*)"\]$/;

function parseGame(lines: string[]): RawGame | null {
  const headers: Record<string, string> = {};
  const moveLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith('[')) {
      const m = HEADER_RE.exec(line);
      if (m) headers[m[1]!] = m[2]!;
    } else if (line.trim()) {
      moveLines.push(line.trim());
    }
  }
  const movetext = moveLines.join(' ').trim();
  if (!movetext) return null;
  return { headers, movetext, raw: lines.join('\n').trim() };
}

/** Yield PGN games from a text stream (games begin with an `[Event ...]` line). */
export async function* streamGames(source: Readable): AsyncGenerator<RawGame> {
  const rl = readline.createInterface({ input: source, crlfDelay: Infinity });
  let lines: string[] = [];
  for await (const line of rl) {
    if (line.startsWith('[Event ') && lines.length > 0) {
      const g = parseGame(lines);
      if (g) yield g;
      lines = [];
    }
    lines.push(line);
  }
  if (lines.length > 0) {
    const g = parseGame(lines);
    if (g) yield g;
  }
}

export interface DumpStream {
  stream: Readable;
  /** Abort the download / decompression (used to stop early once the cap is hit). */
  abort: () => void;
}

/**
 * Decode a compressed byte stream to text via the system `zstd` CLI. Node's
 * built-in zstd only decodes the first frame and rejects skippable frames; the
 * Lichess dumps are multi-frame and start with a skippable frame, so the CLI
 * (which handles both, plus large windows via --long) is the reliable path.
 */
function zstdDecode(input: Readable): { stream: Readable; kill: () => void } {
  const child = spawn('zstd', ['-dc', '--long=31'], { stdio: ['pipe', 'pipe', 'ignore'] });
  input.on('error', () => {});
  child.on('error', (e) => console.error('zstd error (is it installed?):', e.message));
  child.stdin.on('error', () => {}); // EPIPE on abort
  input.pipe(child.stdin);
  return { stream: child.stdout, kill: () => child.kill('SIGKILL') };
}

/** Open a streaming, zstd-decoded reader over a remote Lichess dump URL. */
export function openDumpUrl(url: string): Promise<DumpStream> {
  return new Promise((resolve, reject) => {
    const req: ClientRequest = https.get(url, (res: IncomingMessage) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        return;
      }
      const { stream, kill } = zstdDecode(res);
      resolve({
        stream,
        abort: () => {
          req.destroy();
          kill();
        },
      });
    });
    req.on('error', reject);
  });
}

/** Open a local .pgn or .pgn.zst file as a decoded text stream. */
export function openDumpFile(file: string): DumpStream {
  const raw = createReadStream(file);
  if (file.endsWith('.zst')) {
    const { stream, kill } = zstdDecode(raw);
    return {
      stream,
      abort: () => {
        raw.destroy();
        kill();
      },
    };
  }
  return { stream: raw, abort: () => raw.destroy() };
}
