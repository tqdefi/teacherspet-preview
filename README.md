# teacherspet.app Static Website

Self-contained static site for **Teacher's Pet** (`teacherspet.app`), built directly from Luna's LOCKED v2 spec (`docs/website-teacherspet-app-ux.md`).

## Deployable Output Folder

`website/` is **directly deployable** to GitHub Pages (with `CNAME`, folder-routed pages, `404.html`, and self-contained `assets/`).

### Routes
- `/` (`website/index.html`)
- `/mailmojis/` (`website/mailmojis/index.html`)
- `/loop/` (`website/loop/index.html`)
- `/roadmap/` (`website/roadmap/index.html`)
- `/privacy/` (`website/privacy/index.html`)
- `/404.html` (`website/404.html`)
- `/CNAME` (`teacherspet.app`)

## Syncing the 104-Subject Explorer

The interactive 104-subject explorer on `/mailmojis/` is sourced directly from the Expo app's canonical catalog (`src/features/mailmoji/catalog/subjects.ts`):

```bash
node scripts/sync-website-subjects.mjs
```

This regenerates `website/assets/subjects-data.js`.

## Early Access

Early Access has not opened. The homepage and the Early Access dialogs on every page show a message linking to hello@teacherspet.app. The website does not collect, save, or send signups. Connecting a signup service later requires replacing these messages and updating the privacy page.

## Local Preview

```bash
python3 -m http.server 8080 --directory website
```

Then open `http://localhost:8080/`.
