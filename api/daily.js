// Runs every morning (Vercel Cron, see vercel.json): anniversary reminders and milestone days.
const { env, sendToDevices, same } = require('./_push');
const { occasions } = require('./_dates');

module.exports = async (req, res) => {
  try {
    // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
    if (!same(String(req.headers.authorization || ''), `Bearer ${env('CRON_SECRET')}`)) return res.status(401).json({ error: 'unauthorized' });
    const start = process.env.COUPLE_START_DATE || '2022-05-04';
    const timeZone = process.env.COUPLE_TIME_ZONE || 'Asia/Ho_Chi_Minh';
    const list = occasions(start, new Date(), timeZone);
    let sent = 0;
    for (const m of list) sent += await sendToDevices({ ...m, url: '/home', tag: 'daily' });
    return res.status(200).json({ occasions: list.map((m) => m.title), sent });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message || 'failed' });
  }
};
