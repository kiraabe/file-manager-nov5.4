import { FileItem } from "@/context/FileClipboardContext";

interface TouchState {
  startX: number;
  startY: number;
  startTime: number;
  moved: boolean;
  element: HTMLElement | null;
}

interface TouchHandlerOptions {
  onTap?: (item: FileItem) => void;
  onLongPress?: (item: FileItem) => void;
  onSwipeLeft?: (item: FileItem) => void;
  onSwipeRight?: (item: FileItem) => void;
  longPressDuration?: number;
  swipeThreshold?: number;
  moveThreshold?: number;
}

export class TouchHandler {
  private touchState: TouchState | null = null;
  private longPressTimer: NodeJS.Timeout | null = null;
  private options: Required<TouchHandlerOptions>;

  constructor(options: TouchHandlerOptions = {}) {
    this.options = {
      onTap: () => {},
      onLongPress: () => {},
      onSwipeLeft: () => {},
      onSwipeRight: () => {},
      longPressDuration: 500,
      swipeThreshold: 100,
      moveThreshold: 10,
      ...options,
    };
  }

  handleTouchStart = (e: React.TouchEvent, item: FileItem) => {
    if (e.touches.length !== 1) return;

    const touch = e.touches[0];
    this.touchState = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      moved: false,
      element: e.currentTarget as HTMLElement,
    };

    // Start long press timer
    this.longPressTimer = setTimeout(() => {
      if (this.touchState && !this.touchState.moved) {
        this.options.onLongPress(item);
        this.addHapticFeedback();
      }
    }, this.options.longPressDuration);

    // Add visual feedback
    this.addTouchFeedback(this.touchState.element, true);
  };

  handleTouchMove = (e: React.TouchEvent) => {
    if (!this.touchState || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const deltaX = Math.abs(touch.clientX - this.touchState.startX);
    const deltaY = Math.abs(touch.clientY - this.touchState.startY);

    if (
      deltaX > this.options.moveThreshold ||
      deltaY > this.options.moveThreshold
    ) {
      this.touchState.moved = true;
      this.clearLongPressTimer();
      this.addTouchFeedback(this.touchState.element, false);
    }
  };

  handleTouchEnd = (e: React.TouchEvent, item: FileItem) => {
    if (!this.touchState) return;

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - this.touchState.startX;
    const deltaY = touch.clientY - this.touchState.startY;
    const duration = Date.now() - this.touchState.startTime;

    this.clearLongPressTimer();
    this.addTouchFeedback(this.touchState.element, false);

    // Handle tap
    if (!this.touchState.moved && duration < this.options.longPressDuration) {
      this.options.onTap(item);
    }

    // Handle swipe
    if (this.touchState.moved) {
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);

      // Horizontal swipe (more horizontal than vertical movement)
      if (absX > this.options.swipeThreshold && absX > absY) {
        if (deltaX > 0) {
          this.options.onSwipeRight(item);
        } else {
          this.options.onSwipeLeft(item);
        }
      }
    }

    this.touchState = null;
  };

  handleTouchCancel = () => {
    this.clearLongPressTimer();
    if (this.touchState?.element) {
      this.addTouchFeedback(this.touchState.element, false);
    }
    this.touchState = null;
  };

  private clearLongPressTimer() {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private addTouchFeedback(element: HTMLElement | null, active: boolean) {
    if (!element) return;

    if (active) {
      element.style.transform = "scale(0.98)";
      element.style.opacity = "0.8";
      element.style.transition = "transform 0.1s ease, opacity 0.1s ease";
    } else {
      element.style.transform = "";
      element.style.opacity = "";
      element.style.transition = "transform 0.2s ease, opacity 0.2s ease";
    }
  }

  private addHapticFeedback() {
    // Haptic feedback for supported devices
    if ("vibrate" in navigator) {
      navigator.vibrate(50);
    }
  }

  cleanup() {
    this.clearLongPressTimer();
    if (this.touchState?.element) {
      this.addTouchFeedback(this.touchState.element, false);
    }
    this.touchState = null;
  }
}

// Hook for easy usage
export const useTouchHandler = (options: TouchHandlerOptions = {}) => {
  const touchHandler = new TouchHandler(options);

  return {
    getTouchProps: (item: FileItem) => ({
      onTouchStart: (e: React.TouchEvent) =>
        touchHandler.handleTouchStart(e, item),
      onTouchMove: touchHandler.handleTouchMove,
      onTouchEnd: (e: React.TouchEvent) => touchHandler.handleTouchEnd(e, item),
      onTouchCancel: touchHandler.handleTouchCancel,
    }),
    cleanup: touchHandler.cleanup,
  };
};
