// Runs AnTT, compiled to WebAssembly, over files that are kept in memory. It is given only what AnTT asks of a system.

const [OK, BADF, EXIST, INVAL, NOENT, NOTDIR, NOTSUP] = [0, 8, 20, 28, 44, 54, 58];
const [FOLDER, FILE] = [3, 4];
class Exit { constructor(code) { this.code = code; } }

/** `files` maps a path without its first slash to bytes. Gives { code, out, err, files, used }: the files as they are afterwards, and the ones that were looked at. */
export function runAntt(module, given, args, env = {}) {
  const files = new Map(given);
  const folders = new Set(['']);
  const addFolders = (path) => { for (let i = path.indexOf('/'); i >= 0; i = path.indexOf('/', i + 1)) folders.add(path.slice(0, i)); };
  for (const path of files.keys()) addFolders(path);
  const [encoder, decoder] = [new TextEncoder(), new TextDecoder()];
  const printed = { 1: [], 2: [] };
  const used = new Set();
  const open = new Map([[0, { stream: true }], [1, { stream: true }], [2, { stream: true }], [3, { path: '' }]]);
  let nextFd = 4;
  let memory;
  const view = () => new DataView(memory.buffer);
  const bytes = (at, len) => new Uint8Array(memory.buffer, at, len);
  const numbers = new Map();
  const numberOf = (path) => { if (!numbers.has(path)) numbers.set(path, BigInt(numbers.size + 1)); return numbers.get(path); };

  /** The path that a call means, or null if it leads out of the root. */
  function pathOf(fd, at, len) {
    const parts = open.get(fd).path.split('/').filter(Boolean);
    for (const part of decoder.decode(bytes(at, len)).split('/')) {
      if (part === '..') { if (!parts.length) return null; parts.pop(); } else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
  }
  const has = (path) => files.has(path) || folders.has(path);
  function stat(path, at) {
    const v = view();
    bytes(at, 64).fill(0);
    v.setBigUint64(at, 1n, true);
    v.setBigUint64(at + 8, numberOf(path), true);
    v.setUint8(at + 16, files.has(path) ? FILE : FOLDER);
    v.setBigUint64(at + 24, 1n, true);
    v.setBigUint64(at + 32, BigInt(files.get(path)?.length ?? 0), true);
  }
  /** Calls `use` with each part of memory that a list names, and writes the sum of what it gives to `total`. */
  function eachPart(list, count, total, use) {
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const v = view();
      sum += use(bytes(v.getUint32(list + 8 * i, true), v.getUint32(list + 8 * i + 4, true)));
    }
    view().setUint32(total, sum, true);
    return OK;
  }
  const readAt = (file, from) => {
    let at = from;
    return (part) => {
      const some = files.get(file.path).subarray(at, at + part.length);
      part.set(some);
      at += some.length;
      return some.length;
    };
  };
  const texts = (list) => ({
    sizes(count, size) {
      view().setUint32(count, list.length, true);
      view().setUint32(size, list.reduce((n, t) => n + encoder.encode(t).length + 1, 0), true);
      return OK;
    },
    get(places, room) {
      let at = room;
      list.forEach((text, i) => {
        view().setUint32(places + 4 * i, at, true);
        const own = encoder.encode(`${text}\0`);
        bytes(at, own.length).set(own);
        at += own.length;
      });
      return OK;
    },
  });
  const argv = texts(['antt', ...args]);
  const environ = texts(Object.entries(env).map(([k, v]) => `${k}=${v}`));

  const calls = {
    args_sizes_get: argv.sizes, args_get: argv.get, environ_sizes_get: environ.sizes, environ_get: environ.get,
    random_get: (at, len) => { crypto.getRandomValues(bytes(at, len)); return OK; },
    clock_time_get: (_id, _precision, at) => { view().setBigUint64(at, BigInt(Math.round(performance.now() * 1e6)), true); return OK; },
    sched_yield: () => OK,
    poll_oneoff: () => NOTSUP,
    proc_exit: (code) => { throw new Exit(code); },
    fd_close: (fd) => (open.delete(fd) ? OK : BADF),
    fd_prestat_get: (fd, at) => { if (fd !== 3) return BADF; view().setUint32(at, 0, true); view().setUint32(at + 4, 1, true); return OK; },
    fd_prestat_dir_name: (_fd, at) => { bytes(at, 1)[0] = 47; return OK; },
    fd_fdstat_get(fd, at) {
      const file = open.get(fd);
      if (!file) return BADF;
      bytes(at, 24).fill(0);
      view().setUint8(at, file.stream ? 2 : files.has(file.path) ? FILE : FOLDER);
      view().setBigUint64(at + 8, ~0n, true);
      view().setBigUint64(at + 16, ~0n, true);
      return OK;
    },
    fd_fdstat_set_flags: () => OK,
    fd_filestat_get(fd, at) { const file = open.get(fd); if (!file) return BADF; if (file.stream) { bytes(at, 64).fill(0); view().setUint8(at + 16, 2); } else stat(file.path, at); return OK; },
    fd_read(fd, list, count, total) {
      const file = open.get(fd);
      if (!file) return BADF;
      if (file.stream) { view().setUint32(total, 0, true); return OK; }
      if (!files.has(file.path)) return BADF;
      eachPart(list, count, total, readAt(file, file.at));
      file.at += view().getUint32(total, true);
      return OK;
    },
    fd_pread: (fd, list, count, from, total) => (files.has(open.get(fd)?.path) ? eachPart(list, count, total, readAt(open.get(fd), Number(from))) : BADF),
    fd_seek(fd, by, whence, at) {
      const file = open.get(fd);
      if (!file || !files.has(file.path)) return BADF;
      const to = Number(by) + [0, file.at, files.get(file.path).length][whence];
      if (to < 0) return INVAL;
      file.at = to;
      view().setBigUint64(at, BigInt(to), true);
      return OK;
    },
    fd_write(fd, list, count, total) {
      const file = open.get(fd);
      if (!file) return BADF;
      return eachPart(list, count, total, (part) => {
        if (file.stream) printed[fd]?.push(part.slice());
        else {
          const old = files.get(file.path);
          const from = file.append ? old.length : file.at;
          const now = new Uint8Array(Math.max(old.length, from + part.length));
          now.set(old);
          now.set(part, from);
          files.set(file.path, now);
          file.at = from + part.length;
        }
        return part.length;
      });
    },
    fd_readdir(fd, at, room, cookie, used) {
      const file = open.get(fd);
      if (!file || !folders.has(file.path)) return BADF;
      const start = file.path ? `${file.path}/` : '';
      const names = [...new Set([...files.keys(), ...folders].filter((p) => p !== file.path && p.startsWith(start)).map((p) => p.slice(start.length).split('/')[0]))].sort();
      let n = 0;
      for (let i = Number(cookie); i < names.length && n < room; i++) {
        const name = encoder.encode(names[i]);
        const entry = new Uint8Array(24 + name.length);
        const v = new DataView(entry.buffer);
        v.setBigUint64(0, BigInt(i + 1), true);
        v.setBigUint64(8, numberOf(start + names[i]), true);
        v.setUint32(16, name.length, true);
        v.setUint8(20, files.has(start + names[i]) ? FILE : FOLDER);
        entry.set(name, 24);
        const some = entry.subarray(0, room - n);
        bytes(at + n, some.length).set(some);
        n += some.length;
      }
      view().setUint32(used, n, true);
      return OK;
    },
    path_open(fd, _follow, at, len, how, _rights, _inheriting, flags, opened) {
      const path = pathOf(fd, at, len);
      if (path === null) return NOENT;
      const [create, folder, only, empty] = [how & 1, how & 2, how & 4, how & 8];
      if (has(path) && create && only) return EXIST;
      if (folder && files.has(path)) return NOTDIR;
      if (!has(path)) {
        if (!create || !folders.has(path.split('/').slice(0, -1).join('/'))) return NOENT;
        files.set(path, new Uint8Array());
      } else if (empty && files.has(path)) files.set(path, new Uint8Array());
      if (files.has(path)) used.add(path);
      open.set(nextFd, { path, at: 0, append: flags & 1 });
      view().setUint32(opened, nextFd++, true);
      return OK;
    },
    path_filestat_get(fd, _follow, at, len, into) { const path = pathOf(fd, at, len); if (path === null || !has(path)) return NOENT; if (files.has(path)) used.add(path); stat(path, into); return OK; },
    path_readlink(fd, at, len) { const path = pathOf(fd, at, len); return path !== null && has(path) ? INVAL : NOENT; },
    path_create_directory(fd, at, len) {
      const path = pathOf(fd, at, len);
      if (path === null) return NOENT;
      if (has(path)) return EXIST;
      if (!folders.has(path.split('/').slice(0, -1).join('/'))) return NOENT;
      folders.add(path);
      return OK;
    },
    path_remove_directory: (fd, at, len) => (folders.delete(pathOf(fd, at, len)) ? OK : NOENT),
    path_unlink_file: (fd, at, len) => (files.delete(pathOf(fd, at, len)) ? OK : NOENT),
    path_link: () => NOTSUP,
    path_rename(fd, at, len, toFd, toAt, toLen) {
      const [from, to] = [pathOf(fd, at, len), pathOf(toFd, toAt, toLen)];
      if (from === null || to === null || !has(from)) return NOENT;
      const move = (p) => (p === from ? to : `${to}${p.slice(from.length)}`);
      const inside = (p) => p === from || p.startsWith(`${from}/`);
      for (const [p, data] of [...files]) if (inside(p)) { files.delete(p); files.set(move(p), data); }
      for (const p of [...folders]) if (inside(p)) { folders.delete(p); folders.add(move(p)); }
      for (const file of open.values()) if (!file.stream && inside(file.path)) file.path = move(file.path);
      return OK;
    },
  };
  const instance = new WebAssembly.Instance(module, { wasi_snapshot_preview1: calls });
  ({ memory } = instance.exports);
  let code = 0;
  try { instance.exports._start(); } catch (e) { if (!(e instanceof Exit)) throw e; ({ code } = e); }
  const join = (parts) => {
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    parts.reduce((at, p) => { all.set(p, at); return at + p.length; }, 0);
    return decoder.decode(all);
  };
  return { code, out: join(printed[1]), err: join(printed[2]), files, used };
}
