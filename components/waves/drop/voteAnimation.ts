import type { Mojs } from "@mojs/core";
import type { ApiDrop } from "@/generated/models/ApiDrop";

export const VOTE_BUTTON_TRANSITION_MS = 300;
export const particlesDuration = 800;
export const particlesDelay = 50;
export const particleCount = 12;

type ThemeColors = {
  primary: string;
  secondary: string;
};

const defaultTheme: ThemeColors = {
  primary: "rgba(255, 255, 255, 0.9)",
  secondary: "rgba(255, 255, 255, 0.3)",
};

const rankingThemes: { [key: number]: ThemeColors } = {
  1: { primary: "rgba(255, 215, 0, 0.9)", secondary: "rgba(255, 215, 0, 0.3)" },
  2: {
    primary: "rgba(192, 192, 192, 0.9)",
    secondary: "rgba(192, 192, 192, 0.3)",
  },
  3: {
    primary: "rgba(205, 127, 50, 0.9)",
    secondary: "rgba(205, 127, 50, 0.3)",
  },
};

export async function loadVoteAnimation() {
  return (await import("@mojs/core")).default;
}

export function playVoteAnimation(
  mojs: Mojs,
  randomID: string,
  position: ApiDrop["rank"]
) {
  const theme =
    position !== null && position > 0 && position <= 3
      ? rankingThemes[position]
      : defaultTheme;

  const triangleBurst = new mojs.Burst({
    parent: `#vote-particles-${randomID}`,
    radius: { 50: 110 },
    count: 8,
    angle: 45,
    children: {
      shape: "polygon",
      radius: { 8: 0 },
      scale: 1,
      stroke: theme?.primary,
      strokeWidth: 2,
      angle: 210,
      delay: 30,
      speed: 0.2,
      easing: mojs.easing.bezier(0.1, 1, 0.3, 1),
      duration: particlesDuration,
      isShowEnd: false,
    },
  });

  const circleBurst = new mojs.Burst({
    parent: `#vote-particles-${randomID}`,
    radius: { 30: 90 },
    count: 10,
    angle: 0,
    children: {
      shape: "circle",
      fill: [theme?.primary, theme?.secondary],
      delay: "stagger(0, 50)",
      speed: 0.2,
      radius: { 4: 0 },
      easing: mojs.easing.bezier(0.1, 1, 0.3, 1),
      duration: particlesDuration,
      isShowEnd: false,
    },
  });

  const smallBurst = new mojs.Burst({
    parent: `#vote-particles-${randomID}`,
    radius: { 20: 70 },
    count: particleCount,
    angle: 90,
    children: {
      shape: "circle",
      fill: [theme?.secondary, theme?.primary],
      delay: `stagger(0, ${particlesDelay})`,
      speed: 0.3,
      radius: { 3: 0 },
      easing: mojs.easing.bezier(0.1, 1, 0.3, 1),
      duration: particlesDuration,
      isShowEnd: false,
    },
  });

  const scaleButton = new mojs.Html({
    el: `#vote-button-${randomID}`,
    duration: VOTE_BUTTON_TRANSITION_MS,
    scale: { 1.3: 1 },
    easing: mojs.easing.out,
  });

  const animationTimeline = new mojs.Timeline();
  animationTimeline.add([circleBurst, triangleBurst, smallBurst, scaleButton]);
  animationTimeline.replay();
}
