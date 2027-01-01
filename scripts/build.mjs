import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify as htmlMinify } from 'html-minifier-terser';
import { minify as jsMinify } from 'terser';
import CleanCSS from 'clean-css';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = resolve(root, 'dist');
await rm(out, {recursive:true, force:true});
await mkdir(out, {recursive:true});
for (const entry of ['index.html','assets','audio','booking']) {
  await cp(join(root, entry), join(out, entry), {recursive:true});
}
async function compress(dir) {
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) { await compress(path); continue; }
    const ext = extname(path);
    if (!['.html','.css','.js'].includes(ext)) continue;
    const source = await readFile(path,'utf8');
    let result;
    if (ext === '.html') {
      result = await htmlMinify(source, {
        collapseWhitespace: true,
        conservativeCollapse: true,
        removeComments: true,
        minifyCSS: true,
        minifyJS: true,
      });
    } else if (ext === '.css') {
      const minified = new CleanCSS({level:1}).minify(source);
      if (minified.errors.length) throw new Error(minified.errors.join('; '));
      result = minified.styles;
    } else {
      result = (await jsMinify(source, {sourceMap:false, module:false, compress:true, mangle:true})).code;
    }
    if (!result) throw new Error('Empty minified output: '+path);
    await writeFile(path,result);
    console.log(path.slice(out.length+1), Buffer.byteLength(source), '->', Buffer.byteLength(result));
  }
}
await compress(out);
