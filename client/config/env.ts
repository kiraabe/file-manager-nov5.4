/**
 * Client-side Environment Configuration
 * Only includes environment variables that are safe for client-side exposure
 */

interface ClientEnvConfig {
  NODE_ENV: string;
  VITE_RECAPTCHA_SITE_KEY?: string;
  VITE_API_URL?: string;
  isDevelopment: boolean;
  isProduction: boolean;
}

export const clientEnv: ClientEnvConfig = {
  NODE_ENV: import.meta.env.MODE || 'development',
  VITE_RECAPTCHA_SITE_KEY: import.meta.env.VITE_RECAPTCHA_SITE_KEY,
  VITE_API_URL: import.meta.env.VITE_API_URL,
  
  get isDevelopment() {
    return this.NODE_ENV === 'development';
  },
  
  get isProduction() {
    return this.NODE_ENV === 'production';
  }
};

export default clientEnv;
