# INCOME-PROJECT

A local-first personal finance manager built with React, TypeScript, Vite, Tailwind CSS, and Dexie.js.

## Features

- Track income, expenses, wallets, transfers, budgets, savings, and loans.
- Review financial activity with dashboards, reports, and charts.
- Back up and restore financial records using JSON.
- Store data locally in the browser with IndexedDB; no backend is required.

## Getting started

```powershell
npm install
npm run dev
```

Create an account in the app to get started. To create a production build:

```powershell
npm run build
```

For Vercel deployments, `vercel.json` sends direct requests for client-side routes such as `/dashboard` to the app entry point, so refreshing or opening those URLs does not return a platform 404.

See [APP_GUIDE.md](./APP_GUIDE.md) for storage, recovery, and accounting details.
