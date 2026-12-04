const STORAGE_KEY = "pastSessions";
const SESSION_LIMIT = 12;
const RESULT_PATH = /^\/(?:funnies-winners\/[A-Za-z0-9]{6}|(?:funnies-winners|teleprompter\/replay)\/[A-Za-z0-9]{20})$/;

export function readPastSessions() {
  try {
    const sessions = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(sessions)
      ? sessions.filter(session => RESULT_PATH.test(session?.path) && typeof session.title === "string")
      : [];
  } catch {
    return [];
  }
}

export function rememberSession(session) {
  if (!RESULT_PATH.test(session.path)) return;
  try {
    const sessions = readPastSessions();
    if (sessions.some(({ path }) => path === session.path)) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify([session, ...sessions].slice(0, SESSION_LIMIT)));
  } catch {
    // Game results remain available if the browser cannot store history.
  }
}
