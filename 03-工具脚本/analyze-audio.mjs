import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const installFlag = args.includes("--install");
const positional = args.filter((arg) => !arg.startsWith("--"));
const inputArg = positional[0];

if (!inputArg) {
  console.error(
    "用法: node 03-工具脚本/analyze-audio.mjs <音频文件路径> [--install]\n" +
      "  --install  将音频写入 web/public/audio/bgm.mp3，并在可用时生成前奏切片 bgm-intro.mp3",
  );
  process.exit(1);
}

const inputPath = resolve(process.cwd(), inputArg);
if (!existsSync(inputPath)) {
  console.error(`找不到音频文件: ${inputPath}`);
  process.exit(1);
}

const audioDir = fileURLToPath(new URL("../web/public/audio/", import.meta.url));
const targetBgm = resolve(audioDir, "bgm.mp3");
const targetIntro = resolve(audioDir, "bgm-intro.mp3");
const round2 = (n) => Math.round(n * 100) / 100;

function hasCommand(cmd) {
  const probe = spawnSync(cmd, ["-version"], { stdio: "ignore" });
  return !probe.error && probe.status === 0;
}

function installHint() {
  if (process.platform === "darwin") return "brew install ffmpeg";
  if (process.platform === "win32") return "winget install Gyan.FFmpeg";
  return "sudo apt-get install -y ffmpeg";
}

function analyzePcmFloat32(buffer, sampleRate) {
  const samples = new Float32Array(
    buffer.buffer,
    buffer.byteOffset,
    Math.floor(buffer.byteLength / 4),
  );
  const duration = samples.length / sampleRate;
  const winSec = 0.05;
  const winSamples = Math.max(1, Math.floor(sampleRate * winSec));
  const winCount = Math.floor(samples.length / winSamples);

  if (winCount < 20 || duration < 4) {
    return {
      duration: round2(duration),
      entryStartOffset: 0,
      shortTrack: true,
    };
  }

  const rms = new Float32Array(winCount);
  for (let w = 0; w < winCount; w++) {
    const start = w * winSamples;
    let sum = 0;
    for (let i = 0; i < winSamples; i++) {
      const v = samples[start + i];
      sum += v * v;
    }
    rms[w] = Math.sqrt(sum / winSamples);
  }

  const sorted = Array.from(rms).sort((a, b) => a - b);
  const p90 = sorted[Math.floor(sorted.length * 0.9)] || 0.01;
  const onsetThreshold = Math.max(0.0035, p90 * 0.08);
  const tailThreshold = Math.max(0.0025, p90 * 0.05);

  let firstActiveWin = 0;
  for (let w = 0; w < winCount; w++) {
    if (rms[w] >= onsetThreshold) {
      firstActiveWin = w;
      break;
    }
  }

  let lastActiveWin = winCount - 1;
  for (let w = winCount - 1; w >= 0; w--) {
    if (rms[w] >= tailThreshold) {
      lastActiveWin = w;
      break;
    }
  }

  const entryStartOffset = round2(Math.max(0, firstActiveWin * winSec - 0.04));
  const crossfadeSeconds = round2(Math.min(3.6, Math.max(1.2, duration * 0.08)));
  const crossfadeHead = round2(
    Math.min(Math.max(entryStartOffset, 0.4), Math.max(0.4, duration * 0.1)),
  );

  const rawEnd = (lastActiveWin + 1) * winSec;
  const minLoopEnd = crossfadeHead + crossfadeSeconds * 2 + 1.5;
  const loopEndTarget = round2(
    Math.min(duration - 0.1, Math.max(minLoopEnd, rawEnd - 0.2)),
  );

  // 在前奏切片区间内寻找能量局部低谷作为无感交接点
  const introDuration = Math.min(20, duration);
  const minHandoffSec = Math.max(entryStartOffset + 2.2, 3.2);
  const maxHandoffSec = Math.min(18.4, introDuration - 0.8);
  const minWin = Math.floor(minHandoffSec / winSec);
  const maxWin = Math.min(winCount - 3, Math.floor(maxHandoffSec / winSec));

  const valleys = [];
  for (let w = Math.max(2, minWin); w <= maxWin; w++) {
    const cur = (rms[w - 1] + rms[w] + rms[w + 1]) / 3;
    const prev = (rms[w - 2] + rms[w - 1]) / 2;
    const next = (rms[w + 1] + rms[w + 2]) / 2;
    if (cur <= prev && cur <= next) {
      valleys.push({ sec: round2(w * winSec), energy: cur });
    }
  }
  valleys.sort((a, b) => a.energy - b.energy);

  const handoffPoints = [];
  for (const cand of valleys) {
    if (handoffPoints.every((p) => Math.abs(p - cand.sec) >= 1.8)) {
      handoffPoints.push(cand.sec);
      if (handoffPoints.length >= 6) break;
    }
  }
  handoffPoints.sort((a, b) => a - b);

  return {
    duration: round2(duration),
    entryStartOffset,
    introDuration: round2(introDuration),
    loop:
      duration >= minLoopEnd + 1
        ? {
            crossfadeHead,
            crossfadeSeconds,
            loopEndTarget,
            ...(handoffPoints.length ? { handoffPoints } : {}),
          }
        : undefined,
  };
}

