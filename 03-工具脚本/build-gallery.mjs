import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../web/package.json", import.meta.url));
const sharp = require("sharp");
const matter = require("gray-matter");
const exifr = require("exifr");

const isDemo = process.argv.includes("--demo") || process.argv.includes("--placeholder");
const mode = isDemo ? "demo" : "production";
const archive = fileURLToPath(new URL("../02-摄影存档/", import.meta.url));
const output = fileURLToPath(new URL("../web/public/gallery/", import.meta.url));
const indexPath = fileURLToPath(new URL("../web/src/data/gallery.json", import.meta.url));
const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif"]);
const naturalOrder = new Intl.Collator("zh-CN", { numeric: true });
const exifFields = [
  "Make", "Model", "LensModel", "DateTimeOriginal", "ExposureTime", "FNumber",
  "ISO", "FocalLength", "FocalLengthIn35mmFormat", "ExposureCompensation",
];

async function readExif(source) {
  try {
    const parsed = await exifr.parse(source, exifFields);
    if (!parsed) return null;

    const entries = Object.entries(parsed).flatMap(([key, value]) => {
      if (value instanceof Date && Number.isFinite(value.getTime())) {
        return [[key, value.toISOString()]];
      }
      if (typeof value === "string" || Number.isFinite(value)) {
        return [[key, value]];
      }
      return [];
    });
    return entries.length ? Object.fromEntries(entries) : null;
  } catch {
    return null;
  }
}

