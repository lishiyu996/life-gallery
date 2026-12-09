import { useState } from "react";
import { defaults, TUNE_KEY, type Parameters } from "./parameters";

type Key = keyof Parameters;
// 只保留照片叠重叠程度的滑杆，数值越小重叠越多。落叠阶段的改动实时生效，聚拢阶段需重播查看。
const SLIDERS: [Key, string, number, number][] = [
  ["pileSpread", "落叠错位 px", 20, 0.5],
  ["pileRoll", "落叠歪斜 °", 8, 0.1],
  ["gatherSpread", "聚拢后错位 px", 12, 0.5],
  ["gatherRoll", "聚拢后歪斜 °", 5, 0.1],
];

function save(params: Parameters) {
  const changed = Object.fromEntries(
    (Object.keys(params) as Key[])
      .filter((key) => params[key] !== defaults[key])
      .map((key) => [key, params[key]]),
  );
  localStorage.setItem(TUNE_KEY, JSON.stringify(changed));
  return changed;
}

export default function Tune({
  params,
  update,
}: {
  params: Parameters;
  update: () => void;
}) {
  const [, rerender] = useState(0);
  const [copied, setCopied] = useState(false);
  return (
    <details className="panel" open>
      <summary>螺旋参数</summary>
      <div className="panel-actions">
        <button type="button" onClick={() => location.reload()}>
          重播入场
        </button>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard
              .writeText(JSON.stringify(save(params), null, 2))
              .then(() => setCopied(true));
          }}
        >
          {copied ? "已复制" : "复制改动"}
        </button>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(TUNE_KEY);
            location.reload();
          }}
        >
          恢复默认
        </button>
      </div>
      {SLIDERS.map(([key, label, max, step]) => (
        <label key={key}>
          {label} {params[key]}
          <input
            type="range"
            min={0}
            max={max}
            step={step}
            value={params[key]}
            onChange={(e) => {
              params[key] = e.target.valueAsNumber;
              save(params);
              rerender((n) => n + 1);
              update();
            }}
          />
        </label>
      ))}
    </details>
  );
}
