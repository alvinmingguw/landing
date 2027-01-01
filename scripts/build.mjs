import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { createHash } from 'node:crypto';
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
// Keep the tiny theme bootstrap inline and classic-script order intact. Extract
// only the known large static blocks from the portfolio, never arbitrary raw
// scripts, JSON-LD or structured markup. Generated references stay relative so
// GitHub Pages subpaths and the canonical domain both work.
const generated = new Map();
function asset(name, extension, contents) {
  const revision = createHash('sha256').update(contents).digest('hex').slice(0, 16);
  const filename = `${name}.${revision}.${extension}`;
  generated.set(filename, contents);
  return filename;
}
async function externalizePortfolio(source) {
  const styles = [...source.matchAll(/<style>([\s\S]*?)<\/style>/g)];
  const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].filter(match => /\bconst CATALOG\s*=/.test(match[1]));
  if (styles.length !== 1 || scripts.length !== 1) {
    throw new Error('Portfolio asset extraction markers changed; review build before publishing.');
  }
  let css = styles[0][1];
  // Keep the original font license texts in the generated artifact. Decode
  // the existing WOFF2 bytes unchanged so CSS no longer embeds huge base64.
  const licenses = [...css.matchAll(/\/\* Copyright[\s\S]*?\*\//g)].map(match => match[0].slice(2,-2).trim());
  if (licenses.length !== 2) throw new Error('Expected the two existing OFL notices.');
  const fontData = [...css.matchAll(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
  if (fontData.length !== 2) throw new Error('Expected the two existing WOFF2 fonts.');
  for (const [index, match] of fontData.entries()) {
    const bytes = Buffer.from(match[1], 'base64');
    if (bytes.subarray(0,4).toString() !== 'wOF2') throw new Error('Invalid embedded WOFF2.');
    const name = asset(['bricolage-grotesque','dm-sans'][index], 'woff2', bytes);
    css = css.replace(match[0], `url(./${name})`);
  }
  const licenseFile = asset('font-licenses','txt',licenses.join('\n\n')+'\n');
  const optimized = new CleanCSS({level:1,rebase:false}).minify(css);
  if (optimized.errors.length) throw new Error(optimized.errors.join('; '));
  const cssFile = asset('portfolio','css',`/*! Font licenses: ${licenseFile} */`+optimized.styles);
  const js = (await jsMinify(scripts[0][1], {sourceMap:false,module:false,compress:true,mangle:true})).code;
  if (!js) throw new Error('Empty portfolio script.');
  const jsFile = asset('portfolio','js',js);
  return source.replace(styles[0][0],`<link rel="stylesheet" href="./assets/site/${cssFile}">`)
    .replace(scripts[0][0],`<script src="./assets/site/${jsFile}"></script>`);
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
      result = await htmlMinify(path === join(out,'index.html') ? await externalizePortfolio(source) : source, {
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
const generatedDir = join(out,'assets','site');
await mkdir(generatedDir,{recursive:true});
for (const [filename, bytes] of generated) {
  await writeFile(join(generatedDir,filename),bytes);
  console.log('assets/site/'+filename,Buffer.byteLength(bytes));
}
