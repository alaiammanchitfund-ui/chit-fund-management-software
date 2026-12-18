// Indian Standard Time (UTC+05:30) for local and hosted deployments.
export function businessNow(now = new Date()) {
  const iso = new Date(now.getTime() + 330 * 60000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}
