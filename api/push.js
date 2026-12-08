// Called by the database (migration 005) every time something new is added.
// Sends a notification to the *other* person's devices.
const { admin, env, sendToDevices, readJson, same } = require('./_push');

const short = (s, n = 100) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Stickers and GIFs are stored as "[sticker:…]" / "[gif:…]" text. */
const noteText = (body) => (/^\[sticker:/.test(body || '') ? 'sent a sticker 💖' : /^\[gif:/.test(body || '') ? 'sent a GIF' : short(body));

async function title(table, id, column = 'title') {
  const { data } = await admin().from(table).select(column).eq('id', id).maybeSingle();
  return data ? data[column] : '';
}

async function describe(table, r, name) {
  switch (table) {
    case 'snaps':
      return { title: `📸 ${name} sent a snap`, body: r.caption ? short(r.caption) : 'Tap to see it', url: '/snaps', tag: 'snap' };
    case 'memories':
      return { title: `✨ ${name} added a memory`, body: short(r.title), url: `/memory/${r.id}` };
    case 'journal_entries':
      return { title: `📔 ${name} wrote in the diary`, body: short(r.body) || 'Added photos', url: `/diary/${r.id}` };
    case 'comments':
      return { title: `💬 ${name} left a note`, body: noteText(r.body), url: `/memory/${r.memory_id}` };
    case 'entry_comments':
      return { title: `💬 ${name} replied to a diary`, body: noteText(r.body), url: `/diary/${r.entry_id}` };
    case 'bucket_comments':
      return { title: `💬 ${name} left a note on a wish`, body: noteText(r.body), url: `/wish/${r.item_id}` };
    case 'reactions':
      return { title: `❤️ ${name} loved a memory`, body: short(await title('memories', r.memory_id)), url: `/memory/${r.memory_id}` };
    case 'entry_reactions':
      return { title: `❤️ ${name} loved a diary entry`, body: short(await title('journal_entries', r.entry_id, 'body')), url: `/diary/${r.entry_id}` };
    default:
      return null;
  }
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    if (!same(req.headers['x-push-secret'], env('PUSH_WEBHOOK_SECRET'))) return res.status(401).json({ error: 'bad secret' });
    const { table, record } = await readJson(req);
    if (!table || !record) return res.status(400).json({ error: 'table and record are required' });

    const author = record.user_id || record.created_by;
    if (!author) return res.status(200).json({ sent: 0 });
    const { data: member } = await admin().from('members').select('name').eq('user_id', author).maybeSingle();
    const name = (member && member.name) || 'Your love';

    const message = await describe(table, record, name);
    if (!message) return res.status(200).json({ sent: 0 });
    const sent = await sendToDevices(message, { exceptUser: author });
    return res.status(200).json({ sent });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message || 'failed' });
  }
};
