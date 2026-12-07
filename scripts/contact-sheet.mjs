// Tiles every .png in a folder into one labelled JPEG, so a whole pass can be read in one look.
//   W=400 H=250 node contact-sheet.mjs <dir> <out.jpg> [columns]     (phone shots: W=260 H=563)
// Needs sharp (npm i sharp).
import sharp from 'sharp';
import fs from 'node:fs';
const [dir, out, cols = 5] = process.argv.slice(2);
const W = +(process.env.W || 400), H = +(process.env.H || 250), L = 22;
const files = fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(`${dir}/${f}`).resize(W, H).toBuffer(), left: (i % cols) * W, top: Math.floor(i / cols) * (H + L) + L })));
const rows = Math.ceil(files.length / cols);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const labels = files.map((f, i) => `<text x="${(i % cols) * W + 4}" y="${Math.floor(i / cols) * (H + L) + 16}" font-size="15" fill="#fff" font-family="Arial">${esc(f)}</text>`).join('');
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cols * W}" height="${rows * (H + L)}">${labels}</svg>`);
await sharp({ create: { width: cols * W, height: rows * (H + L), channels: 3, background: '#333' } }).composite([...tiles, { input: svg, left: 0, top: 0 }]).jpeg({ quality: 72 }).toFile(out);
console.log(files.length, 'tiles →', out);
