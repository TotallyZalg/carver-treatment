# Deploying Carver Treatment

## 1. GitHub
Create an empty **public** repo named `carver-treatment`, then run this inside the folder:

    git init
    git add .
    git status        # .env must NOT be in the list
    git commit -m "First version"
    git branch -M main
    git remote add origin https://github.com/YOUR-GITHUB-USERNAME/carver-treatment.git
    git push -u origin main

## 2. Render (backend)
New > Web Service > pick the repo.

- Build Command: `npm install`
- Start Command: `npm start`
- Instance type: Free
- Environment variables: `MONGODB_URI`, `ADMIN_KEY`, `FRONTEND_ORIGIN`
  (only `https://yourname.github.io`, lowercase, no repo name, no `/` at the end)

In MongoDB Atlas > Network Access, Render must be allowed to connect (`0.0.0.0/0` works).

## 3. GitHub Pages (frontend)
1. Put your Render address in `docs/config.js`, then commit and push.
2. Repo Settings > Pages > Deploy from a branch > `main`, folder `/docs`.

Site: `https://YOUR-GITHUB-USERNAME.github.io/carver-treatment/`
Admin: add `admin.html` to that address.

This is a demo, so use made-up patient details.