async function buildPhoto(source, fileName, slug, position) {
  const id = `${slug}-${String(position).padStart(2, "0")}`;
  const thumbPath = join(output, slug, "thumb", `${id}.webp`);
  const cardPath = join(output, slug, "card", `${id}.webp`);
  const viewPath = join(output, slug, "view", `${id}.webp`);
  const publicPath = `/gallery/${encodeURIComponent(slug)}`;
  const { data, info: { width, height, channels } } = await sharp(source)
    .rotate()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const pixels = sharp(data, { raw: { width, height, channels } });
  const [lqip, stats, exif, thumb, card, view] = await Promise.all([
    pixels.clone().resize({ width: 24 }).webp().toBuffer(),
    pixels.clone().stats(),
    readExif(source),
    pixels.clone().resize({
      width: 640, height: 640, fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 76, effort: 6, smartSubsample: true }).toFile(thumbPath),
    pixels.clone().resize({
      width: 1200, height: 1500, fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(cardPath),
    pixels.clone().resize({
      width: 2200, height: 2200, fit: "inside", withoutEnlargement: true,
    }).webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(viewPath),
  ]);

  return {
    id,
    fileName,
    width,
    height,
    aspectRatio: Number((width / height).toFixed(4)),
    orientation: width === height ? "square" : width > height ? "landscape" : "portrait",
    thumbWidth: thumb.width,
    cardWidth: card.width,
    viewWidth: view.width,
    thumbUrl: `${publicPath}/thumb/${encodeURIComponent(id)}.webp`,
    cardUrl: `${publicPath}/card/${encodeURIComponent(id)}.webp`,
    viewUrl: `${publicPath}/view/${encodeURIComponent(id)}.webp`,
    blurDataUrl: `data:image/webp;base64,${lqip.toString("base64")}`,
    dominantColor: "#" + stats.channels.slice(0, 3)
      .map(({ mean }) => Math.round(mean).toString(16).padStart(2, "0")).join(""),
    exif,
  };
}

async function readSeriesMeta(seriesPath) {
  const mdPath = join(seriesPath, "系列说明.md");
  if (!existsSync(mdPath)) {
    if (isDemo) return { data: {}, content: "" };
    throw new Error(`缺少 系列说明.md：${seriesPath}`);
  }
  return matter(await readFile(mdPath, "utf8"));
}

async function buildSeries(source, directory, slugs) {
  const path = join(source, directory);
  const { data, content } = await readSeriesMeta(path);
  if (mode === "production" && data.draft === true) return null;
  if (mode === "production" && (data.placeholder === true || data.demo === true)) {
    throw new Error(`正式系列不能标记为示例/占位：${directory}`);
  }

  const slug = String(data.slug ?? directory);
  const slugKey = slug.normalize("NFC").toLowerCase();
  if (!/^[\p{Letter}\p{Number}][\p{Letter}\p{Number}._\s-]*$/u.test(slug) || slugs.has(slugKey)) {
    throw new Error(`系列 slug 不合法或重复：${directory}（${slug}）`);
  }
  slugs.add(slugKey);

  const originalsDir = join(path, "原图");
  const photoDir = existsSync(originalsDir) ? originalsDir : path;
  const files = (await readdir(photoDir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && !entry.name.startsWith(".") &&
      imageExtensions.has(extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort(naturalOrder.compare);

  if (!files.length && isDemo) return null;

  const cover = data.cover == null ? "" : String(data.cover).trim();
  if (cover && !files.includes(cover)) {
    throw new Error(`系列 ${directory} 的封面 ${cover} 不在图片目录中`);
  }
  await Promise.all([
    mkdir(join(output, slug, "thumb"), { recursive: true }),
    mkdir(join(output, slug, "card"), { recursive: true }),
    mkdir(join(output, slug, "view"), { recursive: true }),
  ]);
  const photos = [];
  for (let start = 0; start < files.length; start += 4) {
    const batch = await Promise.all(files.slice(start, start + 4).map(async (fileName, offset) => {
      try {
        return await buildPhoto(join(photoDir, fileName), fileName, slug, start + offset + 1);
      } catch (cause) {
        throw new Error(`处理照片失败：${directory}/${fileName}`, { cause });
      }
    }));
    photos.push(...batch);
  }

  const title = String(data.title ?? directory);
  console.log(`  ${title} · ${photos.length} 张`);
  return {
    title,
    slug,
    year: typeof data.year === "number" ? data.year : data.year == null ? null : String(data.year),
    location: data.location == null ? null : String(data.location),
    category: data.category == null ? null : String(data.category),
    cover: cover || null,
    draft: data.draft === true,
    placeholder: isDemo,
    source: data.source == null ? null : String(data.source),
    author: data.author == null ? null : String(data.author),
    statement: content.trim(),
    coverPhotoId: (cover ? photos.find((photo) => photo.fileName === cover) : photos[0])?.id ?? null,
    photos,
  };
}

// 首页螺旋选图清单：每行「系列目录/原图/文件名」或「系列目录/文件名」，返回照片 id 与层级；清单缺失时返回空列表。
async function readSpiral(sourceRoot, seriesByDirectory) {
  let text;
  try {
    text = await readFile(join(sourceRoot, "首页螺旋.txt"), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const entries = [];
  let tier = "C";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^['"]|['"]$/g, "");
    if (!line || line.startsWith("#")) continue;
    const marker = /^\[(.*)\]$/.exec(line);
    if (marker) {
      tier = marker[1].toUpperCase();
      if (!["A", "B", "C"].includes(tier)) {
        throw new Error(`首页螺旋.txt 中的未知分层标记：${line}`);
      }
      continue;
    }
    const parts = line.normalize("NFC").split("/");
    const fileName = parts.at(-1);
    const directory = parts.at(parts.at(-2) === "原图" ? -3 : -2);
    const photo = seriesByDirectory.get(directory)?.photos.find((item) => item.fileName.normalize("NFC") === fileName);
    if (!photo) throw new Error(`首页螺旋.txt 中的照片找不到或所在系列未上线：${line}`);
    entries.push({ id: photo.id, tier });
  }
  console.log(`  首页螺旋 · ${entries.length} 张`);
  if (entries.length > 20) {
    console.warn(`  首页螺旋清单超过 20 张，网页只按 A → B → C 顺序取前 20 张`);
  }
  return entries;
}

async function buildGallery() {
  const temporaryIndex = `${indexPath}.tmp`;
  await rm(indexPath, { force: true });
  await rm(temporaryIndex, { force: true });
  await mkdir(output, { recursive: true });
  const oldEntries = await readdir(output);
  for (const name of oldEntries) {
    if (name !== ".gitkeep") await rm(join(output, name), { recursive: true, force: true });
  }

  const demoRoot = existsSync(join(archive, "_demo"))
    ? join(archive, "_demo")
    : join(archive, "_placeholder");
  const source = isDemo ? demoRoot : archive;
  const directories = existsSync(source)
    ? (await readdir(source, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && !/^[._]/.test(entry.name))
        .map((entry) => entry.name)
        .sort(naturalOrder.compare)
    : [];
  const series = [];
  const seriesByDirectory = new Map();
  const slugs = new Set();
  for (const directory of directories) {
    const item = await buildSeries(source, directory, slugs);
    if (item) {
      series.push(item);
      seriesByDirectory.set(directory.normalize("NFC"), item);
    }
  }
  const spiral = await readSpiral(source, seriesByDirectory);
  const stats = {
    seriesCount: series.length,
    photoCount: series.reduce((count, item) => count + item.photos.length, 0),
  };
  const gallery = { mode, generatedAt: new Date().toISOString(), stats, spiral, series };

  await mkdir(new URL("../web/src/data/", import.meta.url), { recursive: true });
  await writeFile(temporaryIndex, JSON.stringify(gallery, null, 2) + "\n");
  await rename(temporaryIndex, indexPath);
  console.log(`图片索引已生成（${mode}）：${stats.seriesCount} 个系列，${stats.photoCount} 张图片。`);
}

try {
  await buildGallery();
} catch (error) {
  console.error("图片管线执行失败。", error);
  process.exitCode = 1;
}
