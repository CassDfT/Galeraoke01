import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously, connectAuthEmulator } from 'firebase/auth'
import { getDatabase, ref, onValue, update, push, get, set, runTransaction, onDisconnect, connectDatabaseEmulator } from 'firebase/database'

export async function connectFirebase(config, emulator) {
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getDatabase(app)
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectDatabaseEmulator(db, '127.0.0.1', 9000)
  }
  await auth.authStateReady()
  const user = auth.currentUser || (await signInAnonymously(auth)).user
  let offset = 0
  onValue(ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0 })
  const now = () => Date.now() + offset
  const uid = user.uid
  const base = (code) => 'rooms/' + code
  return {
    uid, now,
    async exists(code) { return (await get(ref(db, base(code) + '/meta'))).exists() },
    room: (code) => ({
      code, uid, now,
      sub: (cb) => onValue(ref(db, base(code)), (s) => cb(s.val() || {})),
      update: (map) => update(ref(db, base(code)), map),
      push: async (path, val) => { const r = push(ref(db, base(code) + '/' + path)); await set(r, val); return r.key },
      tx: (path, fn) => runTransaction(ref(db, base(code) + '/' + path), fn),
      // marca o caminho como true enquanto conectado e false ao cair
      presence: (path) => onValue(ref(db, '.info/connected'), async (s) => {
        if (!s.val()) return
        const r = ref(db, base(code) + '/' + path)
        await onDisconnect(r).set(false)
        await set(r, true)
      }),
    }),
  }
}
