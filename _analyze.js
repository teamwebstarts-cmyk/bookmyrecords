const fs=require('fs'),path=require('path');
const files=fs.readdirSync('.').filter(f=>f.endsWith('.html'));
// strip header+footer+scripts, keep only main body content
function body(f){
  const s=fs.readFileSync(f,'utf8');
  let x=s.replace(/<header[\s\S]*?<\/header>/gi,'')
         .replace(/<footer[\s\S]*?<\/footer>/gi,'')
         .replace(/<script[\s\S]*?<\/script>/gi,'')
         .replace(/<style[\s\S]*?<\/style>/gi,'')
         .replace(/<!--[\s\S]*?-->/g,'')
         .replace(/<[^>]+>/g,'\n');
  return new Set(x.split('\n').map(t=>t.trim()).filter(t=>t.length>25));
}
const sets={}; files.forEach(f=>sets[f]=body(f));
const rows=[];
for(let i=0;i<files.length;i++)for(let j=i+1;j<files.length;j++){
  const a=sets[files[i]],b=sets[files[j]];
  if(!a.size||!b.size) continue;
  let inter=0; for(const v of a) if(b.has(v)) inter++;
  const pct=100*inter/Math.min(a.size,b.size);
  rows.push({p:+pct.toFixed(1),a:files[i],b:files[j],an:a.size,bn:b.size});
}
rows.sort((x,y)=>y.p-x.p);
console.log('=== CONTENT-ONLY similarity (header/footer/scripts stripped) ===');
rows.filter(r=>r.p>25).slice(0,18).forEach(r=>console.log(`${String(r.p).padStart(5)}%  ${r.a} (${r.an} lines) <-> ${r.b} (${r.bn} lines)`));
console.log('\n=== unique content line counts ===');
files.map(f=>({f,n:sets[f].size})).sort((a,b)=>a.n-b.n).forEach(o=>console.log(`${String(o.n).padStart(5)}  ${o.f}`));
