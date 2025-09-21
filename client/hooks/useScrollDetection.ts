import { useState, useEffect, useCallback } from "react";

interface UseScrollDetectionProps {
  threshold?: number; // Pixels scrolled before showing floating UI
  showOnScrollDown?: boolean; // Show when scrolling down
  showOnScrollUp?: boolean; // Show when scrolling up
}

interface ScrollInfo {
  scrollY: number;
  scrollDirection: "up" | "down" | "none";
  isScrolled: boolean; // true if scrolled past threshold
  isAtTop: boolean;
  isAtBottom: boolean;
  scrollPercentage: number; // 0-100
}

export const useScrollDetection = ({
  threshold = 100,
  showOnScrollDown = true,
  showOnScrollUp = true,
}: UseScrollDetectionProps = {}): ScrollInfo & {
  shouldShowFloatingUI: boolean;
  scrollToTop: () => void;
  scrollToBottom: () => void;
} => {
  const [scrollY, setScrollY] = useState(0);
  const [previousScrollY, setPreviousScrollY] = useState(0);
  const [scrollDirection, setScrollDirection] = useState<"up" | "down" | "none">("none");
  const [shouldShowFloatingUI, setShouldShowFloatingUI] = useState(false);

  const updateScroll = useCallback(() => {
    const currentScrollY = window.scrollY;
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    
    // Determine scroll direction
    let direction: "up" | "down" | "none" = "none";
    if (currentScrollY > previousScrollY) {
      direction = "down";
    } else if (currentScrollY < previousScrollY) {
      direction = "up";
    }

    // Calculate scroll percentage
    const scrollPercentage = maxScroll > 0 ? (currentScrollY / maxScroll) * 100 : 0;

    // Determine if floating UI should be visible
    const isScrolled = currentScrollY > threshold;
    const shouldShow = isScrolled && (
      (direction === "down" && showOnScrollDown) ||
      (direction === "up" && showOnScrollUp) ||
      direction === "none"
    );

    setScrollY(currentScrollY);
    setPreviousScrollY(currentScrollY);
    setScrollDirection(direction);
    setShouldShowFloatingUI(shouldShow);
  }, [previousScrollY, threshold, showOnScrollDown, showOnScrollUp]);

  useEffect(() => {
    const handleScroll = () => {
      requestAnimationFrame(updateScroll);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    
    // Initial call
    updateScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [updateScroll]);

  const scrollToTop = useCallback(() => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }, []);

  const scrollToBottom = useCallback(() => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "smooth",
    });
  }, []);

  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  const scrollPercentage = maxScroll > 0 ? (scrollY / maxScroll) * 100 : 0;
  const isAtTop = scrollY <= 10; // Small threshold for "at top"
  const isAtBottom = scrollY >= maxScroll - 10; // Small threshold for "at bottom"
  const isScrolled = scrollY > threshold;

  return {
    scrollY,
    scrollDirection,
    isScrolled,
    isAtTop,
    isAtBottom,
    scrollPercentage,
    shouldShowFloatingUI,
    scrollToTop,
    scrollToBottom,
  };
};
