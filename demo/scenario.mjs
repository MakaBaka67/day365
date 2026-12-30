// What the users of the demo shop do, and what the shop promises them.
export async function day({ request, day }) {
  if (day % 3 === 0) await request('POST', '/signup');
}

export const promises = {
  'every customer is billed once a month': async ({ request, now }) => {
    const { customers, invoices } = (await request('GET', '/invoices')).json;
    const thisMonth = now.getUTCFullYear() * 12 + now.getUTCMonth();
    for (const c of customers) {
      const since = new Date(c.since);
      for (let m = since.getUTCFullYear() * 12 + since.getUTCMonth() + 1; m < thisMonth; m++) {
        const key = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
        const n = invoices.filter((i) => i.customer === c.id && i.at.startsWith(key)).length;
        if (n !== 1) return `customer ${c.id} (since ${c.since.slice(0, 10)}) got ${n} invoices in ${key}`;
      }
    }
    return true;
  },
  'the nightly report runs every night': async ({ request, day, state }) => {
    const missed = day - (await request('GET', '/reports')).json.length;
    const before = state.missed ?? 0;
    state.missed = missed;
    return missed <= before || 'no report was made last night';
  },
};
