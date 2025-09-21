# Render.com Deployment Guide for FileVault

This guide provides step-by-step instructions to deploy your FileVault application to Render.com.

## Tech Stack
- **Backend**: Node.js + Express + SQLite + Sequelize ORM
- **Frontend**: React + Vite + TypeScript + TailwindCSS
- **Database**: SQLite (file-based with persistent disk)

## Pre-Deployment Checklist

### 1. Ensure All Files Are Present
Make sure these configuration files exist in your project:
- ✅ `render.yaml` - Render service configuration
- ✅ `Dockerfile` - Container configuration
- ✅ `.dockerignore` - Build optimization
- ✅ `scripts/start-production.js` - Production startup script

### 2. Environment Variables
The following environment variables are automatically configured:
- `NODE_ENV=production`
- `PORT` (provided by Render)

## Deployment Steps

### Step 1: Prepare Your Repository
1. Commit all changes to your Git repository:
   ```bash
   git add .
   git commit -m "Prepare for Render.com deployment"
   git push origin main
   ```

### Step 2: Create Render.com Account
1. Go to [render.com](https://render.com)
2. Sign up or log in with your GitHub account
3. Connect your GitHub repository

### Step 3: Create New Web Service
1. Click "New +" in the Render dashboard
2. Select "Web Service"
3. Connect your repository containing the FileVault code
4. Configure the service:

#### Basic Settings:
- **Name**: `filevault-app` (or your preferred name)
- **Environment**: `Node`
- **Region**: Choose closest to your users
- **Branch**: `main` (or your deployment branch)

#### Build & Deploy Settings:
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`

#### Advanced Settings:
- **Plan**: Start with "Starter" ($7/month) or "Hobby" (free with limitations)
- **Node Version**: Will use Node.js 22 from Dockerfile

### Step 4: Configure Persistent Disk (IMPORTANT)
1. In the service settings, go to "Disks"
2. Add a new disk:
   - **Name**: `data`
   - **Mount Path**: `/opt/render/project/src`
   - **Size**: 1GB minimum (can be increased later)
3. This disk will store your SQLite database and uploaded files

### Step 5: Deploy
1. Click "Create Web Service"
2. Render will automatically start building and deploying your application
3. Monitor the build logs for any issues

## Post-Deployment Configuration

### Step 1: Verify Deployment
1. Once deployed, visit your Render URL: `https://your-app-name.onrender.com`
2. Check the health endpoint: `https://your-app-name.onrender.com/api/health`
3. You should see a JSON response with database status

### Step 2: Access Admin Panel
1. Go to: `https://your-app-name.onrender.com/admin-login`
2. Use default admin credentials:
   - **Email**: `admin@example.com`
   - **Password**: `admin123`

### Step 3: Update CORS Configuration (if needed)
If you have a custom domain, update the CORS configuration in `server/index.ts`:
```javascript
origin: process.env.NODE_ENV === 'production' 
  ? [
      'https://your-custom-domain.com',
      'https://filevault-app.onrender.com'
    ] 
  : ['http://localhost:8080', 'http://localhost:3000']
```

## Troubleshooting Common Issues

### Issue 1: Build Fails with "Cannot find module"
**Solution**: Ensure all dependencies are in `package.json` dependencies (not devDependencies) for production builds.

### Issue 2: Database Connection Errors
**Solution**: 
1. Verify the persistent disk is properly mounted at `/opt/render/project/src`
2. Check logs for database initialization messages
3. The database will be created automatically on first run

### Issue 3: File Upload Issues
**Solution**: 
1. Ensure the uploads directory has proper permissions
2. Verify the disk has sufficient space
3. Check the upload middleware configuration

### Issue 4: CORS Errors
**Solution**: 
1. Update the CORS configuration in `server/index.ts` to include your Render domain
2. Redeploy the application

### Issue 5: Application Not Starting
**Solution**:
1. Check the build logs for TypeScript or build errors
2. Verify the start command is correctly configured
3. Ensure Node.js 22 compatibility

## Monitoring and Maintenance

### Health Checks
- Render automatically performs health checks on `/`
- Custom health endpoint available at `/api/health`
- Monitor application logs in the Render dashboard

### Database Backups
- Enable the backup feature in the admin panel
- Configure cloud storage (S3) for automated backups
- Regular manual exports through the admin interface

### Scaling
- Start with the Starter plan ($7/month)
- Upgrade to higher plans as usage grows
- Monitor disk usage for the database and uploads

## Security Considerations

### 1. Change Default Passwords
After deployment, immediately:
1. Log in to the admin panel
2. Change the default admin password
3. Create additional admin users if needed
4. Delete or disable test users

### 2. Environment Variables
If you need additional environment variables:
1. Go to your service settings in Render
2. Add environment variables in the "Environment" section
3. Redeploy if necessary

### 3. SSL/HTTPS
- Render provides free SSL certificates automatically
- All traffic is encrypted by default
- No additional configuration needed

## Custom Domain Setup

1. In your Render service settings, go to "Custom Domains"
2. Add your domain name
3. Update your DNS provider with the provided CNAME record
4. Update CORS configuration to include your custom domain

## Cost Optimization

### Free Tier Limitations:
- Application sleeps after 15 minutes of inactivity
- 750 hours/month free (roughly 1 month for one service)
- Limited to 512MB RAM

### Paid Plans:
- **Starter ($7/month)**: No sleep, 512MB RAM
- **Standard ($25/month)**: 1GB RAM, better performance
- **Pro ($85/month)**: 2GB RAM, high availability

## Support

If you encounter issues:
1. Check the Render documentation: [render.com/docs](https://render.com/docs)
2. Review application logs in the Render dashboard
3. Verify all configuration files are correctly set up
4. Contact Render support for platform-specific issues

## Success Indicators

Your deployment is successful when:
- ✅ Build completes without errors
- ✅ Application starts and responds to health checks
- ✅ Database initializes with test users
- ✅ Admin panel is accessible
- ✅ File upload/download functionality works
- ✅ Authentication system functions properly

---

**Note**: This configuration is optimized for a single-server deployment with SQLite. For high-traffic applications, consider migrating to PostgreSQL and implementing a multi-service architecture.
