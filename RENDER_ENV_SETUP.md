# Render Environment Variables Setup

## Required Environment Variables

Set these environment variables in your Render.com dashboard:

### Core Application
```
NODE_ENV=production
```

### Database (PostgreSQL)
```
DATABASE_URL=postgresql://username:password@host:port/database?sslmode=require
```
*Note: If using Render's managed PostgreSQL, this will be auto-configured*

### Email Service (Optional - choose one)
```
# Option 1: SendGrid
SENDGRID_API_KEY=SG.your-sendgrid-api-key

# Option 2: Gmail SMTP
GMAIL_USER=your-email@gmail.com
GMAIL_APP_PASSWORD=your-app-password

# Option 3: Custom SMTP
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASS=your-smtp-password
```

### reCAPTCHA (Optional but recommended)
```
RECAPTCHA_SITE_KEY=your-recaptcha-site-key
RECAPTCHA_SECRET_KEY=your-recaptcha-secret-key
```

### File Storage (Optional - AWS S3)
```
AWS_ACCESS_KEY_ID=your-aws-access-key
AWS_SECRET_ACCESS_KEY=your-aws-secret-key
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-bucket-name
```

### Redis (Optional - for caching)
```
REDIS_URL=redis://username:password@host:port
```

## Render Service Configuration

### Build & Start Commands
```yaml
Build Command: npm install && npm run build
Start Command: npm start
```

### Health Check
```
Health Check Path: /api/ping
```

## Testing the Deployment

After deployment, verify:

1. **Basic Health**: `https://your-app.onrender.com/api/ping`
2. **Enhanced Health**: `https://your-app.onrender.com/api/health`
3. **Demo Endpoint**: `https://your-app.onrender.com/api/demo`

## Common Issues & Solutions

### Port Binding
- Render automatically sets the PORT environment variable
- App is configured to bind to `0.0.0.0:$PORT`

### Database Connection
- Ensure DATABASE_URL includes SSL mode: `?sslmode=require`
- Use Render's managed PostgreSQL for best compatibility

### File Uploads
- App creates necessary directories on startup
- Upload directory: `./uploads` (relative to project root)
- Database file: `./file_manager.db` (if using SQLite fallback)

### Email Service
- App works without email service (console fallback)
- For production, configure at least one email provider
- SendGrid is recommended for reliable delivery

## Security Notes

- Never commit environment variables to Git
- Use Render's environment variable interface
- Rotate keys regularly
- Enable SSL/TLS for database connections
