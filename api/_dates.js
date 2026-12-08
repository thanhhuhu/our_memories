// Which reminders to send today. Kept free of other imports so it is easy to test.

const DAY = 86400000;

/** Today's date (year, month 0-11, day) in a time zone, as a UTC-midnight Date. */
function todayIn(timeZone, now) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const [y, m, d] = parts.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** The date `years` after `start`, keeping Feb 29 on Feb 28 in other years. */
function addYears(start, years) {
  const d = new Date(Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth(), start.getUTCDate()));
  return d.getUTCMonth() === start.getUTCMonth() ? d : new Date(Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth() + 1, 0));
}

function occasions(startISO, now = new Date(), timeZone = 'Asia/Ho_Chi_Minh') {
  const [y, m, d] = startISO.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const today = todayIn(timeZone, now);
  const days = Math.round((today - start) / DAY);
  const out = [];
  if (days < 0) return out;

  // Anniversaries: on the day, the day before, a week before.
  for (const ahead of [0, 1, 7]) {
    const target = new Date(today.getTime() + ahead * DAY);
    const years = target.getUTCFullYear() - start.getUTCFullYear();
    if (years > 0 && addYears(start, years).getTime() === target.getTime()) {
      if (ahead === 0) out.push({ title: `💕 Happy ${ordinal(years)} anniversary!`, body: `${years} ${years === 1 ? 'year' : 'years'} of us today. Go celebrate 🥂` });
      else out.push({ title: `🗓 Your ${ordinal(years)} anniversary is ${ahead === 1 ? 'tomorrow' : 'in a week'}`, body: ahead === 1 ? 'Got a plan (or a gift)? 🎁' : 'Time to plan something special ✨' });
    }
  }

  // Every 100 days.
  if (days > 0 && days % 100 === 0) out.push({ title: `🎉 ${days.toLocaleString('en-US')} days together today!`, body: 'Another hundred days of us 💖' });
  else if ((days + 1) % 100 === 0) out.push({ title: `✨ Tomorrow is day ${(days + 1).toLocaleString('en-US')}`, body: 'A little milestone is coming 💌' });

  // Monthly "monthsary" (skipped on the anniversary itself).
  const sameDay = today.getUTCDate() === start.getUTCDate();
  const months = (today.getUTCFullYear() - start.getUTCFullYear()) * 12 + today.getUTCMonth() - start.getUTCMonth();
  if (sameDay && months > 0 && months % 12 !== 0) out.push({ title: `💗 ${months} months together today`, body: 'Say something sweet to each other 🥰' });

  return out;
}

module.exports = { occasions };
