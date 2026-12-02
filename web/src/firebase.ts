import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getDatabase } from 'firebase/database';

const env = import.meta.env;

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
});

export const auth = getAuth(app);
export const db = getDatabase(app);
export const googleProvider = new GoogleAuthProvider();

export const config = {
  giphyKey: (env.VITE_GIPHY_API_KEY as string) || '',
  uploadUrl: (env.VITE_UPLOAD_URL as string) || 'https://catbox.moe/user/api.php',
  maxUploadMb: Number(env.VITE_MAX_UPLOAD_MB) || 200,
  downloadUrl: (env.VITE_APP_DOWNLOAD_URL as string) || '',
  turnUrl: (env.VITE_TURN_URL as string) || '',
  turnUser: (env.VITE_TURN_USERNAME as string) || '',
  turnPass: (env.VITE_TURN_CREDENTIAL as string) || '',
};
