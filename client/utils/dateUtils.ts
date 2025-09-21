/**
 * Date and time formatting utilities
 */

const DEFAULT_TIMEZONE = "Africa/Addis_Ababa";

export interface DateFormatOptions {
  timezone?: string;
  includeTime?: boolean;
  includeSeconds?: boolean;
  format?: "short" | "long" | "relative";
  hour12?: boolean;
}

/**
 * Format a date string or Date object with consistent timezone handling
 */
export const formatDateTime = (
  dateInput: string | Date | null | undefined,
  options: DateFormatOptions = {},
): string => {
  // Handle null, undefined, empty string, or invalid values
  if (
    !dateInput ||
    dateInput === "" ||
    dateInput === "null" ||
    dateInput === "undefined"
  ) {
    return "Never";
  }

  const {
    timezone = DEFAULT_TIMEZONE,
    includeTime = true,
    includeSeconds = false,
    format = "short",
    hour12 = true,
  } = options;

  try {
    let date: Date;

    if (typeof dateInput === "string") {
      // Handle various string formats that might cause issues
      if (
        dateInput.trim() === "" ||
        dateInput === "0" ||
        dateInput === "null"
      ) {
        return "Never";
      }
      date = new Date(dateInput);
    } else if (dateInput instanceof Date) {
      date = dateInput;
    } else {
      console.warn("Unexpected date input type:", typeof dateInput, dateInput);
      return "Invalid Date";
    }

    // Check if date is valid
    if (isNaN(date.getTime()) || date.getTime() === 0) {
      console.warn("Invalid date provided to formatDateTime:", dateInput);
      return "Never";
    }

    // Handle relative formatting
    if (format === "relative") {
      return formatRelativeTime(date);
    }

    // Create format options
    const formatOptions: Intl.DateTimeFormatOptions = {
      timeZone: timezone,
    };

    if (format === "long") {
      formatOptions.weekday = "long";
      formatOptions.year = "numeric";
      formatOptions.month = "long";
      formatOptions.day = "numeric";
    } else {
      formatOptions.weekday = "short";
      formatOptions.year = "numeric";
      formatOptions.month = "short";
      formatOptions.day = "numeric";
    }

    if (includeTime) {
      formatOptions.hour = "2-digit";
      formatOptions.minute = "2-digit";
      formatOptions.hour12 = hour12;

      if (includeSeconds) {
        formatOptions.second = "2-digit";
      }
    }

    return date.toLocaleString("en-US", formatOptions);
  } catch (error) {
    console.error("Error formatting date:", error, "Input:", dateInput);
    return "Invalid Date";
  }
};

/**
 * Format date only (no time)
 */
export const formatDate = (
  dateInput: string | Date | null | undefined,
  options: Omit<DateFormatOptions, "includeTime"> = {},
): string => {
  return formatDateTime(dateInput, { ...options, includeTime: false });
};

/**
 * Format time only (no date)
 */
export const formatTime = (
  dateInput: string | Date | null | undefined,
  options: Pick<
    DateFormatOptions,
    "timezone" | "includeSeconds" | "hour12"
  > = {},
): string => {
  if (!dateInput) return "Never";

  const {
    timezone = DEFAULT_TIMEZONE,
    includeSeconds = false,
    hour12 = true,
  } = options;

  try {
    const date =
      typeof dateInput === "string" ? new Date(dateInput) : dateInput;

    if (isNaN(date.getTime())) {
      return "Invalid Time";
    }

    const formatOptions: Intl.DateTimeFormatOptions = {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12,
    };

    if (includeSeconds) {
      formatOptions.second = "2-digit";
    }

    return date.toLocaleTimeString("en-US", formatOptions);
  } catch (error) {
    console.error("Error formatting time:", error, "Input:", dateInput);
    return "Invalid Time";
  }
};

/**
 * Format relative time (e.g., "2 hours ago", "3 days ago")
 */
