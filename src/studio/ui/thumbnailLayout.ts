export function thumbnailScale(width: number, height: number, sourceWidth: number, sourceHeight: number) {
  if (![width, height, sourceWidth, sourceHeight].every(value => Number.isFinite(value) && value > 0)) return 0;
  return Math.min(width / sourceWidth, height / sourceHeight);
}

export function observeThumbnails() {
  return new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const thumb = target.firstElementChild as HTMLElement | null;
      if (!thumb) continue;
      const scale = thumbnailScale(contentRect.width, contentRect.height, thumb.offsetWidth, thumb.offsetHeight);
      thumb.style.setProperty('--overview-scale', String(scale));
    }
  });
}
