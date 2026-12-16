// Called by the database (migrations 005 + 006) every time something is added, edited or deleted.
// Sends a notification to the *other* person's devices.
const { admin, env, sendToDevices, readJson, same } = require('./_push');

const short = (s, n = 100) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Stickers and GIFs are stored as "[sticker:…]" / "[gif:…]" text. */
const noteText = (body) => (/^\[sticker:/.test(body || '') ? 'sent a sticker 💖' : /^\[gif:/.test(body || '') ? 'sent a GIF' : short(body));

async function title(table, id, column = 'title') {
  if (!id) return '';
  const { data } = await admin().from(table).select(column).eq('id', id).maybeSingle();
  return data ? data[column] : '';
}

/** 1500000 → "1.500.000 ₫" (same as src/utils/money.ts) */
const money = (n) => `${String(Math.abs(Math.round(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ₫`;

/** Something new was added. */
async function added(table, r, name) {
  switch (table) {
    case 'snaps':
      return { title: `📸 ${name} sent a snap`, body: r.caption ? short(r.caption) : 'Tap to see it', url: '/snaps', tag: 'snap' };
    case 'memories':
      return { title: `✨ ${name} added a memory`, body: short(r.title), url: `/memory/${r.id}`, tag: `memory-${r.id}` };
    case 'chapters':
      return { title: `📖 ${name} started a new chapter`, body: short(r.title), url: `/chapter/${r.id}`, tag: `chapter-${r.id}` };
    case 'journal_entries':
      return { title: `📔 ${name} wrote in the diary`, body: short(r.body) || 'Added photos', url: `/diary/${r.id}`, tag: `diary-${r.id}` };
    case 'bucket_items':
      return { title: `🌟 ${name} added a wish`, body: short(r.title), url: `/wish/${r.id}`, tag: `wish-${r.id}` };
    case 'bucket_todos':
      return { title: `🛍️ ${name} added something to get`, body: `${short(r.title)} · ${short(await title('bucket_items', r.item_id))}`, url: `/wish/${r.item_id}`, tag: `wish-${r.item_id}` };
    case 'bucket_savings':
      return {
        title: Number(r.amount) > 0 ? `💰 ${name} saved ${money(r.amount)}` : `💸 ${name} took out ${money(r.amount)}`,
        body: short(await title('bucket_items', r.item_id)),
        url: `/wish/${r.item_id}`,
        tag: `wish-${r.item_id}`,
      };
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

/** Something was edited. `o` is the row before the change. Edits to the same thing replace each other (same tag). */
async function edited(table, r, o, name) {
  switch (table) {
    case 'memories':
      return { title: `✏️ ${name} edited a memory`, body: short(r.title), url: `/memory/${r.id}`, tag: `memory-${r.id}` };
    case 'chapters':
      return { title: `✏️ ${name} edited a chapter`, body: short(r.title), url: `/chapter/${r.id}`, tag: `chapter-${r.id}` };
    case 'journal_entries':
      return { title: `✏️ ${name} updated their diary`, body: short(r.body) || 'Changed photos', url: `/diary/${r.id}`, tag: `diary-${r.id}` };
    case 'bucket_items':
      if (r.done && !o.done) return { title: `🎉 ${name} ticked off a wish!`, body: short(r.title), url: `/wish/${r.id}`, tag: `wish-${r.id}` };
      if (!r.done && o.done) return { title: `↩️ ${name} reopened a wish`, body: short(r.title), url: `/wish/${r.id}`, tag: `wish-${r.id}` };
      return { title: `✏️ ${name} edited a wish`, body: short(r.title), url: `/wish/${r.id}`, tag: `wish-${r.id}` };
    case 'bucket_todos':
      if (r.done === o.done) return null;
      return {
        title: r.done ? `✅ ${name} got something for a wish` : `↩️ ${name} unticked something`,
        body: `${short(r.title)} · ${short(await title('bucket_items', r.item_id))}`,
        url: `/wish/${r.item_id}`,
        tag: `wish-${r.item_id}`,
      };
    case 'members':
      if (r.avatar_path !== o.avatar_path) return { title: `🖼️ ${name} changed their photo`, body: 'Take a look', url: '/us', tag: 'profile' };
      if (r.name !== o.name) return { title: `🏷️ ${o.name || 'Your love'} is now “${name}”`, body: 'New name in the app', url: '/us', tag: 'profile' };
      return null;
    default:
      return null;
  }
}

/** Something was deleted. `r` is the row as it was. */
function deleted(table, r, name) {
  switch (table) {
    case 'snaps':
      return { title: `🗑️ ${name} deleted a snap`, body: r.caption ? short(r.caption) : '', url: '/snaps', tag: 'snap' };
    case 'memories':
      return { title: `🗑️ ${name} deleted a memory`, body: short(r.title), url: '/journey', tag: `memory-${r.id}` };
    case 'chapters':
      return { title: `🗑️ ${name} deleted a chapter`, body: `${short(r.title)} (and its memories)`, url: '/journey', tag: `chapter-${r.id}` };
    case 'journal_entries':
      return { title: `🗑️ ${name} deleted a diary entry`, body: short(r.body), url: '/diary', tag: `diary-${r.id}` };
    case 'bucket_items':
      return { title: `🗑️ ${name} removed a wish`, body: short(r.title), url: '/bucket', tag: `wish-${r.id}` };
    default:
      return null;
  }
}

function describe(op, table, record, oldRecord, name) {
  if (op === 'UPDATE') return edited(table, record, oldRecord || {}, name);
  if (op === 'DELETE') return deleted(table, record, name);
  return added(table, record, name); // INSERT (also what migration 005 sends, without "op")
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    if (!same(req.headers['x-push-secret'], env('PUSH_WEBHOOK_SECRET'))) return res.status(401).json({ error: 'bad secret' });
    const { table, op = 'INSERT', record, old_record: oldRecord, actor } = await readJson(req);
    if (!table || !record) return res.status(400).json({ error: 'table and record are required' });

    const author = actor || record.user_id || record.created_by;
    if (!author) return res.status(200).json({ sent: 0 });
    const { data: member } = await admin().from('members').select('name').eq('user_id', author).maybeSingle();
    const name = (member && member.name) || 'Your love';

    const message = await describe(op, table, record, oldRecord, name);
    if (!message) return res.status(200).json({ sent: 0 });
    const sent = await sendToDevices(message, { exceptUser: author });
    return res.status(200).json({ sent });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message || 'failed' });
  }
};
