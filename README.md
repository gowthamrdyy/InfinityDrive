# InfinityDrive

InfinityDrive brings your connected Google Drive accounts into one workspace. Browse each drive, search across them, compare storage use, and move selected files between accounts.

## What you can do

- Browse a combined file view or open a specific connected drive.
- Search file names and indexed file contents across connected drives.
- Filter by folders, images, and documents; sort by name, recent activity, or size.
- Review recent and shared items, storage totals, and account connection status.
- Select eligible files, choose a destination, and review a move before it starts.
- Load more results as needed and reconnect accounts whose access has expired.

Files owned by another account and folders are not selectable for moves. Open folders to select files inside them.

### How a move works

InfinityDrive copies each selected file to the destination account, then permanently deletes the source file. The review screen explains this before you confirm. If the copy fails, the source stays in place. If the copy succeeds but deleting the source fails, a copy may remain in both drives. Check both drives before retrying a failed move. A successful move does not increase the combined storage limit; each account keeps its own Google storage quota.

Google Drive's `files.delete` API permanently deletes owned files rather than moving them to Trash. See the [Google Drive API reference](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/delete).

## Set up the app

### 1. Configure Google OAuth

In a Google Cloud project:

1. Enable the Google Drive API and configure the OAuth consent screen.
2. Create a **Web application** OAuth client.
3. Add these authorized redirect URIs for local development:
   - `http://localhost:3000/api/auth/callback/google`
   - `http://localhost:3000/api/accounts/link`
4. Add your production domain with the same two callback paths before deploying.

InfinityDrive requests Google sign-in details and the Drive scope so it can list and move files. Google may require OAuth verification for a public release.

### 2. Configure Firestore

Create a Firebase project, enable Firestore, and create a named database called `infinitydrive`. Create a service account with access to that database. The app stores account records and encrypted refresh tokens there.

### 3. Add environment settings

Copy `.env.example` to `.env.local` and fill in the values. Keep `.env.local` private and never commit it.

Generate a 32-byte encryption key with:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Put the resulting 64-character hexadecimal string in `ENCRYPTION_KEY`. Preserve the key after deployment; changing it makes previously saved linked-account tokens unreadable.

### 4. Install and run

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the primary Google account. From the dashboard, choose **Link Google Drive** to connect additional accounts.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `AUTH_URL` | App origin, such as `http://localhost:3000` |
| `AUTH_SECRET` | Secret used by Auth.js to encrypt sessions |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `FIREBASE_PROJECT_ID` | Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Firebase service account email |
| `FIREBASE_PRIVATE_KEY` | Firebase service account private key; preserve newlines or use `\n` escapes |
| `ENCRYPTION_KEY` | 64-character hexadecimal key for linked-account refresh tokens |

`NEXTAUTH_SECRET` is also accepted as a compatibility fallback for `AUTH_SECRET`.

## Verify changes

```sh
npx tsc --noEmit
npm run lint
npm run build
```

## Stack

- Next.js App Router, React, and TypeScript
- Auth.js with Google OAuth
- Google Drive API
- Firebase Admin and Firestore
- Tailwind CSS and SWR
