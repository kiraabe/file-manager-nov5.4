import { useState, useEffect, useRef } from 'react';

interface UseCountdownProps {
  initialTime: number; // in milliseconds
  onComplete?: () => void;
  active?: boolean;
}

interface CountdownResult {
  timeLeft: number; // in milliseconds
  minutes: number;
  seconds: number;
  isActive: boolean;
  reset: (newTime?: number) => void;
  stop: () => void;
  start: () => void;
}

export function useCountdown({ 
  initialTime, 
  onComplete, 
  active = true 
}: UseCountdownProps): CountdownResult {
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [isActive, setIsActive] = useState(active);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isActive && timeLeft > 0) {
      intervalRef.current = setInterval(() => {
        setTimeLeft((time) => {
          const newTime = time - 1000;
          if (newTime <= 0) {
            setIsActive(false);
            onComplete?.();
            return 0;
          }
          return newTime;
        });
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isActive, timeLeft, onComplete]);

  const reset = (newTime?: number) => {
    const resetTime = newTime ?? initialTime;
    setTimeLeft(resetTime);
    setIsActive(true);
  };

  const stop = () => {
    setIsActive(false);
  };

  const start = () => {
    if (timeLeft > 0) {
      setIsActive(true);
    }
  };

  const minutes = Math.floor(timeLeft / 60000);
  const seconds = Math.floor((timeLeft % 60000) / 1000);

  return {
    timeLeft,
    minutes,
    seconds,
    isActive,
    reset,
    stop,
    start
  };
}
