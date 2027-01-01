'use strict';

/**
 * WebSocket protocol (adonis-websocket packet shapes):
 *   0=OPEN, 1=JOIN, 2=LEAVE, 3=JOIN_ACK, 5=LEAVE_ACK, 7=EVENT, 9=PONG.
 * Topics: browser:<uid> (live page) and download:<uid> (mux progress).
 *
 * Security: Origin is checked at upgrade (PUBLIC_ORIGIN, the request's own
 * host, or loopback in local dev); every JOIN must present a valid session —
 * the session resolved from the upgrade request (cookie / header) or a token
 * in the packet — and the topic uid must equal that session's uid, so a
 * guessed uid cannot subscribe to another session's topics. UIDs/IDs are
 * validated against store.UID_RE before they are used as map keys.
 * browser:<uid> keeps a single-owner claim (a second live socket does not
 * hijack an active session).
 */

const { WebSocketServer } = require('ws');
const auth = require('./auth');
const config = require('./config');
const logger = require('./logger');

const CLIENT_INTERVAL = 5000;
const SESSION_GRACE_MS = 30000;
const MAX_WS_CONNECTIONS = 100;

function create(deps) {
  const { browserWorker, mux, store } = deps;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
  const browserSockets = new Map(); // uid -> ws (single owner)
  const downloadSockets = new Map(); // uid -> Set<ws>
  const allSockets = new Set();
  const cleanupTimers = new Map();

  function send(ws, packet) {
    if (ws.readyState === 1) {
      try { ws.send(JSON.stringify(packet)); } catch (_) {}
    }
  }
  function sendEvent(ws, topic, event, data) {
    send(ws, { t: 7, d: { topic, event, data: data === undefined ? '' : data } });
  }
  function emitToDownloadTopic(uid, event, data) {
    const set = downloadSockets.get(uid);
    if (!set) return;
    for (const ws of set) sendEvent(ws, 'download:' + uid, event, data);
  }
  function anySocketForTopic(topic) {
    for (const ws of allSockets) if (ws.topics && ws.topics.has(topic)) return true;
    return false;
  }

  /**
   * Authorise a topic uid for this socket: the packet token must verify for it,
   * or the socket's upgrade session must own it. Returns the uid or null.
   */
  function authoriseTopicUid(ws, uid, token) {
    if (!store.isValidUid(uid)) return null;
    if (token) {
      const session = auth.sessionFromToken(String(token));
      if (!session || session.uid !== String(uid)) return null;
      return session.uid;
    }
    if (ws.sessionUid && ws.sessionUid === String(uid)) return ws.sessionUid;
    return null;
  }
  function scheduleSessionCleanup(uid) {
    if (cleanupTimers.has(uid)) return;
    const topic = 'browser:' + uid;
    const t = setTimeout(async () => {
      cleanupTimers.delete(uid);
      if (!anySocketForTopic(topic)) {
        browserSockets.delete(uid);
        await browserWorker.closeSession(uid);
      }
    }, SESSION_GRACE_MS);
    if (t.unref) t.unref();
    cleanupTimers.set(uid, t);
  }
  function cancelSessionCleanup(uid) {
    const t = cleanupTimers.get(uid);
    if (t) { clearTimeout(t); cleanupTimers.delete(uid); }
  }
  function handleBrowserEvent(uid, event, data) {
    switch (event) {
      case 'navigate': browserWorker.navigate(uid, String((data && data.url) || '')).catch(() => {}); break;
      case 'nextFrame': browserWorker.requestFrame(uid); break;
      case 'input': browserWorker.input(uid, data); break;
      case 'back': browserWorker.back(uid); break;
      case 'close': browserWorker.closeSession(uid); break;
      default: break; // navigationDecision etc. not used
    }
  }
  function handlePacket(ws, packet) {
    if (!packet || typeof packet.t !== 'number') return;
    const d = packet.d || {};
    switch (packet.t) {
      case 1: { // JOIN
        const topic = String(d.topic || '');
        if (!topic) return;
        if (topic.startsWith('browser:')) {
          const uid = topic.slice('browser:'.length);
          if (!authoriseTopicUid(ws, uid, d.token)) {
            sendEvent(ws, topic, 'error', { message: 'Sign in required' });
            return;
          }
          const owner = browserSockets.get(uid);
          if (owner && owner !== ws && owner.readyState === 1) {
            // Single-owner claim: do not hijack a live session.
            sendEvent(ws, topic, 'error', { message: 'Session already in use by another connection' });
            return;
          }
          ws.topics.add(topic);
          browserSockets.set(uid, ws);
          cancelSessionCleanup(uid);
          send(ws, { t: 3, d: { topic } });
        } else if (topic.startsWith('download:')) {
          const uid = topic.slice('download:'.length);
          if (!authoriseTopicUid(ws, uid, d.token)) {
            sendEvent(ws, topic, 'error', { message: 'Sign in required' });
            return;
          }
          ws.topics.add(topic);
          if (!downloadSockets.has(uid)) downloadSockets.set(uid, new Set());
          downloadSockets.get(uid).add(ws);
          send(ws, { t: 3, d: { topic } });
          mux.flush(uid, (event, data) => sendEvent(ws, topic, event, data));
        }
        break;
      }
      case 2: { // LEAVE
        const topic = String(d.topic || '');
        ws.topics.delete(topic);
        send(ws, { t: 5, d: { topic } });
        if (topic.startsWith('download:')) {
          const uid = topic.slice('download:'.length);
          const set = downloadSockets.get(uid);
          if (set) { set.delete(ws); if (!set.size) downloadSockets.delete(uid); }
        }
        if (topic.startsWith('browser:')) {
          const uid = topic.slice('browser:'.length);
          if (!store.isValidUid(uid)) break;
          if (!anySocketForTopic(topic)) scheduleSessionCleanup(uid);
        }
        break;
      }
      case 7: { // EVENT
        const topic = String(d.topic || '');
        if (topic.startsWith('browser:')) {
          const uid = topic.slice('browser:'.length);
          if (!store.isValidUid(uid)) return;
          // Only the owner socket may drive the session.
          if (browserSockets.get(uid) !== ws) return;
          handleBrowserEvent(uid, String(d.event || ''), d.data);
        }
        break;
      }
      case 8: send(ws, { t: 9, d: d }); break; // PING -> PONG
      case 9: break; // PONG
      default: break;
    }
  }
  function onConnection(ws, session) {
    ws.isAlive = true;
    ws.topics = new Set();
    ws.sessionUid = session ? session.uid : null;
    allSockets.add(ws);
    send(ws, { t: 0, d: { clientInterval: CLIENT_INTERVAL } });
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (data) => {
      let packet;
      try { packet = JSON.parse(data.toString()); } catch (_) { return; }
      handlePacket(ws, packet);
    });
    ws.on('close', () => {
      allSockets.delete(ws);
      for (const topic of ws.topics || []) {
        if (topic.startsWith('download:')) {
          const uid = topic.slice('download:'.length);
          const set = downloadSockets.get(uid);
          if (set) { set.delete(ws); if (!set.size) downloadSockets.delete(uid); }
        } else if (topic.startsWith('browser:')) {
          const uid = topic.slice('browser:'.length);
          if (!store.isValidUid(uid)) continue;
          if (browserSockets.get(uid) === ws) browserSockets.delete(uid);
          if (!anySocketForTopic(topic)) scheduleSessionCleanup(uid);
        }
      }
    });
    ws.on('error', () => {});
  }
  const heartbeat = setInterval(() => {
    for (const ws of allSockets) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch (_) {}
    }
  }, 30000);
  if (heartbeat.unref) heartbeat.unref();

  function handleUpgrade(req, socket, head) {
    if (!auth.originAllowed(req.headers.origin, req.headers.host)) {
      socket.destroy();
      logger.error('ws_origin_rejected', { origin: req.headers.origin || '' });
      return;
    }
    if (allSockets.size >= MAX_WS_CONNECTIONS) {
      socket.destroy();
      return;
    }
    // Resolve the session at upgrade time (cookie / header / ?token=) so a
    // browser's same-origin WS handshake is authorised without a packet token.
    const session = auth.sessionFromRequest(req);
    wss.handleUpgrade(req, socket, head, (ws) => onConnection(ws, session));
  }

  return { handleUpgrade, emitToDownloadTopic, browserSockets };
}

module.exports = { create, CLIENT_INTERVAL, SESSION_GRACE_MS };
