// Day365 scenario. Run it with:  npx day365 -- node server.js  (or: python app.py)
// On every simulated day `day` runs first, then every promise is checked.

/** Runs once, before day 0. Create accounts and log in here. */
export async function setup({ request, state }) {
  // const r = await request('POST', '/login', { body: { user: 'test', password: 'test' } });
  // state.cookie = r.headers['set-cookie']?.[0];
}

/** What your users do on a normal day. */
export async function day({ request, day, now, state }) {
  await request('GET', '/');
}

/** What must stay true all year. Return true, or a sentence that says what went wrong. */
export const promises = {
  'the home page works': async ({ request }) => {
    const r = await request('GET', '/');
    return r.status === 200 || `answered ${r.status}`;
  },
};
