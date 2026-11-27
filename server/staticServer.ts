import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { resolveSafeStaticPath } from './security.ts';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);
const MIN_COMPRESS_BYTES = 1024;

function pickEncoding(acceptEncodingHeader: string | undefined): 'br' | 'gzip' | null {
  if (!acceptEncodingHeader) return null;
  const normalized = acceptEncodingHeader.toLowerCase();
  if (normalized.includes('br')) return 'br';
  if (normalized.includes('gzip')) return 'gzip';
  return null;
}

/**
 * Serves static SPA assets from `staticDir` with traversal defense,
 * ETag/304 conditional caching, and on-the-fly Brotli/Gzip compression.
 */
export function createStaticHandler(staticDir: string | null) {
  return (req: http.IncomingMessage, res: http.ServerResponse, url: URL): boolean => {
    if (!staticDir) return false;
    const method = (req.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') return false;

    const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const safePath = resolveSafeStaticPath(staticDir, requestedPath);
    if (!safePath) {
      res.statusCode = 400;
      res.end('Bad Request');
      return true;
    }

    let filePath = safePath;
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA client-side route fallback only when path has no file extension
      if (path.extname(requestedPath)) {
        res.statusCode = 404;
        res.end('Not Found');
        return true;
      }
      filePath = path.join(staticDir, 'index.html');
      if (!fs.existsSync(filePath)) return false;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const stat = fs.statSync(filePath);
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('ETag', etag);
    res.setHeader('Vary', 'Accept-Encoding');
    if (url.pathname.startsWith('/assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }

    const ifNoneMatch = req.headers['if-none-match'];
    if (typeof ifNoneMatch === 'string' && ifNoneMatch.trim() === etag) {
      res.statusCode = 304;
      res.end();
      return true;
    }

    const acceptEncoding =
      typeof req.headers['accept-encoding'] === 'string'
        ? req.headers['accept-encoding']
        : undefined;
    const encoding =
      COMPRESSIBLE_EXTS.has(ext) && stat.size >= MIN_COMPRESS_BYTES
        ? pickEncoding(acceptEncoding)
        : null;

    res.statusCode = 200;

    if (method === 'HEAD') {
      if (!encoding) {
        res.setHeader('Content-Length', stat.size);
      } else {
        res.setHeader('Content-Encoding', encoding);
      }
      res.end();
      return true;
    }

    if (encoding === 'br') {
      res.setHeader('Content-Encoding', 'br');
      fs.createReadStream(filePath)
        .pipe(zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }))
        .pipe(res);
      return true;
    }

    if (encoding === 'gzip') {
      res.setHeader('Content-Encoding', 'gzip');
      fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
      return true;
    }

    res.setHeader('Content-Length', stat.size);
    fs.createReadStream(filePath).pipe(res);
    return true;
  };
}
