/**
 * Internationalization support for login error messages
 * Supports multiple languages with fallback to English
 */

export type SupportedLocale = 'en' | 'am' | 'or' | 'ti';

export interface LoginErrorMessages {
  // Invalid Credentials
  invalidCredentials: {
    title: string;
    message: string;
    preserveEmailMessage: string;
    forgotPasswordLabel: string;
    securityTips: {
      title: string;
      checkEmail: string;
      checkCapsLock: string;
      useShowPassword: string;
      contactSupport: string;
    };
  };

  // Account Lockout
  accountLockout: {
    title: string;
    titleUnlocked: string;
    message: string;
    unlockedMessage: string;
    timeRemaining: string;
    securityInfo: {
      title: string;
      failedAttempts: string;
      lockoutDuration: string;
      whyLocked: {
        title: string;
        reasons: string[];
      };
      prevention: {
        title: string;
        tips: string[];
      };
    };
    support: {
      title: string;
      emergencyNotice: string;
      hours: string;
    };
    actions: {
      tryAgain: string;
      contactSupport: string;
    };
  };

  // Maintenance Mode
  maintenanceMode: {
    title: string;
    scheduledMessage: string;
    emergencyMessage: string;
    securityMessage: string;
    estimatedCompletion: string;
    affectedServices: string;
    support: {
      title: string;
      email: string;
      phone: string;
      statusPage: string;
    };
    updates: {
      title: string;
      lastUpdated: string;
      viewUpdates: string;
    };
    actions: {
      checkStatus: string;
      contactSupport: string;
      close: string;
    };
    notice: {
      title: string;
      message: string;
    };
    maintenanceTypes: {
      scheduled: string;
      emergency: string;
      security: string;
    };
  };

  // Connection Timeout
  connectionTimeout: {
    title: string;
    message: string;
    retryAttempts: string;
    maxRetriesReached: string;
    attemptsRemaining: string;
    troubleshooting: {
      title: string;
      checkConnection: {
        title: string;
        description: string;
      };
      checkFirewall: {
        title: string;
        description: string;
      };
      checkProxy: {
        title: string;
        description: string;
      };
      contactSupport: {
        title: string;
        description: string;
      };
    };
    connectionStatus: {
      checking: string;
      online: string;
      offline: string;
    };
    networkInfo: {
      title: string;
      connectionType: string;
      speed: string;
      latency: string;
    };
    actions: {
      retry: string;
      retrying: string;
      retryIn: string;
      dismiss: string;
      contactSupport: string;
    };
  };

  // Rate Limiting
  rateLimiting: {
    title: string;
    message: string;
    retryAfter: string;
    windowInfo: string;
    actions: {
      waitAndRetry: string;
      contactSupport: string;
    };
  };

  // Validation Errors
  validation: {
    emailRequired: string;
    emailInvalid: string;
    emailTooLong: string;
    passwordRequired: string;
    passwordTooShort: string;
    passwordTooLong: string;
    recaptchaRequired: string;
    suspiciousInput: string;
  };

  // General
  general: {
    loading: string;
    error: string;
    success: string;
    warning: string;
    info: string;
    dismiss: string;
    retry: string;
    cancel: string;
    confirm: string;
    close: string;
    help: string;
    support: string;
    email: string;
    phone: string;
    password: string;
    showPassword: string;
    hidePassword: string;
    rememberMe: string;
    forgotPassword: string;
    login: string;
    contactSupport: string;
  };

  // Time formatting
  time: {
    seconds: string;
    minutes: string;
    hours: string;
    days: string;
    justNow: string;
    in: string;
    ago: string;
    remaining: string;
  };

  // Accessibility
  accessibility: {
    loginError: string;
    retryProgress: string;
    lockoutProgress: string;
    maintenanceDialog: string;
    errorDismissed: string;
    showPasswordToggle: string;
    hidePasswordToggle: string;
    emailField: string;
    passwordField: string;
    submitButton: string;
  };
}

