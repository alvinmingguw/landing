import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root=fileURLToPath(new URL('..',import.meta.url));
test('production portfolio keeps content, order, and exact versioned local assets',()=>{
  execFileSync(process.execPath,['scripts/build.mjs'],{cwd:root,stdio:'pipe'});
  const read = name=>readFileSync(join(root,name),'utf8');
  const source=read('index.html'), output=read('dist/index.html');
  assert.ok(Buffer.byteLength(output)<Buffer.byteLength(source)*0.2);
  assert.equal(output.includes('\n'),false);
  assert.ok(output.includes('<title>Alvin Mingguw'));
  assert.ok(output.includes('og:url'));
  const ids=html=>[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
  // Compare actual markup IDs, excluding inline JS's template strings.
  const withoutRaw=html=>html.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/g,'');
  assert.deepEqual(ids(withoutRaw(output)),ids(withoutRaw(source)));
  const cssName=output.match(/href="\.\/assets\/site\/(portfolio\.[a-f0-9]+\.css)"/)[1];
  const jsName=output.match(/src="\.\/assets\/site\/(portfolio\.[a-f0-9]+\.js)"/)[1];
  assert.ok(output.indexOf('function saved(')<output.indexOf(cssName));
  assert.ok(output.indexOf(cssName)<output.indexOf('booking/booking.css'));
  assert.ok(output.indexOf('audio/theme.js')<output.indexOf(jsName));
  assert.ok(output.indexOf(jsName)<output.indexOf('booking/booking.js'));
  const generated=join(root,'dist','assets','site');
  for(const filename of readdirSync(generated)){
    const bytes=readFileSync(join(generated,filename));
    assert.ok(filename.includes(createHash('sha256').update(bytes).digest('hex').slice(0,16)));
  }
  const css=read('dist/assets/site/'+cssName);
  const fonts=[...source.matchAll(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)].map(x=>Buffer.from(x[1],'base64'));
  const fontNames=[...css.matchAll(/url\(\.\/(.+?\.woff2)\)/g)].map(x=>x[1]);
  assert.equal(fontNames.length,2);
  for(let i=0;i<fontNames.length;i++)assert.deepEqual(readFileSync(join(generated,fontNames[i])),fonts[i]);
  const license=read('dist/assets/site/'+readdirSync(generated).find(n=>n.startsWith('font-licenses.')));
  assert.ok(license.includes('SIL OPEN FONT LICENSE'));
  assert.ok(license.includes('Bricolage Grotesque Project Authors'));
  assert.ok(license.includes('DM Sans Project Authors'));
  execFileSync(process.execPath,['--check',join(generated,jsName)]);
  assert.ok(!read('dist/assets/site/'+jsName).includes('sourceMappingURL='));
});
