// "Send a test" button in the app: sends one notification to the signed-in person's own devices.
const { admin, sendToDevices } = require('./_push');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const { data, error } = await admin().auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'Please sign in again.' });
    const sent = await sendToDevices(
      { title: '💕 Notifications are on', body: "You'll hear from each other here.", url: '/us', tag: 'test' },
      { onlyUser: data.user.id },
    );
    return res.status(200).json({ sent });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: e.message || 'failed' });
  }
};
