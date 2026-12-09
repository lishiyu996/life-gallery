import type { Settings } from "./layout";

const controls: [
  Exclude<keyof Settings, "parallax" | "spotFollow">,
  string,
  number,
  number,
  number,
][] = [
  ["columnsAcross", "每屏列数（控制列宽）", 1, 8, 0.05],
  ["gapRatio", "间隙比例", 0, 0.1, 0.001],
  ["dome", "穹顶强度", 0, 0.35, 0.01],
  ["lensGain", "透镜强度", 0, 0.6, 0.01],
  ["lensRadius", "透镜半径（列距倍数）", 0.3, 3, 0.1],
  ["vignette", "四周压暗强度", 0, 0.95, 0.02],
  ["focusRadius", "聚焦亮区半径", 0.3, 1.5, 0.02],
  ["follow", "每帧追赶比例", 0.01, 1, 0.01],
  ["drag", "鼠标拖拽倍率", 0.5, 4, 0.1],
  ["touch", "触摸拖拽倍率", 0.5, 5, 0.1],
];

export default function Tune({
  settings,
  update,
}: {
  settings: Settings;
  update: (layout: boolean) => void;
}) {
  return (
    <details open className="panel">
      <summary>画布参数</summary>
      <label>
        图片视差
        <input
          name="parallax"
          type="checkbox"
          defaultChecked={settings.parallax}
          onChange={(e) => {
            settings.parallax = e.target.checked;
            update(false);
          }}
        />
      </label>
      <label>
        暗角跟随鼠标
        <input
          name="spotFollow"
          type="checkbox"
          defaultChecked={settings.spotFollow}
          onChange={(e) => {
            settings.spotFollow = e.target.checked;
            update(false);
          }}
        />
      </label>
      {controls.map(([key, label, min, max, step]) => (
        <label key={key}>
          {label}
          <input
            name={key}
            type="number"
            defaultValue={settings[key]}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              if (
                !e.target.validity.valid ||
                !Number.isFinite(e.target.valueAsNumber)
              )
                return;
              settings[key] = e.target.valueAsNumber;
              update(["columnsAcross", "gapRatio"].includes(key));
            }}
          />
        </label>
      ))}
    </details>
  );
}
