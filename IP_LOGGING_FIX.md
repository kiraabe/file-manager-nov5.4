# IP Address Logging Fix and Diagnostics Guide

## Overview

The application now has comprehensive IP address resolution and logging for all user activities, including logins. The system properly handles various proxy configurations and deployment platforms.

## Current Status

### IP Resolution Behavior

**Development Environment (localhost)**

- IPs will show as `127.0.0.1` or `::1` (IPv6 localhost)
- This is **expected and correct** behavior
- Real IPs will only appear when deployed to a server

**Production Environment (Deployed)**

- Real client IP addresses should be captured
- Requires proper proxy configuration (see below)
- Supports multiple platforms: Fly.io, Vercel, Netlify, Cloudflare, AWS, Heroku, etc.

## How It Works

### IP Detection Priority (in order)

1. **Fly.io**: `fly-client-ip` header
2. **Cloudflare**: `cf-connecting-ip` header
3. **Vercel**: `x-vercel-forwarded-for`, `x-vercel-ip` headers
4. **AWS/ELB**: `x-amzn-trace-id` header
5. **Standard Proxy**: `x-forwarded-for` header
6. **Nginx**: `x-real-ip` header
7. **Apache**: `x-client-ip` header
8. **RFC 7239**: `forwarded` header
9. **Socket Connection**: Direct socket remote address (last resort)

### Logging Integration

All login activities are logged with:

- Real client IP address
- Source of IP detection (which header/method)
- User agent information
- Geolocation data (when available)
- Risk assessment based on IP and behavior patterns
- Device fingerprinting

## Diagnosing IP Logging Issues

### For Development

1. **Check local IP logging** - Should show `127.0.0.1`:

   ```
   POST /api/auth/login
   Expected: ip_address = "127.0.0.1"
   ```

2. **Test IP detection endpoint** (development only):

   ```
   GET /api/debug/ip-diagnostics
   ```

   Returns detailed information about:
   - Detected IP and source
   - All proxy headers present
   - Socket information
   - Recommendations

3. **Test login IP logging** (development only):
   ```
   GET /api/debug/test-login-ip-logging
   ```
   Shows what would be logged during login

### For Production

1. **Access admin diagnostics** (requires admin login):

   ```
   GET /api/admin/ip-diagnostics
   ```

2. **Check recent logins in admin dashboard**:
   - Navigate to: Admin Dashboard → Enhanced Security History
   - Look at "IP Address" column
   - Should show real public IPs, not private IPs like `192.168.x.x` or `10.x.x.x`

## Configuration by Platform

### Fly.io (Current Platform)

Fly.io automatically sets the `fly-client-ip` header. The app should automatically detect it.

**Verify it's working:**

1. Deploy the app to Fly.io
2. Access the login page from different locations
3. Check admin dashboard logs
4. IPs should show real public addresses, not `127.0.0.1`

**If not working:**

```bash
# Check if Fly.io proxy headers are being forwarded
fly ssh console
# Inside console:
curl http://localhost:8080/api/debug/ip-diagnostics
```

### Vercel

Add to `vercel.json`:

```json
{
  "functions": {
    "api/**/*.ts": {
      "maxDuration": 60
    }
  }
}
```

The app will automatically use `x-vercel-forwarded-for` header.

### Netlify

Add to `netlify.toml`:

```toml
[[redirects]]
  from = "/api/*"
  to = "/.netlify/functions/api/:splat"
  status = 200
```

The app will detect IP from Netlify's headers.

### Cloudflare

Cloudflare automatically adds `cf-connecting-ip` header.

**Verify:**

```
Header: cf-connecting-ip
Value: <real client IP>
```

### AWS/ELB

Configure load balancer to forward headers:

```
X-Forwarded-For
X-Forwarded-Proto
X-Forwarded-Port
```

The app will parse `x-forwarded-for` automatically.

### Standard Nginx/Apache

Configure your reverse proxy:

**Nginx:**

