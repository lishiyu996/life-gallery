import { readFile } from "node:fs/promises";

const indexUrl = new URL("../web/src/data/gallery.json", import.meta.url);

try {
  const { mode } = JSON.parse(await readFile(indexUrl, "utf8"));
  if (mode !== "demo" && mode !== "placeholder" && mode !== "production") {
    throw new Error("gallery.json 的 mode 无效，请重新运行图片管线。");
  }
  const allowDemo =
    process.env.ALLOW_PLACEHOLDER_BUILD === "1" || process.env.ALLOW_DEMO_BUILD === "1";
  if ((mode === "demo" || mode === "placeholder") && !allowDemo) {
    throw new Error(
      "正式构建已拦截：当前图片索引使用官方 Demo 示例素材。请先放入个人作品并运行 pnpm gallery:build 生成正式索引；若需构建示例预览站请用 pnpm build:preview。",
    );
  }
} catch (error) {
  console.error(error.code === "ENOENT"
    ? "正式构建已拦截：找不到 gallery.json，请先运行 pnpm gallery:build。"
    : error.message);
  process.exitCode = 1;
}
