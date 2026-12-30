// vendor/lib.js の元。npm run build:vendor で再生成する
export { initializeApp } from 'firebase/app';
export { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
export { getDatabase, ref, onValue, set, update, remove, get, runTransaction, serverTimestamp, push, onDisconnect, connectDatabaseEmulator } from 'firebase/database';
import QRCode from 'qrcode';
export const qrToDataURL = (text, opts) => QRCode.toDataURL(text, opts);
