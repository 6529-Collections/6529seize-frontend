import styles from "./WaveDropReactions.module.css";

export const getReactionClassNames = ({
  animate,
  canReact,
  selected,
}: {
  readonly animate: boolean;
  readonly canReact: boolean;
  readonly selected: boolean;
}) => {
  let hoverStyle = "";
  if (canReact) {
    hoverStyle = selected
      ? "hover:tw-border-primary-500 hover:tw-bg-primary-500/10"
      : "hover:tw-border-iron-500 hover:tw-bg-iron-900/40";
  }

  let animationStyle = "";
  if (animate) {
    animationStyle = selected
      ? styles["reactionSlideUp"]!
      : styles["reactionSlideDown"]!;
  }

  return {
    borderStyle: selected ? "tw-border-primary-500" : "tw-border-iron-700",
    bgStyle: selected ? "tw-bg-primary-500/10" : "tw-bg-iron-900/40",
    hoverStyle,
    animationStyle,
  };
};