const ffmpegReady = hasCommand("ffmpeg");
const ext = extname(inputPath).toLowerCase();

if (!ffmpegReady) {
  let installed = false;
  if (installFlag && ext === ".mp3") {
    mkdirSync(audioDir, { recursive: true });
    if (resolve(inputPath) !== resolve(targetBgm)) {
      copyFileSync(inputPath, targetBgm);
    }
    // 清理旧的前奏切片，避免残留上一首曲目的前奏
    rmSync(targetIntro, { force: true });
    installed = true;
  }

  const fallbackConfig = {
    enabled: true,
    url: "/audio/bgm.mp3",
    introUrl: "",
    entryStartOffset: 0,
    targetGain: 0.78,
  };

  console.log(
    JSON.stringify(
      {
        ok: ext === ".mp3" || !installFlag,
        analyzer: "fallback",
        ffmpegAvailable: false,
        optionalDependencyHint: `未检测到 ffmpeg（可选安装命令: ${installHint()}）。可询问用户是否安装以获得精确片头静音跳过、循环点测算与前奏秒开切片；若不安装，Agent 也可改用本机其他音频工具（如 Python / macOS afinfo & afconvert）或直接使用下方 fallback audio 配置（前端内置 WebAudio 自适应余弦交叉淡化无缝循环）。`,
        inputFormat: ext || "unknown",
        installedToPublicAudio: installed,
        requiresTranscodeForNonMp3: ext !== ".mp3",
        recommendedAudioConfig: fallbackConfig,
      },
      null,
      2,
    ),
  );
  process.exit(installFlag && ext !== ".mp3" ? 2 : 0);
}

const sampleRate = 16000;
const pcmProc = spawnSync(
  "ffmpeg",
  [
    "-v",
    "error",
    "-i",
    inputPath,
    "-ac",
    "1",
    "-ar",
    String(sampleRate),
    "-f",
    "f32le",
    "pipe:1",
  ],
  { maxBuffer: 128 * 1024 * 1024 },
);

if (pcmProc.status !== 0 || !pcmProc.stdout?.byteLength) {
  console.error(
    "ffmpeg 解码音频失败:",
    pcmProc.stderr?.toString("utf8") || "未知错误",
  );
  process.exit(1);
}

const analysis = analyzePcmFloat32(pcmProc.stdout, sampleRate);
const useIntroSlice = Boolean(analysis.loop && analysis.duration > 24);

if (installFlag) {
  mkdirSync(audioDir, { recursive: true });
  if (ext === ".mp3") {
    if (resolve(inputPath) !== resolve(targetBgm)) {
      copyFileSync(inputPath, targetBgm);
    }
  } else {
    const transcode = spawnSync(
      "ffmpeg",
      ["-y", "-v", "error", "-i", inputPath, "-vn", "-c:a", "libmp3lame", "-q:a", "2", targetBgm],
      { stdio: "pipe" },
    );
    if (transcode.status !== 0) {
      console.error("转换 bgm.mp3 失败:", transcode.stderr?.toString("utf8"));
      process.exit(1);
    }
  }

  if (useIntroSlice) {
    const sliceArgs =
      ext === ".mp3"
        ? ["-y", "-v", "error", "-i", targetBgm, "-t", "20", "-c", "copy", targetIntro]
        : ["-y", "-v", "error", "-i", targetBgm, "-t", "20", "-c:a", "libmp3lame", "-q:a", "3", targetIntro];
    const slice = spawnSync("ffmpeg", sliceArgs, { stdio: "pipe" });
    if (slice.status !== 0) {
      rmSync(targetIntro, { force: true });
    }
  } else {
    rmSync(targetIntro, { force: true });
  }
}

const recommendedAudioConfig = {
  enabled: true,
  url: "/audio/bgm.mp3",
  introUrl: useIntroSlice ? "/audio/bgm-intro.mp3" : "",
  entryStartOffset: analysis.entryStartOffset,
  targetGain: 0.78,
  ...(analysis.loop ? { loop: analysis.loop } : {}),
};

console.log(
  JSON.stringify(
    {
      ok: true,
      analyzer: "ffmpeg-pcm",
      ffmpegAvailable: true,
      durationSeconds: analysis.duration,
      installedToPublicAudio: installFlag,
      introSliced: installFlag ? useIntroSlice && existsSync(targetIntro) : useIntroSlice,
      recommendedAudioConfig,
    },
    null,
    2,
  ),
);
