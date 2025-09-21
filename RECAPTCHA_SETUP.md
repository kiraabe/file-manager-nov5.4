# Google reCAPTCHA Setup Guide

This application uses Google reCAPTCHA v2 to protect login forms from automated attacks and spam.

## Configuration

### Site Key (Already Configured)

The following site key is already configured in the application:

```
6LcyHW4rAAAAAD03vAs02DU3pxBWuzHKO3GafuEF
```

### Secret Key (Required for Production)

To complete the reCAPTCHA setup, you need to configure the secret key:

1. **Get your secret key** from the Google reCAPTCHA Admin Console:

   - Go to https://www.google.com/recaptcha/admin
   - Find your site with the key `6LcyHW4rAAAAAD03vAs02DU3pxBWuzHKO3GafuEF`
   - Copy the **Secret Key**

2. **Set the environment variable**:

   ```bash
   # In your .env file
   RECAPTCHA_SECRET_KEY=your_actual_secret_key_here
   ```

   Or set it directly in your environment:

   ```bash
   export RECAPTCHA_SECRET_KEY=your_actual_secret_key_here
   ```

## Development Mode

In development mode, the application will bypass reCAPTCHA verification if:

- `NODE_ENV=development`
- No `RECAPTCHA_SECRET_KEY` is configured

This allows for testing without needing the actual secret key.

## Implementation Details

### Frontend (Login Forms)

- Real Google reCAPTCHA widget is displayed
- Users must complete the "I'm not a robot" challenge
- Form submission is blocked until reCAPTCHA is verified
- Token is automatically reset on login failures

### Backend (Verification)

- Server verifies the reCAPTCHA token with Google's API
- Invalid tokens result in login failure
- Development mode allows bypass for testing

### Files Modified

- `client/pages/Login.tsx` - Main login form
- `client/pages/AdminLogin.tsx` - Admin login form
- `server/auth.ts` - reCAPTCHA verification logic
- `server/routes/auth.ts` - Authentication endpoint

## Testing

### With Valid Secret Key

1. Configure `RECAPTCHA_SECRET_KEY` in your environment
2. Complete the reCAPTCHA challenge on login
3. Login should work normally

### Development Mode (No Secret Key)

1. Remove or don't set `RECAPTCHA_SECRET_KEY`
2. Set `NODE_ENV=development`
3. reCAPTCHA widget appears but verification is bypassed
4. Login works after completing the visual challenge

## Security Notes

- Never commit the secret key to version control
- Secret key should only be stored in environment variables
- In production, ensure `NODE_ENV=production` to enforce reCAPTCHA verification
- The site key is safe to include in client-side code
