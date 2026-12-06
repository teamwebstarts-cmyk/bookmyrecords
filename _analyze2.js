const fs=require('fs');
for(const f of ['services1.html','service2.html','service-details.html']){
  const s=fs.readFileSync(f,'utf8');
  let b=s.replace(/<header[\s\S]*?<\/header>/gi,'')
         .replace(/<footer[\s\S]*?<\/footer>/gi,'')
         .replace(/<script[\s\S]*?<\/script>/gi,'')
         .replace(/<style[\s\S]*?<\/style>/gi,'')
         .replace(/<!--[\s\S]*?-->/g,'');
  // headings + text
  const heads=[...b.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi)].map(m=>m[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  console.log('\n===== '+f+' =====');
  console.log('HEADINGS:');
  heads.slice(0,25).forEach(h=>console.log('  - '+h));
  const imgs=[...b.matchAll(/<img[^>]+src="([^"]+)"/gi)].map(m=>m[1]);
  console.log('IMAGES ('+imgs.length+'): '+[...new Set(imgs)].slice(0,12).join(', '));
  const links=[...b.matchAll(/href="(\/[a-z0-9\-]+)"/gi)].map(m=>m[1]);
  console.log('INTERNAL LINKS: '+[...new Set(links)].join(', '));
}
