// Sala dentro da própria página, para a demonstração e os testes.
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)))

export class MemoryStore {
  constructor() { this.tree = {}; this.subs = new Set() }
  write(path, val) {
    const keys = path.split('/')
    let o = this.tree
    for (const k of keys.slice(0, -1)) o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}
    const k = keys[keys.length - 1]
    if (val == null) delete o[k]
    else o[k] = clone(val)
  }
  read(path) { return path.split('/').reduce((o, k) => (o == null ? undefined : o[k]), this.tree) }
  emit() { for (const f of [...this.subs]) f() }
  client(uid, now = () => Date.now()) {
    let seq = 0
    return {
      uid, now,
      async exists(code) { return !!this.read(code + '/meta') },
      room: (code) => ({
        code, uid, now,
        sub: (cb) => {
          const f = () => cb(clone(this.read(code)) || {})
          this.subs.add(f)
          f()
          return () => this.subs.delete(f)
        },
        update: async (map) => { for (const p of Object.keys(map)) this.write(code + '/' + p, map[p]); this.emit() },
        push: async (path, val) => { const id = uid + '-' + Date.now() + '-' + seq++; this.write(`${code}/${path}/${id}`, val); this.emit(); return id },
        tx: async (path, fn) => { const r = fn(clone(this.read(code + '/' + path)) ?? null); if (r !== undefined) { this.write(code + '/' + path, r); this.emit() } },
        presence: (path) => { this.write(code + '/' + path, true); this.emit(); return () => {} },
      }),
    }
  }
}
