import { toPng } from "html-to-image";

export async function downloadMintCard(
  card: HTMLDivElement,
  mintNumber: number
) {
  // Clone the card and strip ignored elements
  const clone = card.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll("[data-ignore-screenshot]")
    .forEach((el) => el.remove());

  // Create a tight, offscreen wrapper so there is no outside gap
  const mount = document.createElement("div");
  const rect = card.getBoundingClientRect();
  Object.assign(mount.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    padding: "0",
    margin: "0",
    background: "transparent",
    display: "inline-block",
    lineHeight: "normal",
    width: `${rect.width}px`, // lock width to avoid reflow differences
  });

  // Ensure the clone itself doesn't carry margins
  Object.assign(clone.style, {
    margin: "0",
    height: "auto",
    minHeight: "0",
    display: "block",
  });

  mount.appendChild(clone);
  document.body.appendChild(mount);

  try {
    // Measure tight dimensions and render the clone directly
    const width = Math.ceil(clone.scrollWidth || rect.width);
    const height = Math.ceil(
      clone.scrollHeight || clone.getBoundingClientRect().height || 0
    );

    const dataUrl = await toPng(clone, {
      cacheBust: true,
      pixelRatio: window.devicePixelRatio || 1,
      width,
      height,
      backgroundColor: getComputedStyle(card).backgroundColor,
    });

    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `meme-${mintNumber}-mint.png`;
    link.click();
  } finally {
    mount.remove();
  }
}
