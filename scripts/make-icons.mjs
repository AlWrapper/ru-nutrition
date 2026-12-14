// Rasterizes public/art/logo.svg into the PWA / touch icons:  node scripts/make-icons.mjs
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const logo = readFileSync("public/art/logo.svg", "utf8");
// Maskable: full-bleed background, artwork shrunk into the 80% safe zone.
const inner = logo.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<rect[^>]*\/>/, "");
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#cc0033"/><g transform="translate(76.8 76.8) scale(.7)">${inner}</g></svg>`;

mkdirSync("public/icons", { recursive: true });
const jobs = [
  [logo, 192, "public/icons/icon-192.png"],
  [logo, 512, "public/icons/icon-512.png"],
  [maskable, 512, "public/icons/maskable-512.png"],
  [maskable, 180, "app/apple-icon.png"],
];
for (const [svg, size, file] of jobs) {
  await sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png({ compressionLevel: 9, palette: true }).toFile(file);
  console.log("wrote", file);
}
copyFileSync("public/art/logo.svg", "app/icon.svg");
console.log("wrote app/icon.svg");
