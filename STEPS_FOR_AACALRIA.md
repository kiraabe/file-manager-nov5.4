# Steps to Deploy to aacalria.fly.dev

## 🎯 Goal: Change URL from the long one to https://aacalria.fly.dev

### Prerequisites:
- Make sure you're logged in: `flyctl auth login`
- Make sure app builds: `npm run build`

### Step 1: Create New App
```bash
flyctl apps create aacalria
```

**If you get "name already taken" error, try:**
```bash
flyctl apps create aacalria-admin
```

### Step 2: Update fly.toml
Edit the first line of `fly.toml` to match your app name:
```toml
app = "aacalria"
```
(or `app = "aacalria-admin"` if you used the alternative)

### Step 3: Create Data Volume
```bash
# Replace "aacalria" with your actual app name if different
flyctl volumes create data_volume --region iad --size 1 --app aacalria
```

### Step 4: Set Environment
```bash
flyctl secrets set NODE_ENV=production --app aacalria
```

### Step 5: Deploy
```bash
flyctl deploy --app aacalria
```

### Step 6: Test
Visit: https://aacalria.fly.dev/login

## ✅ Expected Result:
Your app will be available at the clean URL instead of the long one!

## 🗑️ Optional: Remove Old App
Once the new URL is working, you can remove the old one:
```bash
flyctl apps destroy dc4320e9acb144cdba90ce87202beda6-81bacc1b173846e9b029be635
```

## 🆘 If Something Goes Wrong:
1. Check logs: `flyctl logs --app aacalria`
2. Check status: `flyctl status --app aacalria`
3. Your old app is still working as backup!