```nginx
location / {
  proxy_pass http://backend;
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

**Apache:**

```apache
ProxyPreserveHost On
ProxyPass / http://backend/
ProxyPassReverse / http://backend/
RequestHeader set X-Forwarded-For "%{REMOTE_ADDR}s"
RequestHeader set X-Client-IP "%{REMOTE_ADDR}s"
```

## Understanding Login Activity Logs

### What Gets Logged

When a user logs in, the system logs:

```json
{
  "event_type": "successful_login",
  "email": "admin@example.com",
  "ip_address": "203.0.113.42",
  "ip_source": "fly-client-ip",
  "user_agent": "Mozilla/5.0...",
  "geolocation": {
    "country": "US",
    "city": "New York",
    "timezone": "America/New_York"
  },
  "timestamp": "2025-01-15 10:30:45.123"
}
```

### Why You See `127.0.0.1` in Development

In your development environment:

1. You're running the app locally on `localhost`
2. There's no reverse proxy forwarding real IP headers
3. The connection comes directly from your machine
4. This is completely normal and expected

### When to See Real IPs

Real IPs appear when:

1. ✅ App is deployed to a server/platform
2. ✅ Accessed from a browser on a different machine
3. ✅ The deployment platform forwards proxy headers correctly
4. ✅ The app is running in production mode (`NODE_ENV=production`)

## Troubleshooting

### IPs Still Show `127.0.0.1` in Production

**Check 1: Verify deployment environment**

```bash
fly ssh console
# Check NODE_ENV
printenv NODE_ENV
# Should output: production
```

**Check 2: Verify proxy headers are forwarded**

```bash
fly ssh console
# Access diagnostics
curl http://localhost:8080/api/debug/ip-diagnostics
# Look for proxy headers in response
```

**Check 3: Check if Fly.io proxy is enabled**

```bash
fly status
# Look for proxy/load balancer info
```

### IPs Show Private Addresses (192.168.x.x, 10.x.x.x)

**Cause**: Proxy is forwarding internal network IPs

**Solution**:

- Verify the proxy/load balancer is configured correctly
- Check that the proxy is passing the real client IP, not its own
- For Fly.io, ensure `fly-client-ip` is being used

### Different IPs for Same User

**Normal behavior**:

- Different devices = different IPs
- Same device on different networks = different IPs
- Mobile users switching between WiFi/cellular = different IPs

**Risk indicator**:

- Many IPs from same user in short time = potential account compromise
- IPs from different countries rapidly = suspicious activity

## Testing the Fix

### 1. Local Development Test

```bash
# Start dev server
npm run dev

# In another terminal, test IP detection
curl http://localhost:8080/api/debug/test-login-ip-logging

# Expected output includes:
# - "ip_address": "127.0.0.1"
# - "ip_source": "socket.remoteAddress"
# - "isRealIP": false (expected in dev)
```

### 2. Production Test

```bash
# After deploying to Fly.io
fly open /admin

# Login to admin dashboard
# Navigate to: Enhanced Security History
# Check the IP Address column
# Should show your real public IP, not 127.0.0.1

# Or access admin diagnostics:
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://your-app.fly.dev/api/admin/ip-diagnostics
```

### 3. Cross-Device Test

1. Deploy app
2. Access from different devices:
   - Laptop
   - Mobile phone
   - Different network/VPN
3. Each should show different real IPs
4. Check logs to verify IPs match

## API Endpoints

### Development Endpoints (localhost only)

**IP Diagnostics (detailed)**

```
GET /api/debug/ip-diagnostics
Returns: Complete IP resolution info with recommendations
```

**Test Login IP Logging**

```
GET /api/debug/test-login-ip-logging
Returns: Simulated login log entry with IP info
```

**Simple IP Detection**

```
GET /api/debug/ip
Returns: Basic IP detection result
```

### Production Endpoints (Admin only)

**Admin IP Diagnostics**

```
GET /api/admin/ip-diagnostics
Auth: Admin JWT token required
Returns: IP diagnostics for current request
```

## Enhanced Security Features

The improved IP logging also enables:

### 1. **Anomaly Detection**

- Detects unusual login locations
- Flags rapid IP changes
- Identifies suspicious patterns

### 2. **Geographic Analysis**

- Logs login locations (city, country)
- Timezone information
- Time-zone based unusual activity detection

### 3. **Device Fingerprinting**

- Tracks user agents (browser, OS)
- Combines with IP for better security
- Detects spoofed browsers

### 4. **Risk Assessment**

- Calculates risk score for each login
- Flags high-risk activities
- Auto-blocks suspicious patterns

## Database Changes

The system logs IPs to the `security_events` table with fields:

- `ip_address` (VARCHAR)
- `user_agent` (TEXT)
- `country` (VARCHAR)
- `city` (VARCHAR)
- `timezone` (VARCHAR)
- `risk_score` (INTEGER)
- `is_suspicious` (BOOLEAN)

## Next Steps

1. **Deploy the updated code** to Fly.io
2. **Test login from different devices/networks**
3. **Verify IPs in admin dashboard**
4. **Monitor for suspicious activities**
5. **Use IP blocking features** if needed

## Support

For issues with IP logging:

1. Check the diagnostics endpoints
2. Review proxy configuration
3. Verify environment variables (`NODE_ENV=production`)
4. Check deployment platform logs
5. Contact support with diagnostics output