// English (default) messages
const englishMessages: LoginErrorMessages = {
  invalidCredentials: {
    title: 'Invalid Credentials',
    message: 'Invalid email or password. Please check your credentials and try again.',
    preserveEmailMessage: 'Email address preserved for convenience',
    forgotPasswordLabel: 'Forgot Password?',
    securityTips: {
      title: 'Security Tips:',
      checkEmail: 'Ensure your email address is correct',
      checkCapsLock: 'Check that Caps Lock is off',
      useShowPassword: 'Use the "Show Password" option to verify your input',
      contactSupport: 'Contact support if you continue having issues',
    },
  },

  accountLockout: {
    title: 'Account Temporarily Locked',
    titleUnlocked: 'Account Unlocked',
    message: 'Account temporarily locked due to multiple failed attempts. Please try again in {duration}.',
    unlockedMessage: 'Your account lockout has expired. You may now attempt to log in again.',
    timeRemaining: 'Time Remaining',
    securityInfo: {
      title: 'Security Information',
      failedAttempts: 'Failed Attempts',
      lockoutDuration: 'Lockout Duration',
      whyLocked: {
        title: 'Why was my account locked?',
        reasons: [
          'Multiple incorrect password attempts trigger automatic security lockout',
          'This prevents unauthorized access to your account',
          'The lockout duration increases with repeated violations',
          'Your account will automatically unlock after the time period expires',
        ],
      },
      prevention: {
        title: 'Prevent future lockouts:',
        tips: [
          'Use the "Forgot Password" option if you\'re unsure of your password',
          'Ensure you\'re using the correct email address',
          'Check that Caps Lock is off when typing your password',
          'Consider using a password manager for secure storage',
        ],
      },
    },
    support: {
      title: 'Need Immediate Help?',
      emergencyNotice: 'Contact support immediately if you need access for critical business operations. Include your employee ID and business justification in your request.',
      hours: 'Support Hours:',
    },
    actions: {
      tryAgain: 'Try Login Again',
      contactSupport: 'Contact Support',
    },
  },

  maintenanceMode: {
    title: 'System Under Maintenance',
    scheduledMessage: 'System is currently undergoing scheduled maintenance. Please try again later.',
    emergencyMessage: 'System is temporarily unavailable due to emergency maintenance. Please try again later.',
    securityMessage: 'System is undergoing security updates. Please try again later.',
    estimatedCompletion: 'Estimated Completion',
    affectedServices: 'Affected Services',
    support: {
      title: 'Need Assistance?',
      email: 'Email Support',
      phone: 'Phone Support',
      statusPage: 'Status Page',
    },
    updates: {
      title: 'Latest Updates',
      lastUpdated: 'Last updated:',
      viewUpdates: 'View Latest Updates',
    },
    actions: {
      checkStatus: 'Check Status',
      contactSupport: 'Contact Support',
      close: 'Close',
    },
    notice: {
      title: 'Important Notice',
      message: 'During maintenance, the login system is completely disabled. Please do not attempt to login until maintenance is complete to avoid potential account lockouts.',
    },
    maintenanceTypes: {
      scheduled: 'Scheduled Maintenance',
      emergency: 'Emergency Maintenance',
      security: 'Security Update',
    },
  },

  connectionTimeout: {
    title: 'Connection Timeout',
    message: 'Connection timed out. Please check your internet connection and try again.',
    retryAttempts: 'Retry Attempts',
    maxRetriesReached: 'Maximum retry attempts reached',
    attemptsRemaining: '{count} attempts remaining',
    troubleshooting: {
      title: 'Troubleshooting Steps',
      checkConnection: {
        title: 'Check Your Internet Connection',
        description: 'Ensure you\'re connected to the internet and try visiting other websites.',
      },
      checkFirewall: {
        title: 'Check Firewall Settings',
        description: 'Ensure your firewall or antivirus isn\'t blocking the connection.',
      },
      checkProxy: {
        title: 'Check Proxy Settings',
        description: 'If you\'re using a proxy, verify the settings are correct.',
      },
      contactSupport: {
        title: 'Contact Support',
        description: 'If the problem persists, contact technical support for assistance.',
      },
    },
    connectionStatus: {
      checking: 'Checking connection...',
      online: 'Internet connection detected',
      offline: 'No internet connection',
    },
    networkInfo: {
      title: 'Network Information',
      connectionType: 'Connection Type:',
      speed: 'Speed:',
      latency: 'Latency:',
    },
    actions: {
      retry: 'Retry Now',
      retrying: 'Retrying...',
      retryIn: 'Retry in {seconds}s',
      dismiss: 'Dismiss',
      contactSupport: 'Contact Support',
    },
  },

  rateLimiting: {
    title: 'Too Many Attempts',
    message: 'Too many login attempts. Please wait {duration} before trying again.',
    retryAfter: 'Retry after:',
    windowInfo: '{attempts} attempts in {window} minutes',
    actions: {
      waitAndRetry: 'Wait and Retry',
      contactSupport: 'Contact Support',
    },
  },

  validation: {
    emailRequired: 'Email is required',
    emailInvalid: 'Invalid email format',
    emailTooLong: 'Email is too long',
    passwordRequired: 'Password is required',
    passwordTooShort: 'Password must be at least 6 characters',
    passwordTooLong: 'Password is too long',
    recaptchaRequired: 'Please complete reCAPTCHA verification',
    suspiciousInput: 'Invalid input detected',
  },

  general: {
    loading: 'Loading...',
    error: 'Error',
    success: 'Success',
    warning: 'Warning',
    info: 'Information',
    dismiss: 'Dismiss',
    retry: 'Retry',
    cancel: 'Cancel',
    confirm: 'Confirm',
    close: 'Close',
    help: 'Help',
    support: 'Support',
    email: 'Email',
    phone: 'Phone',
    password: 'Password',
    showPassword: 'Show Password',
    hidePassword: 'Hide Password',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    login: 'Sign In',
    contactSupport: 'Contact Support',
  },

  time: {
    seconds: 'second(s)',
    minutes: 'minute(s)',
    hours: 'hour(s)',
    days: 'day(s)',
    justNow: 'just now',
    in: 'in',
    ago: 'ago',
    remaining: 'remaining',
  },

  accessibility: {
    loginError: 'Login error notification',
    retryProgress: 'Retry progress: {progress}% complete',
    lockoutProgress: 'Lockout progress: {progress}% complete',
    maintenanceDialog: 'Maintenance notification dialog',
    errorDismissed: 'Error message dismissed',
    showPasswordToggle: 'Toggle password visibility',
    hidePasswordToggle: 'Hide password',
    emailField: 'Email address field',
    passwordField: 'Password field',
    submitButton: 'Submit login form',
  },
};

