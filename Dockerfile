# PostgreSQL File Management System - Production Dockerfile
# Multi-stage build for optimized production image

# Build stage
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Install build dependencies
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    libc6-compat \
    vips-dev \
    jpeg-dev \
    png-dev \
    webp-dev \
    git

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for build)
RUN npm ci --include=dev

# Copy source code
COPY . .

# Remove unnecessary files
RUN rm -rf .git \
    && rm -f .env \
    && rm -f .env.example

# Production stage
FROM node:18-alpine AS production

# Install runtime dependencies
RUN apk add --no-cache \
    postgresql-client \
    curl \
    tini \
    vips \
    jpeg \
    png \
    webp \
    && addgroup -g 1001 -S nodejs \
    && adduser -S nodejs -u 1001

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install only production dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy built application from builder stage
COPY --from=builder --chown=nodejs:nodejs /app .

# Create necessary directories with proper permissions
RUN mkdir -p uploads uploads/temp uploads/thumbnails backups logs \
    && chown -R nodejs:nodejs uploads backups logs \
    && chmod 755 uploads uploads/temp uploads/thumbnails backups logs

# Install PM2 globally for process management
RUN npm install -g pm2

# Create PM2 ecosystem file
COPY --chown=nodejs:nodejs ecosystem.config.js .

# Health check script
COPY --chown=nodejs:nodejs scripts/health-check.sh /usr/local/bin/health-check.sh
RUN chmod +x /usr/local/bin/health-check.sh

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 3000

# Add health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD /usr/local/bin/health-check.sh

# Use tini as entrypoint for proper signal handling
ENTRYPOINT ["/sbin/tini", "--"]

# Start application with PM2
CMD ["pm2-runtime", "start", "ecosystem.config.js", "--env", "production"]

# Development stage
FROM node:18-alpine AS development

# Install development dependencies
RUN apk add --no-cache \
    postgresql-client \
    curl \
    git \
    python3 \
    make \
    g++ \
    vips-dev \
    && addgroup -g 1001 -S nodejs \
    && adduser -S nodejs -u 1001

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies
RUN npm install

# Create directories
RUN mkdir -p uploads uploads/temp uploads/thumbnails backups logs \
    && chown -R nodejs:nodejs uploads backups logs

# Switch to non-root user
USER nodejs

# Expose port
EXPOSE 5000

# Add health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

# Start in development mode
CMD ["npm", "run", "dev"]
