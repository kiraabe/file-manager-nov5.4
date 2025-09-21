#!/bin/bash

echo "📦 Preparing deployment package..."

# Build the application
echo "🔨 Building application..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ Build failed! Fix errors before deploying."
    exit 1
fi

echo "✅ Build completed successfully!"

# Verify build output
echo "📁 Verifying build output..."
if [ ! -d "dist/spa" ]; then
    echo "❌ Frontend build not found at dist/spa"
    exit 1
fi

if [ ! -f "dist/server/node-build.mjs" ]; then
    echo "❌ Server build not found at dist/server/node-build.mjs"
    exit 1
fi

echo "✅ Build output verified!"

# Check deployment files
echo "📋 Checking deployment configuration files..."

DEPLOYMENT_FILES=(
    "Dockerfile"
    "fly.toml"
    "render.yaml"
    "railway.json"
    "vercel.json"
    "netlify.toml"
    "package.json"
)

for file in "${DEPLOYMENT_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "✅ $file"
    else
        echo "❌ $file missing"
    fi
done

# Test health endpoints locally
echo "🏥 Testing application health..."
npm start &
SERVER_PID=$!

# Wait for server to start
sleep 3

# Test health endpoint
HEALTH_CHECK=$(curl -s http://localhost:3000/api/health 2>/dev/null || echo "failed")
if [[ $HEALTH_CHECK == *"healthy"* ]]; then
    echo "✅ Health check passed"
else
    echo "❌ Health check failed: $HEALTH_CHECK"
fi

# Test ping endpoint
PING_CHECK=$(curl -s http://localhost:3000/api/ping 2>/dev/null || echo "failed")
if [[ $PING_CHECK == *"FileVault API is running"* ]]; then
    echo "✅ API ping successful"
else
    echo "❌ API ping failed: $PING_CHECK"
fi

# Stop test server
kill $SERVER_PID 2>/dev/null

echo ""
echo "🎉 Deployment package ready!"
echo ""
echo "📋 Next steps:"
echo "1. Commit all changes to your repository"
echo "2. Choose a deployment platform:"
echo "   - Fly.io: flyctl deploy"
echo "   - Render: Connect repo on render.com"
echo "   - Railway: Connect repo on railway.app"
echo "   - Vercel: vercel --prod"
echo "   - Netlify: netlify deploy --prod"
echo ""
echo "📖 See MANUAL_DEPLOYMENT.md for detailed instructions"
