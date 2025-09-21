# 🚀 Execute These Commands to Deploy to Fly.io

## Step 1: Build Application
```bash
npm run build
```

## Step 2: Install Fly.io CLI (if not installed)
```bash
curl -L https://fly.io/install.sh | sh
export PATH="$HOME/.fly/bin:$PATH"
```

## Step 3: Authenticate
```bash
flyctl auth login
```

## Step 4: Create App and Volume
```bash
# Create app (replace 'filevault-app' with your preferred name)
flyctl apps create filevault-app

# Create persistent volume for database and uploads
flyctl volumes create data_volume --region iad --size 1
```

## Step 5: Set Environment Variables
```bash
flyctl secrets set NODE_ENV=production
```

## Step 6: Deploy
```bash
flyctl deploy
```

## Step 7: Verify Deployment
```bash
# Check status
flyctl status

# View logs
flyctl logs

# Open in browser
flyctl open

# Or run verification script
bash scripts/verify-deployment.sh filevault-app
```

## 🎯 Alternative Deployment (if above fails)
```bash
# Build locally and deploy
npm run build
flyctl deploy --local-only
```

## 📊 Expected Output After Deployment

### Health Check Response:
```json
{
  "status": "healthy",
  "database": "connected",
  "testUsers": {
    "admin": true,
    "alice": true
  },
  "credentials": {
    "admin": "admin@example.com / admin123",
    "user": "alice@example.com / alice123"
  }
}
```

### App URLs:
- **Homepage**: `https://filevault-app.fly.dev`
- **Admin**: `https://filevault-app.fly.dev/admin-login`
- **Login**: `https://filevault-app.fly.dev/login`
- **Health**: `https://filevault-app.fly.dev/api/health`

## 🔧 Post-Deployment Management

### Monitor Application:
```bash
flyctl logs --follow
flyctl status --all
```

### Scale Resources:
```bash
flyctl scale memory 1024
flyctl scale count 2
```

### Manage Volumes:
```bash
flyctl volumes list
flyctl volumes extend data_volume --size 5
```

### Database Access:
```bash
flyctl ssh console
# Inside container:
ls -la /data/
```

## 🆘 If Deployment Fails

### Check Build Issues:
```bash
npm run build
# Fix any TypeScript/build errors

flyctl deploy --local-only
```

### Check Volume Issues:
```bash
flyctl volumes list
# Ensure data_volume exists and is in same region
```

### Check Logs:
```bash
flyctl logs
# Look for database connection or startup errors
```

### Reset and Retry:
```bash
flyctl apps destroy filevault-app
# Then start from Step 4 again
```
