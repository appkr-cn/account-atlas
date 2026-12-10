// 数据契约层：前后端同源，/api/* 路径全部相对。
export const DISK = {
  ok: false,
  timer: 0,
  url() { return '/api/data'; },
  async load() {
    try {
      const r = await fetch(this.url(), { cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json();
      this.ok = true;
      return j && j.data && Array.isArray(j.data.identities) && Array.isArray(j.data.accounts) ? j.data : null;
    } catch { this.ok = false; return null; }
  },
  save(payload) {
    if (!this.ok || !payload) return;
    clearTimeout(this.timer);
    const snapshot = JSON.stringify(payload);
    this.timer = setTimeout(async () => {
      try {
        const r = await fetch(this.url(), {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: JSON.parse(snapshot) }),
        });
        if (!r.ok) throw 0;
      } catch { this.ok = false; }
    }, 180);
  },
};