// Amharic messages
const amharicMessages: LoginErrorMessages = {
  invalidCredentials: {
    title: 'የመግቢያ መረጃ ስህተት',
    message: 'የኢሜል አድራሻ ወይም የይለፍ ቃል ስህተት። እባክዎ መረጃዎትን ይመልከቱ እና እንደገና ይሞክሩ።',
    preserveEmailMessage: 'የኢሜል አድራሻ ለመቻቻል ተጠብቋል',
    forgotPasswordLabel: 'የይለፍ ቃልዎን ረስተዋል?',
    securityTips: {
      title: 'የደህንነት ምክሮች:',
      checkEmail: 'የኢሜል አድራሻዎ ትክክል መሆኑን ያረጋግጡ',
      checkCapsLock: 'Caps Lock ጠፍቷል እንደሆነ ይመልከቱ',
      useShowPassword: '"የይለፍ ቃል አሳይ" አማራጩን ተጠቅመው ማስገቢያዎን ያረጋግጡ',
      contactSupport: 'ችግሩ ከቀጠለ ድጋፍን ያነጋግሩ',
    },
  },

  accountLockout: {
    title: 'መለያ ለጊዜ ተዘግቷል',
    titleUnlocked: 'መለያ ተከፍቷል',
    message: 'በ��ደጋጋሚ የተሳሳቱ ሙከራዎች ምክንያት መለያዎ ለጊዜ ተዘግቷል። እባክዎ በ{duration} ይሞክሩ።',
    unlockedMessage: 'የመለያዎ መዘጋት ጊዜ አልፏል። አሁን እንደገና ለመግባት መሞከር ይችላሉ።',
    timeRemaining: 'የቀረ ጊዜ',
    securityInfo: {
      title: 'የደህንነት መረጃ',
      failedAttempts: 'የተሳሳቱ ሙከራዎች',
      lockoutDuration: 'የመዘጋት ጊዜ',
      whyLocked: {
        title: 'መለያዬ ለምን ተዘጋ?',
        reasons: [
          'ተደጋጋሚ የተሳሳቱ የይለፍ ቃል ሙከራዎች ራስ-ሰር የደህንነት መዘጋትን ያስከትላሉ',
          'ይህ ወደ መለያዎ ያልተፈቀደ መዳረሻን ይከላከላል',
          'የመዘጋት ጊዜ በተደጋጋሚ ጥሰቶች እየጨመረ ይሄዳል',
          'መለያዎ የጊዜ ሰሪዓቱ በሚያልፍበት ጊዜ በራሱ ይከፈታል',
        ],
      },
      prevention: {
        title: 'ወደፊት መዘጋትን ለመከላከል:',
        tips: [
          'የይለፍ ቃልዎን እርግጠኛ ካልሆኑ "የይለፍ ቃል ረስተዋል" አማራጩን ይጠቀሙ',
          'ትክክለኛውን የኢሜል አድራሻ እየተጠቀሙ እንደሆነ ያረጋግጡ',
          'የይለፍ ቃልዎን በሚተይቡበት ጊዜ Caps Lock ጠፍቷል ማለትዎን ይመልከቱ',
          'ለአስተማማኝ ማከማቻ የይለፍ ቃል አስተዳዳሪ መጠቀምን ያስቡ',
        ],
      },
    },
    support: {
      title: 'ፈጣን እገዛ ይፈልጋሉ?',
      emergencyNotice: 'ለወሳኝ የንግድ ስራዎች መዳረሻ ከፈለጉ ወዲያውኑ ድጋፍን ያነጋግሩ። በጥያቄዎ ውስጥ የሰራተኛ መለያዎትን እና የንግድ ምክንያትዎን ያካትቱ።',
      hours: 'የድጋፍ ሰዓቶች:',
    },
    actions: {
      tryAgain: 'እንደገና ለመግባት ሞክር',
      contactSupport: 'ድጋፍን ያነጋግሩ',
    },
  },

  maintenanceMode: {
    title: 'ስርዓቱ በጥገና ላይ ነው',
    scheduledMessage: 'ስርዓቱ አሁን በታቀደ ጥገና ላይ ነው። እባክዎ በኋላ ይሞክሩ።',
    emergencyMessage: 'ስርዓቱ በድንገተኛ ጥገና ምክንያት ለጊዜ አይገኝም። እባክዎ በኋላ ይሞክሩ።',
    securityMessage: 'ስርዓቱ የደህንነት ማሻሻያዎችን እያደረገ ነው። ��ባክዎ በኋላ ይሞክሩ።',
    estimatedCompletion: 'የሚጠበቅ መጠናቀቅ',
    affectedServices: 'የተጠቁ አገልግሎቶች',
    support: {
      title: 'እርዳታ ይ���ልጋሉ?',
      email: 'የኢሜል ድጋፍ',
      phone: 'የስልክ ድጋፍ',
      statusPage: 'የሁኔታ ገጽ',
    },
    updates: {
      title: 'የቅርብ ጊዜ ማሻሻያዎች',
      lastUpdated: 'በመጨረሻ የተዘመነው:',
      viewUpdates: 'የቅርብ ጊዜ ማሻሻያዎችን ይመልከቱ',
    },
    actions: {
      checkStatus: 'ሁኔታ ይመልከቱ',
      contactSupport: 'ድጋፍን ያነጋግሩ',
      close: 'ዝጋ',
    },
    notice: {
      title: 'አስፈላጊ ማስታወሻ',
      message: 'በጥገና ወቅት የመግቢያ ስርዓቱ ሙሉ በሙሉ ተሰናክሏል። ይህችን ማስታወሻ ቅድሚያ በመስጠት ራሳቸውን ጠቅለው ያስተውሉት አልቻሉም። ጋዜጣዊ መለያዎች እንዳይፈጠሩ ጥገናው እስኪጠናቀቅ ድረስ መግባትን አይሞክሩ።',
    },
    maintenanceTypes: {
      scheduled: 'የታቀደ ጥገና',
      emergency: 'የድንገተኛ ጥገና',
      security: 'የደህንነት ማሻሻያ',
    },
  },

  connectionTimeout: {
    title: 'የግንኙነት ጊዜ አልፏል',
    message: 'የግንኙነት ጊዜ አልፏል። እባክዎ የበይነመረብ ግንኙነትዎን ይመልከቱ እና እንደገና ይሞክሩ।',
    retryAttempts: 'የድጋሚ ሙከራዎች',
    maxRetriesReached: 'ከፍተኛ የድጋሚ ሙከራዎች ደረሱ',
    attemptsRemaining: '{count} ሙከራዎች ቀርተዋል',
    troubleshooting: {
      title: 'የመላ ችግር መፍታቻ ደረጃዎች',
      checkConnection: {
        title: 'የበይነመረብ ግንኙነትዎን ይመልከቱ',
        description: 'ከበይነመረብ ጋር መገናኘትዎን ያረጋግጡ እና ሌሎች ድረ-ገጾችን ጎብኝቶ ይሞክሩ።',
      },
      checkFirewall: {
        title: 'የFirewall ቅንብሮችን ይመልከቱ',
        description: 'firewall ወይም antivirus ግንኙነቱን እንዳይከለክል ያረጋግጡ።',
      },
      checkProxy: {
        title: 'የProxy ቅንብሮችን ይመልከቱ',
        description: 'proxy እየተጠቀሙ ከሆነ ቅንብሮቹ ትክክል መሆናቸውን ያረጋግጡ።',
      },
      contactSupport: {
        title: 'ድጋፍን ያነጋግሩ',
        description: 'ችግሩ ከቀጠለ ለእገዛ ቴክኒካል ድጋፍን ያነጋግሩ።',
      },
    },
    connectionStatus: {
      checking: 'ግንኙነት እየተፈተሸ...',
      online: 'የበይነመረብ ግንኙነት ተገኝቷል',
      offline: 'የበይነመረብ ግንኙነት የለም',
    },
    networkInfo: {
      title: 'የአውታረ መረብ መረጃ',
      connectionType: 'የግንኙነት አይነት:',
      speed: 'ፍጥነት:',
      latency: 'መዘግየት:',
    },
    actions: {
      retry: 'አሁን እንደገና ሞክር',
      retrying: 'እየሞከረ...',
      retryIn: 'በ{seconds}ሰ ውስጥ እንደገና ሞክር',
      dismiss: 'አስወግድ',
      contactSupport: 'ድጋፍን ያነጋግሩ',
    },
  },

  rateLimiting: {
    title: 'በጣም ብዙ ሙከራዎች',
    message: 'በጣም ብዙ የመግቢያ ሙከራዎች። እንደገና ከመሞከርዎ በፊት እባክዎ {duration} ይጠብቁ።',
    retryAfter: 'እንደገና ሞክር በኋላ:',
    windowInfo: 'በ{window} ደቂቃዎች ውስጥ {attempts} ሙከራዎች',
    actions: {
      waitAndRetry: 'ይጠብቁ እና እንደገና ይሞክሩ',
      contactSupport: 'ድጋፍን ያነጋግሩ',
    },
  },

  validation: {
    emailRequired: 'ኢሜል ያስፈልጋል',
    emailInvalid: 'ትክክል ያልሆነ የኢሜል ቅርጸት',
    emailTooLong: 'ኢሜል በጣም ረጅም ነ���',
    passwordRequired: 'የይለፍ ቃል ያስፈልጋል',
    passwordTooShort: 'የይለፍ ቃል ቢያንስ 6 ቁምፊዎች መሆን አለበት',
    passwordTooLong: 'የይለፍ ቃል በጣም ረጅም ነው',
    recaptchaRequired: 'እባክዎ የreCAPTCHA ማረጋገጫን ያጠናቅቁ',
    suspiciousInput: 'አጠራጣሪ ግብዓት ተገኝቷል',
  },

  general: {
    loading: 'በመጫን ላይ...',
    error: 'ስህተት',
    success: 'ስኬት',
    warning: 'ማስጠንቀቂያ',
    info: 'መረጃ',
    dismiss: 'አስወግድ',
    retry: 'እንደገና ሞክር',
    cancel: 'ሰርዝ',
    confirm: 'አረጋግጥ',
    close: 'ዝጋ',
    help: 'እርዳታ',
    support: 'ድጋፍ',
    email: 'ኢሜል',
    phone: 'ስልክ',
    password: 'የይለፍ ቃል',
    showPassword: 'የይለፍ ቃል አሳይ',
    hidePassword: 'የይለፍ ቃል ደብቅ',
    rememberMe: 'አስታውሰኝ',
    forgotPassword: 'የይለፍ ቃልዎን ረስተዋል?',
    login: 'ግባ',
    contactSupport: 'ድጋፍን ያነጋግሩ',
  },

  time: {
    seconds: 'ሰከንድ(ዎች)',
    minutes: 'ደቂቃ(ዎች)',
    hours: 'ሰዓት(ዎች)',
    days: 'ቀን(ዎች)',
    justNow: 'አሁን ል��',
    in: 'በ',
    ago: 'በፊት',
    remaining: 'ቀሪ',
  },

  accessibility: {
    loginError: 'የመግቢያ ስህተት ማሳወቂያ',
    retryProgress: 'የድጋሚ ሙከራ እድገት: {progress}% ተጠናቅቋል',
    lockoutProgress: 'የመዘጋት እድገት: {progress}% ተጠናቅቋል',
    maintenanceDialog: 'የጥገና ማሳወቂያ ንግግር',
    errorDismissed: 'የስህተት መልእክት ተወገደ',
    showPasswordToggle: 'የይለፍ ቃል እይታን ቀይር',
    hidePasswordToggle: 'የይለፍ ቃል ደብቅ',
    emailField: 'የኢሜል አድራሻ መስክ',
    passwordField: 'የይለፍ ቃል መስክ',
    submitButton: 'የመግቢያ ቅጽ አስገባ',
  },
};

