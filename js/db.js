// データベースの薄いラッパー。本番はFirebase、?fake=host:port のときはテスト用サーバーを使う。
import { firebaseConfig } from './config.js?v=my9nmrxl';

const params = new URLSearchParams(location.search);
const fakeHost = params.get('fake');

let impl;

export async function initDB() {
  if (impl) return impl;
  if (fakeHost) {
    const mod = await import('./fakedb.js?v=my9nmrxl');
    impl = await mod.connect(fakeHost);
    return impl;
  }
  if (!firebaseConfig || !firebaseConfig.apiKey || firebaseConfig.apiKey.startsWith('YOUR')) {
    throw new Error('js/config.js に firebaseConfig が設定されていません');
  }
  const L = await import('../vendor/lib.js');
  const app = L.initializeApp(firebaseConfig);
  const auth = L.getAuth(app);
  const db = L.getDatabase(app);
  const uid = await new Promise((resolve, reject) => {
    const off = L.onAuthStateChanged(auth, (u) => {
      if (u) { off(); resolve(u.uid); }
    });
    L.signInAnonymously(auth).catch(reject);
  });
  let offset = 0;
  L.onValue(L.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  // ルート（''）は child('') にならないよう ref(db) にする（本番SDKは空のパスを受け付けない）
  const r = (p) => (p ? L.ref(db, p) : L.ref(db));
  impl = {
    uid,
    TS: L.serverTimestamp(),
    now: () => Date.now() + offset,
    sub(path, cb) { return L.onValue(r(path), (s) => cb(s.val()), (e) => console.warn('read denied', path, e.message)); },
    async get(path) { return (await L.get(r(path))).val(); },
    set: (path, v) => L.set(r(path), v),
    update: (path, obj) => L.update(r(path), obj),
    remove: (path) => L.remove(r(path)),
    key: () => L.push(r('_keys')).key,
    // 値が無いときだけ書き込む。成功したら true
    async setIfAbsent(path, v) {
      const res = await L.runTransaction(r(path), (cur) => (cur === null ? v : undefined), { applyLocally: false });
      return res.committed;
    },
    // 画面を開いている間だけ値を置く。通信が切れたらサーバーが自動で消す（古い lib.js が残っている端末では何もしない）
    online(path, get) {
      if (!L.onDisconnect) return () => {};
      const put = () => L.set(r(path), get()).catch(() => {});
      L.onValue(r('.info/connected'), (s) => { if (s.val()) L.onDisconnect(r(path)).remove().then(put, () => {}); });
      return put;
    },
    onConnected(cb) { return L.onValue(r('.info/connected'), (s) => cb(!!s.val())); },
  };
  return impl;
}

export function db() { return impl; }
