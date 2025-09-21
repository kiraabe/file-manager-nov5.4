# Environment Setup Guide

## 🔧 Environment Configuration

I've created a comprehensive `.env` file for your Addis Ababa City Admin Landholding Registration System. Here's what you need to know:

## 📁 Files Created

1. **`.env`** - Complete environment configuration with all variables
2. **`.env.example`** - Template file for documentation
3. **`ENVIRONMENT_SETUP.md`** - This guide

## 🚀 Quick Start

1. **Copy the .env file**: The `.env` file is ready to use for development
2. **Update secrets**: Change all security-related values for production
3. **Configure reCAPTCHA**: Get real keys from Google reCAPTCHA
4. **Set up email**: Configure SMTP settings if needed

## 🔑 Important Security Settings

### Required Changes for Production:

```bash
# Generate strong JWT secret (32+ characters)
JWT_SECRET=your-super-secure-jwt-secret-key-here

# Generate strong session secret
SESSION_SECRET=your-secure-session-secret-key

# Get real reCAPTCHA keys from https://www.google.com/recaptcha/admin
RECAPTCHA_SITE_KEY=your-real-site-key
RECAPTCHA_SECRET_KEY=your-real-secret-key
```

## 🌐 reCAPTCHA Setup

1. Go to [Google reCAPTCHA Admin](https://www.google.com/recaptcha/admin)
2. Create a new site
3. Choose reCAPTCHA v2 "I'm not a robot"
4. Add your domains (localhost for dev, your domain for production)
5. Copy the Site Key and Secret Key to your `.env` file

## 📧 Email Configuration (Optional)

If you want to enable email notifications:

```bash
EMAIL_ENABLED=true
EMAIL_SMTP_HOST=smtp.gmail.com
EMAIL_SMTP_PORT=587
EMAIL_SMTP_USER=your-email@gmail.com
EMAIL_SMTP_PASS=your-app-password  # Use App Password for Gmail
```

## 🗂️ Environment Variables Summary

### Core Settings
- `NODE_ENV`: Environment (development/production)
- `PORT`: Server port (8080 for dev, auto-set by Render)
- `JWT_SECRET`: Token signing secret
- `DB_STORAGE`: Database file path

### Frontend Settings
- `VITE_RECAPTCHA_SITE_KEY`: Public reCAPTCHA key for client
- `VITE_API_URL`: API endpoint for frontend

### Security
- `MAX_LOGIN_ATTEMPTS`: Failed login limit (5)
- `LOCKOUT_DURATION`: Account lockout time (300 seconds)
- `PASSWORD_MIN_LENGTH`: Minimum password length (8)

### File Uploads
- `UPLOAD_MAX_SIZE`: Max file size (10MB)
- `UPLOAD_ALLOWED_TYPES`: Allowed file extensions
- `UPLOAD_PATH`: Upload directory (./uploads)

## 🚀 Deployment Environment Variables

### For Render.com:
Set these in the Render dashboard:

```
NODE_ENV=production
JWT_SECRET=your-production-jwt-secret
RECAPTCHA_SITE_KEY=your-production-site-key
RECAPTCHA_SECRET_KEY=your-production-secret-key
```

### For Development:
The `.env` file is configured for local development with test values.

## 🔒 Security Best Practices

1. **Never commit secrets** to version control
2. **Use strong random secrets** in production
3. **Rotate secrets regularly**
4. **Use environment-specific configurations**
5. **Enable email notifications** for security alerts

## 🧪 Test Credentials

Default admin account (change after first login):
- **Email**: `admin@example.com`
- **Password**: `admin123`

Test user account:
- **Email**: `alice@example.com`  
- **Password**: `alice123`

## 📝 Development Notes

- The reCAPTCHA keys in the `.env` file are Google's test keys
- Test keys work for localhost but show warning messages
- Email is disabled by default in development
- SQLite database is used by default (./file_manager.db)

## 🔧 Using DevServerControl (Recommended)

Instead of editing the `.env` file directly, you can use the DevServerControl tool to set environment variables:

```bash
DevServerControl.set_env_variable(['JWT_SECRET', 'your-secret-here'])
DevServerControl.set_env_variable(['RECAPTCHA_SITE_KEY', 'your-key-here'])
```

This is especially recommended for secrets and production deployments.
