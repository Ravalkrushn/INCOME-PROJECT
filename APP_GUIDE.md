# Moneta local finance manager

## Run locally

```powershell
npm install
npm run dev
```

Configure Firebase as described below, then create an account from the login screen. To verify the production build:

```powershell
npm run build
```

## Local-first data

Financial records are stored in IndexedDB in the current browser and site origin. They do not sync between browsers or devices. Export a JSON backup regularly from **Settings → Backup & restore**; restoring a backup replaces the current financial records after confirmation.

Moneta requests persistent browser storage to reduce automatic eviction where the browser supports it. A browser may deny the request, and it cannot prevent the user from clearing site data, uninstalling the browser, or losing the device. Check the storage status and keep regular backups in **Settings → Backup & restore**.

## Firebase Authentication setup

Login credentials are managed by Firebase Authentication. Moneta does not use MongoDB or Firestore, and financial records are not sent to Firebase.

1. In Firebase Console, add a **Web app** to your project.
2. In **Authentication → Sign-in method**, enable **Email/Password**.
3. In **Authentication → Settings → Authorized domains**, add the host used by the app.
4. Copy `.env.example` to `.env.local` and fill in the web app's API key, auth domain, project ID, and app ID from **Project settings → General → Your apps**.
5. Restart the development server and rebuild/redeploy the app.

Do not add a service-account key or database password to the frontend. The Firebase web config is intended for client apps; protect the project by configuring Firebase Authentication and authorized domains.

Legacy local accounts are migrated to Firebase when the same email and password successfully sign in. The old local password hash is then removed; financial records remain in the current browser. Password reset sends a Firebase email link and does not restore records missing from that browser. Browser storage loss is permanent without a backup.

Reports can be exported as CSV. **Print / PDF** opens the browser print dialog; choose **Save as PDF**.

## Accounting notes

- Currency values are stored as integer paise and formatted as Indian Rupees.
- Cash and Google Pay balances are independent.
- Transfers, savings allocations, loans, and repayments adjust wallets without being counted as ordinary income or expenses.
- Editing or deleting transactions reverses their prior wallet effect before applying the updated result.
- Savings are counted only when intentionally allocated to a goal.