// Language configuration
export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ['en', 'am', 'or', 'ti'];

export const LOCALE_NAMES: Record<SupportedLocale, string> = {
  en: 'English',
  am: 'አማርኛ',
  or: 'Afaan Oromoo',
  ti: 'ትግርኛ',
};

// Message collections
const MESSAGES: Record<SupportedLocale, LoginErrorMessages> = {
  en: englishMessages,
  am: amharicMessages,
  // Add other language translations here
  or: englishMessages, // Fallback to English for now
  ti: englishMessages, // Fallback to English for now
};

// I18n utility class
export class LoginI18n {
  private locale: SupportedLocale;
  private fallbackLocale: SupportedLocale = 'en';

  constructor(locale: SupportedLocale = 'en') {
    this.locale = this.validateLocale(locale);
  }

  private validateLocale(locale: string): SupportedLocale {
    return SUPPORTED_LOCALES.includes(locale as SupportedLocale) 
      ? locale as SupportedLocale 
      : this.fallbackLocale;
  }

  setLocale(locale: SupportedLocale): void {
    this.locale = this.validateLocale(locale);
  }

  getLocale(): SupportedLocale {
    return this.locale;
  }

  // Get messages with fallback
  getMessages(): LoginErrorMessages {
    return MESSAGES[this.locale] || MESSAGES[this.fallbackLocale];
  }

