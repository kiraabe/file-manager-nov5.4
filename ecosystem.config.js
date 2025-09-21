// PM2 Ecosystem Configuration for PostgreSQL File Manager

module.exports = {
  apps: [
    {
      // Main application
      name: 'postgresql-file-manager',
      script: 'server/index.js',
      instances: process.env.PM2_INSTANCES || 'max',
      exec_mode: 'cluster',
      
      // Environment variables
      env: {
        NODE_ENV: 'development',
        PORT: 5000,
        LOG_LEVEL: 'debug'
      },
      
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
        LOG_LEVEL: 'warn',
        CLUSTER_MODE: 'true'
      },
      
      env_staging: {
        NODE_ENV: 'staging',
        PORT: 3000,
        LOG_LEVEL: 'info'
      },
      
      // Performance settings
      max_memory_restart: process.env.PM2_MAX_MEMORY_RESTART || '1000M',
      node_args: '--max-old-space-size=1024',
      
      // Logging
      log_file: './logs/pm2-combined.log',
      out_file: './logs/pm2-out.log',
      error_file: './logs/pm2-error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      time: true,
      
      // Auto-restart settings
      autorestart: true,
      watch: false, // Disable in production
      max_restarts: 10,
      min_uptime: '10s',
      restart_delay: 4000,
      
      // Health monitoring
      health_check_http: {
        port: process.env.PORT || 3000,
        path: '/health',
        interval: 30000,
        timeout: 5000,
        max_retries: 3
      },
      
      // Advanced settings
      listen_timeout: 8000,
      kill_timeout: 5000,
      wait_ready: true,
      
      // Source map support for better error traces
      source_map_support: true,
      
      // Instance variables
      instance_var: 'INSTANCE_ID',
      
      // Post deploy hooks
      post_update: ['npm install', 'npm run build'],
      
      // Graceful shutdown
      shutdown_with_message: true
    },
    
    // Background job processor (if needed)
    {
      name: 'file-processor',
      script: 'server/workers/fileProcessor.js',
      instances: 1,
      exec_mode: 'fork',
      
      env: {
        NODE_ENV: 'development',
        WORKER_TYPE: 'file_processor'
      },
      
      env_production: {
        NODE_ENV: 'production',
        WORKER_TYPE: 'file_processor'
      },
      
      max_memory_restart: '512M',
      autorestart: true,
      watch: false,
      
      log_file: './logs/worker-combined.log',
      out_file: './logs/worker-out.log',
      error_file: './logs/worker-error.log',
      
      // Cron restart to prevent memory leaks
      cron_restart: '0 4 * * *', // Restart daily at 4 AM
      
      // Don't start in development by default
      env_development: {
        NODE_ENV: 'development',
        WORKER_TYPE: 'file_processor',
        autostart: false
      }
    },
    
    // Cleanup service
    {
      name: 'cleanup-service',
      script: 'server/services/cleanupService.js',
      instances: 1,
      exec_mode: 'fork',
      
      env: {
        NODE_ENV: 'development',
        SERVICE_TYPE: 'cleanup'
      },
      
      env_production: {
        NODE_ENV: 'production',
        SERVICE_TYPE: 'cleanup'
      },
      
      max_memory_restart: '256M',
      autorestart: true,
      watch: false,
      
      log_file: './logs/cleanup-combined.log',
      out_file: './logs/cleanup-out.log',
      error_file: './logs/cleanup-error.log',
      
      // Run cleanup every 6 hours
      cron_restart: '0 */6 * * *',
      
      // Don't start in development
      env_development: {
        autostart: false
      }
    }
  ],
  
  // Deployment configuration
  deploy: {
    production: {
      user: 'filemanager',
      host: ['production-server.com'],
      ref: 'origin/main',
      repo: 'git@github.com:username/postgresql-file-manager.git',
      path: '/opt/postgresql-file-manager',
      
      // Pre-deploy commands
      'pre-deploy-local': 'echo "Starting deployment to production"',
      
      // Post-deploy commands
      'post-deploy': [
        'npm install --production',
        'npm run build',
        'pm2 reload ecosystem.config.js --env production',
        'pm2 save'
      ].join(' && '),
      
      // Environment variables for deployment
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      }
    },
    
    staging: {
      user: 'filemanager',
      host: ['staging-server.com'],
      ref: 'origin/develop',
      repo: 'git@github.com:username/postgresql-file-manager.git',
      path: '/opt/postgresql-file-manager-staging',
      
      'post-deploy': [
        'npm install',
        'npm run build',
        'pm2 reload ecosystem.config.js --env staging',
        'pm2 save'
      ].join(' && '),
      
      env: {
        NODE_ENV: 'staging',
        PORT: 3000
      }
    }
  }
};
