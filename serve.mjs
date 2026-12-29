import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = await realpath(process.cwd());
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp'};
const port = Number(process.env.PORT || process.argv[2] || 5173);
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const path = pathname === '/' ? '/index.html' : pathname;
    // Explicit public asset allowlist; disallow hidden files, traversal and server code.
    if(path.split('/').some(part=>part.startsWith('.')) ||
        !(/^\/(index\.html|favicon\.svg)$/.test(path) ||
          (/^\/src\/[a-zA-Z0-9_./-]+$/.test(path) && types[extname(path)] && extname(path)!=='.html'))) throw new Error('Not public');
    const file = await realpath(resolve(root, '.' + path));
    if (!file.startsWith(root + sep)) throw new Error('Invalid path');
    const publicRoot=await realpath(resolve(root,'src'));
    if(path.startsWith('/src/') && (!file.startsWith(publicRoot+sep) || !types[extname(file)])) throw new Error('Not public');
    const body = await readFile(file);
    res.writeHead(200, {'Content-Type': types[extname(file)] || 'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '0.0.0.0', () => console.log('One Shot Prompt: http://localhost:' + port));
