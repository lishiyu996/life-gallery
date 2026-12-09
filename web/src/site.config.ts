export interface AudioLoopConfig {
  /** 循环起点前的交叉淡化取样起点（秒） */
  crossfadeHead: number;
  /** 首尾等功率余弦交叉淡化时长（秒） */
  crossfadeSeconds: number;
  /** 循环截取终点（秒） */
  loopEndTarget: number;
  /** 前奏切片向完整音轨无感交接的安静时刻列表（秒） */
  handoffPoints?: number[];
}

export interface SiteConfig {
  /** 浏览器标签页标题 */
  title: string;
  /** 首页中央与系列页顶栏的品牌署名（如姓名拼音 + 副标） */
  brand: {
    primary: string;
    secondary?: string;
  };
  /** 首次进站照片落叠完成后的入口按钮文案 */
  entryLabel: string;
  /** 可选：全站强调色（用于品牌分隔符、导览链接、缩略图高亮边框与焦点环，默认 "#d4c5a9"） */
  accentColor?: string;
  /** 全局背景音乐配置（将 enabled 设为 false 或清空 url 可关闭背景音乐） */
  audio: {
    enabled: boolean;
    /** 完整循环音轨路径（置于 web/public/ 下） */
    url: string;
    /** 可选：前奏短切片路径，用于首屏快速预载、点击零延迟起播；换自己的单首音乐时可留空 "" */
    introUrl?: string;
    /** 首次点击进站时的起播秒数 */
    entryStartOffset?: number;
    /** 播放目标音量（0 ~ 1） */
    targetGain?: number;
    /** 可选：针对曲目精调的无缝循环点；留空则自动按曲目时长生成首尾平滑交叉淡化 */
    loop?: AudioLoopConfig;
  };
}

export const siteConfig: SiteConfig = {
  title: "摄影存档",
  brand: {
    primary: "LIFE",
    secondary: "GALLERY",
  },
  entryLabel: "点击进入",
  accentColor: "#d4c5a9",
  // 默认附带 CC0 免版权毛毡钢琴曲（Freesound #868509, CC0 1.0）
  audio: {
    enabled: true,
    url: "/audio/bgm.mp3",
    introUrl: "/audio/bgm-intro.mp3",
    entryStartOffset: 0.92,
    targetGain: 0.78,
    loop: {
      crossfadeHead: 0.4,
      crossfadeSeconds: 3.6,
      loopEndTarget: 173.2,
      handoffPoints: [3.8, 5.5, 7.8, 11.6, 15.9, 18.0],
    },
  },
};
