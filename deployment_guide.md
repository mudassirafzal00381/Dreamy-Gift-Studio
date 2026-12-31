# How the website goes live

The website runs on Hostinger as a Node.js app. It takes the code from the `main` branch of the GitHub repository.
**Every push to `main` puts the new version online by itself.** There is nothing to upload by hand.

## First time

1. In hPanel: **Websites > Add website > Node.js web app > Connect with GitHub**, and choose this repository.
2. Use these settings:

| Setting | Value |
|---|---|
| Framework / application type | Other |
| Branch | `main` |
| Node.js version | 22 |
| Root directory | `/` (or empty) |
| Build command | empty |
| Output directory | empty |
| Entry file | `server.js` |

3. Press **Deploy**. No environment variables are needed.

## The address of the website

It is written in `index.html`, `robots.txt` and `sitemap.xml`. When the domain changes, change it in all three.
Also change the Site URL and the `/admin/` redirect URL in Supabase, see `database_setup.md`.

## After a push

- Hostinger shows each version under **Deployments**. If a new version has a problem, go back to an older one there.
- If the website does not open, look at **Runtime Logs**.
- A new top-level file or folder is private until it is added to `PUBLIC_FILES` or `PUBLIC_FOLDERS` in `server.js`.

## On your own computer

`node server.js`, then open http://localhost:8000
