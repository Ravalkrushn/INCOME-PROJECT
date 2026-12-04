# Moneta local finance manager

## Run locally

```powershell
npm install
npm run dev
```

Create a local account from the login screen. To verify the production build:

```powershell
npm run build
```

## Local-first data

Financial records are stored in IndexedDB in the current browser and site origin. They do not sync between browsers or devices. Export a JSON backup regularly from **Settings → Backup & restore**; restoring a backup replaces the current financial records after confirmation.

Passwords are hashed locally with PBKDF2 and are not included in backups. This is a private, single-browser account experience—not server-grade authentication. Use **Forgot password?** on the sign-in screen to set a new password for an existing account in the current browser and site; this preserves financial records but cannot recover data missing from that browser. Anyone with access to the device and browser can reset this local password. Browser storage loss is permanent without a backup.

Reports can be exported as CSV. **Print / PDF** opens the browser print dialog; choose **Save as PDF**.

## Accounting notes

- Currency values are stored as integer paise and formatted as Indian Rupees.
- Cash and Google Pay balances are independent.
- Transfers, savings allocations, loans, and repayments adjust wallets without being counted as ordinary income or expenses.
- Editing or deleting transactions reverses their prior wallet effect before applying the updated result.
- Savings are counted only when intentionally allocated to a goal.