export const formatRelativeTime = (
  dateInput: string | Date | null | undefined,
): string => {
  if (!dateInput) return "Never";

  try {
    const date =
      typeof dateInput === "string" ? new Date(dateInput) : dateInput;

    if (isNaN(date.getTime())) {
      console.warn("Invalid date provided to formatRelativeTime:", dateInput);
      return "Unknown time";
    }

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();

    // Handle negative times (future dates)
    if (diffMs < 0) {
      return "In the future";
    }

    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffWeeks = Math.floor(diffDays / 7);
    const diffMonths = Math.floor(diffDays / 30);
    const diffYears = Math.floor(diffDays / 365);

    if (diffMinutes < 1) {
      const diffSeconds = Math.floor(diffMs / 1000);
      if (diffSeconds < 30) {
        return "Just now";
      } else {
        return "Less than a minute ago";
      }
    } else if (diffMinutes < 60) {
      return `${diffMinutes} minute${diffMinutes !== 1 ? "s" : ""} ago`;
    } else if (diffHours < 24) {
      return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
    } else if (diffDays < 7) {
      return `${diffDays} day${diffDays !== 1 ? "s" : ""} ago`;
    } else if (diffWeeks < 4) {
      return `${diffWeeks} week${diffWeeks !== 1 ? "s" : ""} ago`;
    } else if (diffMonths < 12) {
      return `${diffMonths} month${diffMonths !== 1 ? "s" : ""} ago`;
    } else {
      return `${diffYears} year${diffYears !== 1 ? "s" : ""} ago`;
    }
  } catch (error) {
    console.error(
      "Error formatting relative time:",
      error,
      "Input:",
      dateInput,
    );
    return "Invalid Date";
  }
};

/**
 * Format relative time in short format (e.g., "2h ago", "3d ago")
 */
export const formatRelativeTimeShort = (
  dateInput: string | Date | null | undefined,
): string => {
  // Handle null, undefined, or empty values
  if (
    !dateInput ||
    dateInput === "" ||
    dateInput === "null" ||
    dateInput === "undefined"
  ) {
    return "No date";
  }

  try {
    // Handle various input types
    let date: Date;

    if (typeof dateInput === "string") {
      // Try parsing the string
      date = new Date(dateInput);
    } else if (dateInput instanceof Date) {
      date = dateInput;
    } else {
      console.warn("Unexpected date input type:", typeof dateInput, dateInput);
      return "Invalid type";
    }

    // Check if the parsed date is valid
    if (isNaN(date.getTime())) {
      console.warn(
        "Invalid date provided to formatRelativeTimeShort:",
        dateInput,
      );
      return "Invalid date";
    }

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();

    // Handle negative times (future dates)
    if (diffMs < 0) {
      return "Future";
    }

    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffMinutes < 1) {
      const diffSeconds = Math.floor(diffMs / 1000);
      if (diffSeconds < 30) {
        return "Now";
      } else {
        return "<1m ago";
      }
    } else if (diffMinutes < 60) {
      return `${diffMinutes}m ago`;
    } else if (diffHours < 24) {
      return `${diffHours}h ago`;
    } else if (diffDays < 30) {
      return `${diffDays}d ago`;
    } else {
      return ">30d ago";
    }
  } catch (error) {
    console.error(
      "Error formatting short relative time:",
      error,
      "Input:",
      dateInput,
      "Type:",
      typeof dateInput,
    );
    return "Error";
  }
};

/**
 * Format date for admin tables and lists
 */
export const formatAdminDate = (
  dateInput: string | Date | null | undefined,
): string => {
  return formatDateTime(dateInput, {
    format: "short",
    includeTime: true,
    hour12: true,
  });
};

/**
 * Format date for activity logs
 */
export const formatActivityDate = (
  dateInput: string | Date | null | undefined,
): string => {
  return formatDateTime(dateInput, {
    format: "short",
    includeTime: true,
    includeSeconds: true,
    hour12: false,
  });
};

/**
 * Check if a date is today
 */
export const isToday = (
  dateInput: string | Date | null | undefined,
): boolean => {
  if (!dateInput) return false;

  try {
    const date =
      typeof dateInput === "string" ? new Date(dateInput) : dateInput;
    const today = new Date();

    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  } catch {
    return false;
  }
};

/**
 * Get current time in Ethiopian timezone
 */
export const getCurrentEthiopianTime = (): Date => {
  return new Date();
};

/**
 * Format current time for header display
 */
export const formatHeaderTime = (): string => {
  const now = new Date();
  return formatDateTime(now, {
    format: "short",
    includeTime: true,
    hour12: true,
  });
};