  // Format message with interpolation
  formatMessage(template: string, values: Record<string, string | number> = {}): string {
    return template.replace(/{(\w+)}/g, (match, key) => {
      return values[key] !== undefined ? String(values[key]) : match;
    });
  }

  // Get localized time format
  formatTime(ms: number): string {
    const messages = this.getMessages();
    const totalSeconds = Math.ceil(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours} ${messages.time.hours} ${minutes} ${messages.time.minutes}`;
    } else if (minutes > 0) {
      return `${minutes} ${messages.time.minutes} ${seconds} ${messages.time.seconds}`;
    } else {
      return `${seconds} ${messages.time.seconds}`;
    }
  }

  // Format relative time
  formatRelativeTime(timestamp: number): string {
    const messages = this.getMessages();
    const now = Date.now();
    const diff = Math.abs(now - timestamp);
    const isFuture = timestamp > now;

    if (diff < 60000) { // Less than 1 minute
      return messages.time.justNow;
    }

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    let timeString: string;
    if (days > 0) {
      timeString = `${days} ${messages.time.days}`;
    } else if (hours > 0) {
      timeString = `${hours} ${messages.time.hours}`;
    } else {
      timeString = `${minutes} ${messages.time.minutes}`;
    }

    return isFuture 
      ? `${messages.time.in} ${timeString}`
      : `${timeString} ${messages.time.ago}`;
  }

  // Get browser locale with fallback
  static getBrowserLocale(): SupportedLocale {
    const browserLocale = navigator.language.split('-')[0];
    return SUPPORTED_LOCALES.includes(browserLocale as SupportedLocale)
      ? browserLocale as SupportedLocale
      : 'en';
  }

  // Get locale direction (for RTL support)
  static getLocaleDirection(locale: SupportedLocale): 'ltr' | 'rtl' {
    // All currently supported locales use LTR
    return 'ltr';
  }
}

// React hook for i18n
export const useLoginI18n = (initialLocale?: SupportedLocale) => {
  const [i18n] = React.useState(() => new LoginI18n(initialLocale || LoginI18n.getBrowserLocale()));
  const [locale, setLocaleState] = React.useState(i18n.getLocale());

  const setLocale = React.useCallback((newLocale: SupportedLocale) => {
    i18n.setLocale(newLocale);
    setLocaleState(newLocale);
  }, [i18n]);

  const messages = React.useMemo(() => i18n.getMessages(), [i18n, locale]);

  const formatMessage = React.useCallback((template: string, values?: Record<string, string | number>) => {
    return i18n.formatMessage(template, values);
  }, [i18n]);

  const formatTime = React.useCallback((ms: number) => {
    return i18n.formatTime(ms);
  }, [i18n]);

  const formatRelativeTime = React.useCallback((timestamp: number) => {
    return i18n.formatRelativeTime(timestamp);
  }, [i18n]);

  return {
    locale,
    setLocale,
    messages,
    formatMessage,
    formatTime,
    formatRelativeTime,
    direction: LoginI18n.getLocaleDirection(locale),
  };
};

// Export default instance
export const defaultI18n = new LoginI18n();
