// D1-backed immutable HTML storage. The Worker still verifies Supabase's
// authoritative length/hash before presenting any private or public content.
const validKey=key=>typeof key==='string'&&/^attempts\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.html$/i.test(key);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
function keyCheck(key){if(!validKey(key))throw Error('Invalid HTML storage key.');}
function checked(result){if(result?.success!==true||!Number.isInteger(result.meta?.changes)||result.meta.changes<0||result.meta.changes>1)throw Error('D1 storage write failed.');return result.meta.changes;}
export function createD1HtmlStore(db){
  if(typeof db?.prepare!=='function')throw Error('D1 HTML storage binding unavailable.');
  return {
    async put(key,value,options){
      keyCheck(key);
      if(options?.onlyIf?.etagDoesNotMatch!=='*')throw Error('HTML objects must be immutable.');
      const bytes=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):null;
      if(!bytes||bytes.length<1||bytes.length>32768)throw Error('HTML size outside allowed bounds.');
      // Single atomic primary-key insertion; never overwrite or ignore CHECK errors.
      const buffer=bytes.slice().buffer,hash=await digest(buffer);
      const result=await db.prepare('INSERT INTO html_objects (storage_key, body, size_bytes, sha256) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(storage_key) DO NOTHING').bind(key,buffer,bytes.length,hash).run();
      return checked(result)===1?{size:bytes.length}:null;
    },
    async get(key){
      keyCheck(key);
      const row=await db.prepare('SELECT body, size_bytes, sha256 FROM html_objects WHERE storage_key=?1').bind(key).first();
      if(row===null)return null;
      // D1 returns BLOB as a number array, unlike the ArrayBuffer input.
      const raw=row?.body;
      if(!(raw instanceof ArrayBuffer)&&!(raw instanceof Uint8Array)&&(!Array.isArray(raw)||raw.length>32768||raw.some(b=>!Number.isInteger(b)||b<0||b>255)))throw Error('Invalid D1 HTML bytes.');
      const bytes=raw instanceof Uint8Array?raw.slice():new Uint8Array(raw);
      if(bytes.length!==row.size_bytes||bytes.length<1||bytes.length>32768||await digest(bytes)!==row.sha256)throw Error('D1 HTML integrity check failed.');
      return {size:bytes.length,arrayBuffer:async()=>bytes.slice().buffer};
    },
    async delete(key){
      keyCheck(key);
      checked(await db.prepare('DELETE FROM html_objects WHERE storage_key=?1').bind(key).run());
    }
  };
}
// Explicit D1 binding wins; never silently write to R2 after a D1 failure.
// Preserve the original R2 interface only for already-tested legacy deployments.
export function withHtmlStorage(env){
  if(env.HTML_DB!==undefined)return {...env,HTML_BUCKET:createD1HtmlStore(env.HTML_DB)};
  return env;
}
