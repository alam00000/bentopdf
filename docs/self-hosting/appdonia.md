# Deploy with Appdonia

[Appdonia](https://appdonia.com) deploys open-source apps on your own server. It runs the official BentoPDF Docker image for you.

## One-Click Deploy

[![Deploy on Appdonia](https://appdonia.com/images/badges/deploy-on-appdonia.svg)](https://appdonia.com/self-host/bentopdf)

## Manual Deployment

### Step 1: Open the BentoPDF Page

Go to [appdonia.com/self-host/bentopdf](https://appdonia.com/self-host/bentopdf) and click deploy.

### Step 2: Choose a Server

Pick one of your servers, or connect a new one.

### Step 3: Choose an Address

Use a free Appdonia address, or your own domain. For your own domain, add an A record that points to the server's IP.

### Step 4: Deploy

Click "Deploy" and wait until the app is active.

## Office File Conversion

Word, Excel and PowerPoint conversion needs `SharedArrayBuffer`. The official image already sends the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers. Open BentoPDF over HTTPS so the browser treats it as a secure context.

To verify, open DevTools Console and run `console.log(window.crossOriginIsolated)`. It should return `true`.
