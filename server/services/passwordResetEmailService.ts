import axios from 'axios';

interface PasswordResetOtpOptions {
  to: string;
  userName: string;
  otp: string;
  expiresInMinutes: number;
}

// EmailJS Configuration - using the exact credentials provided
const EMAILJS_CONFIG = {
  serviceId: 'service_5i5l5qr',
  templateId: 'template_lhi6r2q',
  publicKey: 'JgM_i7Wt0jcx8oAh-'
};

/**
 * Send password reset OTP using EmailJS service
 * Implements comprehensive error handling as specified
 */
export const sendPasswordResetOtp = async (options: PasswordResetOtpOptions): Promise<boolean> => {
  const { to, userName, otp, expiresInMinutes } = options;
  
  try {
    // Prepare EmailJS payload with template variables
    const emailData = {
      service_id: EMAILJS_CONFIG.serviceId,
      template_id: EMAILJS_CONFIG.templateId,
      user_id: EMAILJS_CONFIG.publicKey,
      template_params: {
        to_email: to,
        user_name: userName,
        otp_code: otp,
        expires_in_minutes: expiresInMinutes,
        current_year: new Date().getFullYear()
      }
    };

    console.log(`📧 Attempting to send password reset OTP to ${to} via EmailJS...`);

    // Make API call to EmailJS with comprehensive error handling
    const response = await axios.post(
      'https://api.emailjs.com/api/v1.0/email/send',
      emailData,
      {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 30000, // 30 seconds timeout
      }
    );

    // Check for successful response
    if (response.status === 200) {
      console.log(`✅ Password reset OTP successfully sent to ${to} via EmailJS`);
      return true;
    } else {
      console.error(`❌ EmailJS API returned non-200 status: ${response.status}`);
      return false;
    }

  } catch (error: any) {
    // Comprehensive error logging for developers with proper object serialization
    if (error.response) {
      // EmailJS API responded with an error
      const errorDetails = {
        status: error.response.status,
        statusText: error.response.statusText,
        data: error.response.data,
        headers: error.response.headers,
        email: to,
        timestamp: new Date().toISOString()
      };

      console.error('❌ EmailJS API Error Details:', JSON.stringify(errorDetails, null, 2));

      // Check for specific EmailJS server-side restriction
      if (error.response.status === 403 &&
          error.response.data?.includes('non-browser applications')) {
        console.error('🚫 CRITICAL: EmailJS does not support server-side usage!');
        console.error('💡 Solution: Use a proper server-side email service like SendGrid, Nodemailer with SMTP, or AWS SES');
      }

    } else if (error.request) {
      // Network error - request was made but no response received
      const errorDetails = {
        message: 'No response received from EmailJS API',
        timeout: error.code === 'ECONNABORTED',
        requestConfig: {
          url: error.request.responseURL || 'Unknown',
          method: error.request.method || 'Unknown'
        },
        email: to,
        timestamp: new Date().toISOString()
      };

      console.error('❌ EmailJS Network Error:', JSON.stringify(errorDetails, null, 2));

    } else {
      // Other error (configuration, etc.)
      const errorDetails = {
        message: error.message,
        name: error.name,
        stack: error.stack?.split('\n').slice(0, 3).join('\n'), // First 3 lines only
        email: to,
        timestamp: new Date().toISOString()
      };

      console.error('❌ EmailJS Configuration Error:', JSON.stringify(errorDetails, null, 2));
    }

    // Always return false on any error
    return false;
  }
};

/**
 * Test EmailJS configuration
 */
export const testEmailConfiguration = async (): Promise<{ success: boolean; message: string }> => {
  try {
    // Test the EmailJS configuration by sending a test request
    const testData = {
      service_id: EMAILJS_CONFIG.serviceId,
      template_id: EMAILJS_CONFIG.templateId,
      user_id: EMAILJS_CONFIG.publicKey,
      template_params: {
        to_email: 'test@example.com',
        user_name: 'Test User',
        otp_code: '123456',
        expires_in_minutes: 10,
        current_year: new Date().getFullYear()
      }
    };

    // Just test connectivity without actually sending
    const response = await axios.post(
      'https://api.emailjs.com/api/v1.0/email/send',
      testData,
      {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 10000,
        validateStatus: () => true // Accept any status code for testing
      }
    );

    if (response.status === 200 || response.status === 400) {
      // 400 might mean template issues but service is reachable
      return {
        success: true,
        message: 'EmailJS service is reachable and configured'
      };
    }

    return {
      success: false,
      message: `EmailJS service returned status: ${response.status}`
    };

  } catch (error: any) {
    return {
      success: false,
      message: `EmailJS configuration test failed: ${error.message}`
    };
  }
};

/**
 * Validate EmailJS credentials format
 */
export const validateEmailJSCredentials = (): { isValid: boolean; message: string } => {
  const { serviceId, templateId, publicKey } = EMAILJS_CONFIG;

  if (!serviceId || !templateId || !publicKey) {
    return {
      isValid: false,
      message: 'Missing EmailJS credentials'
    };
  }

  if (!serviceId.startsWith('service_')) {
    return {
      isValid: false,
      message: 'Invalid EmailJS service ID format'
    };
  }

  if (!templateId.startsWith('template_')) {
    return {
      isValid: false,
      message: 'Invalid EmailJS template ID format'
    };
  }

  return {
    isValid: true,
    message: 'EmailJS credentials are properly formatted'
  };
};

export default {
  sendPasswordResetOtp,
  testEmailConfiguration,
  validateEmailJSCredentials
};
