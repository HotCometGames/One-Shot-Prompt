// Build a vanilla-JavaScript browser module. Export ONLY explicitly public values;
// never pass process.env or server-only values into the bundle.
import { build } from 'esbuild';
import { createGameSupabase } from '../src/supabase-client.js';
const url=process.env.SUPABASE_URL, publishableKey=process.env.SUPABASE_PUBLISHABLE_KEY;
if(!url||!publishableKey)throw new Error('Set public Supabase values in .env.local.');
// Validate key/URL without network traffic.
createGameSupabase({url,publishableKey,browser:false});
await build({
  stdin:{contents:
    'import { createGameSupabase } from "./src/supabase-client.js";\n' +
    'export const supabase = createGameSupabase('+JSON.stringify({url,publishableKey})+');',
    resolveDir:process.cwd(),sourcefile:'supabase-browser-entry.js'},
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,
  outfile:'src/generated/supabase-client.js'
});
console.log('Built the public browser client. The demo game still does not load it.');
