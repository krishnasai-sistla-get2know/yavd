/*! video_downloader 2026-12-22 */
/* ============================================================================
   disk.js — de-minified rewrite of the original minified app core.

   No features added or removed: this is the same program, only formatted
   (terser beautify, no compress/mangle) and given section banners. The
   minified identifiers (single-letter names) are intentionally preserved
   so behaviour is unchanged; use the section banners to navigate.
   Registration order is preserved: error reporter IIFE first, then
   Helpers, then the single chained angular.module("app") registration
   (directives, controllers, factories). Loaded last in index.html.
   ============================================================================ */
/* ============================================================================
   Error reporter (window.VFErrorReporter): run tracking, step notes,
   stall/abandon detection and POSTs to /api/error-report.
   Runs before the Angular module below and is consumed by controllers.
   ============================================================================ */
(i => {
    var a = "/api/error-report", n = 40, r = 524288, s = 6e4, d = {
        runId: null,
        active: !1,
        startedAt: 0,
        lastProgressAt: 0,
        steps: [],
        reported: {},
        stallReported: !1,
        context: {},
        video: null,
        playlist: null
    }, l = [];
    function c() {
        return Date.now();
    }
    function u(e, t) {
        return null == e ? null : (e = "string" == typeof e ? e : String(e)).length > t ? e.slice(0, t) : e;
    }
    function f(e) {
        return e && "object" == typeof e && "string" == typeof e.message && (e instanceof Error || "string" == typeof e.name || "stack" in e);
    }
    function p(e) {
        if (!e) return "";
        if (f(e)) return (e.name || "Error") + ": " + e.message;
        if ("object" == typeof e) try {
            return JSON.stringify(e).slice(0, 500);
        } catch (e) {}
        return String(e);
    }
    function m(e, t, r) {
        l.push({
            t: c(),
            level: e,
            message: u(t, 1e3),
            stack: u(r, 2e3)
        }), 20 < l.length && l.shift();
    }
    function v() {
        var e = i.navigator || {}, e = {
            ua: e.userAgent,
            language: e.language,
            platform: e.platform,
            device_memory: e.deviceMemory || null,
            cpu_cores: e.hardwareConcurrency || null,
            screen: i.screen ? i.screen.width + "x" + i.screen.height : null,
            connection: e.connection ? e.connection.effectiveType : null,
            online: e.onLine,
            visibility: document.visibilityState,
            page: i.location.pathname,
            app_version: (() => {
                for (var e = document.getElementsByTagName("script"), t = 0; t < e.length; t++) {
                    var r = e[t].getAttribute("src") || "";
                    if (/\/build\/disk\.js|\/js\/app\.js|\/js\/controllers\/hls-download-extension\.js/.test(r)) {
                        r = r.match(/[?&](?:t|v)=([^&]+)/);
                        if (r) return r[1];
                    }
                }
                return null;
            })(),
            fs_access: "function" == typeof i.showSaveFilePicker,
            stream_saver: void 0 !== i.streamSaver
        }, t = i.performance && i.performance.memory;
        return t && (e.js_heap_used_mb = Math.round(t.usedJSHeapSize / 1048576), e.js_heap_limit_mb = Math.round(t.jsHeapSizeLimit / 1048576)), 
        e;
    }
    function g(e) {
        try {
            return i.localStorage.getItem(e);
        } catch (e) {
            return null;
        }
    }
    function w(e) {
        return d.runId = (() => {
            try {
                var e = i.crypto.getRandomValues(new Uint8Array(16));
                return Array.prototype.map.call(e, function(e) {
                    return ("0" + e.toString(16)).slice(-2);
                }).join("");
            } catch (e) {
                return (c().toString(16) + Math.random().toString(16).slice(2)).slice(0, 32);
            }
        })(), d.active = !0, d.startedAt = c(), d.lastProgressAt = d.startedAt, d.steps = [], 
        d.reported = {}, d.stallReported = !1, d.context = Object.assign({}, e || {}), d.playlist = null, 
        e && e.video && (d.video = e.video), delete d.context.video, t("run started" + (e && e.download_mode ? " (" + e.download_mode + ")" : "")), 
        d.runId;
    }
    function o(e) {
        return String(e).replace(/\d+/g, "#");
    }
    function t(e) {
        var t, r;
        e && (t = c(), d.lastProgressAt = t, e = u(e, 300), (r = d.steps[d.steps.length - 1]) && !r.note && o(r.message) === o(e) ? (r.message = e, 
        r.last_t = t - d.startedAt, r.repeat = (r.repeat || 1) + 1) : (d.steps.push({
            t: t - d.startedAt,
            message: e
        }), d.steps.length > n && d.steps.splice(1, 1)));
    }
    function h(e, t) {
        d.steps.push({
            t: c() - d.startedAt,
            note: e,
            message: u(t, 500)
        }), d.steps.length > n && d.steps.splice(1, 1);
    }
    function y(e, t, r, n) {
        var o, i, r = Object.assign({}, d.context, r || {}), a = d.video || {}, s = f(t) ? t : null, e = {
            run_id: d.runId,
            kind: e,
            phase: r.phase || null,
            download_mode: r.download_mode || null,
            sink: r.sink || null,
            error_name: s ? s.name || "Error" : r.error_name || null,
            error_message: u(s ? s.message : t ? p(t) : r.error_message, 1e3),
            stack: u(s && (s.workerStack || s.stack) || null, 4e3),
            uid: a.uid || g("video_downloader:uid"),
            video_id: a.id || g("video_downloader:download"),
            domain: a.domain || null,
            website_url: a.website || null,
            video_url: r.variant_url || a.display_url || a.url || null,
            ext: r.ext || a.ext || null,
            is_fmp4: r.is_fmp4,
            encrypted: r.encrypted,
            total_duration: r.total_duration || a.duration || null,
            segments_total: r.segments_total,
            segments_done: r.segments_done,
            bytes_written: r.bytes_written,
            elapsed_ms: d.startedAt ? c() - d.startedAt : null,
            idle_ms: d.lastProgressAt ? c() - d.lastProgressAt : null,
            worker_host: a.worker_domain || null,
            environment: v(),
            context: {
                steps: d.steps.slice(),
                console: l.slice(),
                video: (o = d.video) ? (i = {}, [ "id", "uid", "ext", "quality", "duration", "estimate_size", "domain", "website", "display_url", "url", "proxy_url", "cf_proxy_url", "worker_domain", "demuxed", "title" ].forEach(function(e) {
                    null != o[e] && (i[e] = o[e]);
                }), i) : null,
                extra: r
            }
        };
        return !n && d.playlist && (e.playlist = d.playlist), e;
    }
    function b(e, t, r, n) {
        d.runId || w();
        t = y(e, t, r, n && n.unloading), r = e + "|" + (t.error_message || "");
        if (!d.reported[r]) {
            d.reported[r] = !0;
            var o, e = t, r = n && n.unloading;
            try {
                o = JSON.stringify(e);
            } catch (e) {
                return;
            }
            if (r || o.length <= s) {
                if (o.length > s && (e.context.console = e.context.console.slice(-5), e.context.steps = e.context.steps.slice(-15), 
                o = JSON.stringify(e).slice(0, s)), r && i.navigator.sendBeacon) try {
                    if (i.navigator.sendBeacon(a, new Blob([ o ], {
                        type: "application/json"
                    }))) return;
                } catch (e) {}
                try {
                    i.fetch(a, {
                        method: "POST",
                        keepalive: !0,
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: o
                    }).catch(function() {});
                } catch (e) {}
            } else try {
                i.fetch(a, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: o
                }).catch(function() {});
            } catch (e) {}
        }
    }
    i.addEventListener("error", function(e) {
        var t = e.error;
        m("error", e.message || p(t), t && t.stack);
    }), i.addEventListener("unhandledrejection", function(e) {
        e = e.reason;
        m("unhandledrejection", p(e), e && e.stack);
    }), [ "error", "warn" ].forEach(function(n) {
        var o = i.console && i.console[n];
        "function" == typeof o && (i.console[n] = function() {
            try {
                for (var e = Array.prototype.map.call(arguments, p), t = null, r = 0; r < arguments.length; r++) if (arguments[r] && arguments[r].stack) {
                    t = arguments[r].stack;
                    break;
                }
                m(n, e.join(" "), t);
            } catch (e) {}
            return o.apply(this, arguments);
        });
    }), i.setInterval(function() {
        var e;
        !d.active || d.stallReported || c() - d.lastProgressAt < 18e4 || (d.stallReported = !0, 
        e = d.steps[d.steps.length - 1], b("stall", null, {
            error_message: "No progress for " + Math.round((c() - d.lastProgressAt) / 1e3) + "s" + (e ? " after: " + e.message : "")
        }));
    }, 15e3), i.addEventListener("pagehide", function() {
        var e, t;
        d.active && (e = c() - d.lastProgressAt, !d.stallReported && e < 6e4 || (t = d.steps[d.steps.length - 1], 
        b("abandoned", null, {
            error_message: "Page closed after " + Math.round(e / 1e3) + "s without progress" + (t ? " at: " + t.message : "")
        }, {
            unloading: !0
        }), d.active = !1));
    }), i.VFErrorReporter = {
        startRun: w,
        resume: function(e) {
            return d.runId ? (d.active = !0, d.lastProgressAt = c(), d.stallReported = !1, e && h("resume", e), 
            d.runId) : w();
        },
        endRun: function() {
            d.active = !1;
        },
        runId: function() {
            return d.runId;
        },
        isActive: function() {
            return d.active;
        },
        step: t,
        note: h,
        setContext: function(t) {
            t && Object.keys(t).forEach(function(e) {
                void 0 !== t[e] && (d.context[e] = t[e]);
            });
        },
        setVideo: function(e) {
            e && (d.video = e);
        },
        setPlaylist: function(e, t) {
            "string" == typeof t && (d.playlist = {
                url: e || null,
                text: t.length > r ? t.slice(0, r) : t
            });
        },
        report: b,
        _state: d,
        _buildPayload: y
    };
})(window);

/* ============================================================================
   Helpers: GA event shim, locale path, GUID generation
   ============================================================================ */
var Helper = Helper || {};

function trackGaEvent(e, t) {
    try {
        "undefined" != typeof window && "function" == typeof window.gtag && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(String(e)) && window.gtag("event", e, t || {});
    } catch (e) {}
}

function gaText(e) {
    if (null != e && "" !== e) return String(e).slice(0, 100);
}

function gaHost(e) {
    try {
        return e ? new URL(e).hostname : void 0;
    } catch (e) {}
}

Helper.localizedPath = function(e) {
    var t = "undefined" != typeof window && window.VF_LOCALE_PREFIX || "";
    return /^\/[a-z]{2}(-[a-z]{2})?$/.test(t) ? t + e : e;
}, Helper.generateGuid = function() {
    // Cryptographically random UUID v4 (WebCrypto) — session uids must not be
    // guessable. The Math.random fallback only runs on browsers without
    // crypto.getRandomValues; in normal operation the uid comes from the
    // server-issued session (/api/session), not from this generator.
    if ("undefined" != typeof crypto && crypto.getRandomValues) {
        for (var e = crypto.getRandomValues(new Uint8Array(16)), t = [], r = 0; r < 16; r++) t.push(("0" + e[r].toString(16)).slice(-2));
        return t.slice(0, 4).join("") + "-" + t.slice(4, 6).join("") + "-" + t.slice(6, 8).join("") + "-" + t.slice(8, 10).join("") + "-" + t.slice(10, 16).join("");
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(e) {
        var t = 16 * Math.random() | 0;
        return ("x" == e ? t : 3 & t | 8).toString(16);
    });
};

/* ============================================================================
   Angular app module ("app"): directives, controllers and factories
   (single chained registration; order is load order)
   ============================================================================ */
var app = angular.module("app", []);
/* ============================================================================
   Root controller (RootController): storage status + stat reporting
   ============================================================================ */
app.controller("RootController", [ "$scope", "$rootScope", "$http", function(e, i, a) {
    var s = !1;
    function d(e) {
        var t, r, e = Number(e);
        return !Number.isFinite(e) || e <= 0 ? "0 B" : (t = [ "B", "KB", "MB", "GB", "TB" ], 
        r = Math.min(Math.floor(Math.log(e) / Math.log(1024)), t.length - 1), (e = e / Math.pow(1024, r)).toFixed(10 <= e || 0 === r ? 0 : 1).replace(/\.0$/, "") + " " + t[r]);
    }
    i.accountStorageStatus = "View your private cloud", i.loadAccountStorage = async function() {
        if (!s) {
            s = !0, i.accountStorageStatus = "Loading storage usage…";
            try {
                var e = (await a.get("/api/storage")).data;
                if (!e || "ok" !== e.status) throw new Error(e && e.message || "Storage unavailable");
                var t = e.data, r = t && Number(t.used_bytes), n = t && Number(t.limit_bytes), o = t && Number(t.used_percent);
                if (!t || !Number.isFinite(r) || r < 0 || !Number.isFinite(n) || n < 0 || !Number.isFinite(o) || o < 0) throw new Error("Storage API returned an invalid response");
                i.accountStorageStatus = d(r) + " of " + d(n) + " used · " + Math.round(o) + "%";
            } catch (e) {
                i.accountStorageStatus = "Storage usage unavailable";
            } finally {
                i.$evalAsync();
            }
        }
    };
    var l = 0;
    i.reportStat = function(e, t, r) {
        var t = t || {}, n = r || {}, o = e, i = t, a = n, s = window.VFErrorReporter;
        if (s) try {
            "download_start" === o || "transfer_start" === o ? (s.runId() && Date.now() - l < 15e3 ? s.resume(o + " " + (a.download_mode || "")) : s.startRun({
                download_mode: a.download_mode || "direct",
                ext: a.ext || i.ext,
                video: i
            }), s.setVideo(i), s.setContext({
                download_mode: a.download_mode || "direct"
            })) : "download_fail" === o || "transfer_fail" === o ? (l = Date.now(), s.setVideo(i), 
            s.report(o, null, {
                download_mode: a.download_mode || "direct",
                error_message: a.error_message || "Unknown error"
            }), s.endRun()) : "download_end" !== o && "transfer_end" !== o || s.endRun();
        } catch (e) {}
        trackGaEvent(e, {
            site_domain: gaText(t.domain),
            ext: gaText(n.ext || t.ext),
            download_mode: gaText(n.download_mode || "direct"),
            duration: Number.isFinite(Number(n.duration)) && null !== n.duration ? Number(n.duration) : void 0,
            time_spent: Number.isFinite(n.time_spent) ? n.time_spent : void 0,
            error_message: gaText(n.error_message),
            worker: gaHost(t.worker_domain)
        });
        i = localStorage.getItem("video_downloader:uid");
        i && (a = localStorage.getItem("video_downloader:download") || "none", fetch("/api/stat/" + i + "/" + a, {
            method: "POST",
            keepalive: !0,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                website_url: t.website || "",
                domain: t.domain || "",
                url: t.display_url || t.url || "",
                type: e,
                ext: r && r.ext || t.ext || "",
                download_mode: r && r.download_mode || "direct",
                duration: r && r.duration || null,
                time_spent: r && Number.isFinite(r.time_spent) ? r.time_spent : null,
                error_message: r && r.error_message || null,
                page_title: t.title,
                estimate_size: t.estimate_size,
                worker_domain: t.worker_domain,
                headers: "download_start" === e || "transfer_start" === e ? t.requestHeaders : null
            })
        }).catch(function() {}));
    };
/* ============================================================================
   Index controller (IndexController): live browser / frame pump / input
   forwarding / server queue / navigation approval
   ============================================================================ */
} ]).controller("IndexController", [ "$scope", "$timeout", "$rootScope", "$http", "VideoService", "VIDEO_HIGHLIGHT_WINDOW_MS", function(c, u, n, a, o, i) {
    c.uid = Helper.generateGuid(), c.url = "", c.status = "Connecting...", c.connected = !1, 
    c.videoUrls = [], c.browserVisible = !1, c.browserStatus = "", c.workerAssignmentError = "", 
    c.currentBrowserUrl = "", c.pendingNavigation = null, c.blockedPopupCount = 0, c.videoFilter = "", 
    c.videoSortField = "priority", c.videoSortReverse = !0, c.showSmallVideos = !1, 
    c.showUndefinedVideos = !1, c.showAdVideos = !1, c.isAdVideo = o.isAdVideo, c.isSmallVideo = o.isSmallVideo, 
    c.isUndefinedVideo = o.isUndefinedVideo, c.videoFilterFn = function(e) {
        return (!c.videoFilter || e.ext === c.videoFilter) && (c.isAdVideo(e) ? c.showAdVideos : c.isUndefinedVideo(e) ? c.showUndefinedVideos : c.showSmallVideos || !c.isSmallVideo(e));
    }, c.hiddenSmallVideoCount = function() {
        return c.showSmallVideos ? 0 : c.videoUrls.filter(function(e) {
            return (!c.videoFilter || e.ext === c.videoFilter) && c.isSmallVideo(e);
        }).length;
    }, c.smallVideoCount = function() {
        return c.videoUrls.filter(c.isSmallVideo).length;
    }, c.hiddenUndefinedVideoCount = function() {
        return c.showUndefinedVideos ? 0 : c.videoUrls.filter(function(e) {
            return (!c.videoFilter || e.ext === c.videoFilter) && c.isUndefinedVideo(e);
        }).length;
    }, c.undefinedVideoCount = function() {
        return c.videoUrls.filter(c.isUndefinedVideo).length;
    }, c.hiddenAdVideoCount = function() {
        return c.showAdVideos ? 0 : c.videoUrls.filter(function(e) {
            return (!c.videoFilter || e.ext === c.videoFilter) && c.isAdVideo(e);
        }).length;
    }, c.adVideoCount = function() {
        return c.videoUrls.filter(c.isAdVideo).length;
    }, c.$watchCollection("videoUrls", function() {
        o.saveVideos(c.videoUrls);
    });
    // Server-issued session (mandatory authorization): WS topics and API paths
    // are keyed by the server session's uid, so bootstrap it on page load —
    // reuse the existing cookie session (/api/me) or create one
    // (/api/session, HttpOnly cookie). browseWebsite awaits this before
    // connecting, so the uid is never client-guessed.
    c.sessionReady = (async function() {
        try {
            var e = await fetch("/api/me", {
                credentials: "same-origin"
            });
            if (e.ok) {
                var t = await e.json(), r = t && t.data && t.data.user && t.data.user.uid;
                if (r) return c.uid = r, localStorage.setItem("video_downloader:uid", r), r;
            }
            var n = await fetch("/api/session", {
                method: "POST",
                credentials: "same-origin"
            }), o = await n.json(), i = o && o.data && o.data.uid;
            if (!i) throw new Error("session bootstrap failed");
            return c.uid = i, localStorage.setItem("video_downloader:uid", i), i;
        } catch (e) {
            return c.uid; // backend unreachable: keep the generated fallback uid
        }
    })();
    var s, d, l = null, f = 0, p = 86, m = 1, v = 8, t = null, g = {
        width: 1280,
        height: 720
    };
    function w(e) {
        var i, e = e && e.ws;
        e && e !== t && ((t = e).binaryType = "arraybuffer", i = e.onmessage, e.onmessage = function(e) {
            var t, r, n, o;
            if (!(e.data instanceof ArrayBuffer)) return i ? i.call(this, e) : void 0;
            e = e.data, !l || e.byteLength <= v || (t = new DataView(e, 0, v)).getUint8(0) === p && t.getUint8(1) === m && (o = t.getUint16(2, !0), 
            t = t.getUint16(4, !0), o && t && (g = {
                width: o,
                height: t
            }), o = new Blob([ new Uint8Array(e, v) ], {
                type: "image/jpeg"
            }), "function" == typeof window.createImageBitmap ? window.createImageBitmap(o).then(function(e) {
                h(e), e.close && e.close(), y();
            }, y) : (r = URL.createObjectURL(o), (n = new Image).onload = function() {
                URL.revokeObjectURL(r), h(n), y();
            }, n.onerror = function() {
                URL.revokeObjectURL(r), y();
            }, n.src = r));
        });
    }
    function h(e) {
        var t, r;
        d && s && (t = e.width, r = e.height, t) && r && (s.width === t && s.height === r || (s.width = t, 
        s.height = r, s.style.width = g.width + "px"), d.drawImage(e, 0, 0));
    }
    function y() {
        l && l.emit("nextFrame");
    }
    function b(e, t) {
        var r = s.getBoundingClientRect();
        return {
            x: Math.round((e - r.left) * (g.width / r.width)),
            y: Math.round((t - r.top) * (g.height / r.height))
        };
    }
    function _() {
        f = Date.now();
    }
    function x(e) {
        d && (d.fillStyle = "#f1f5f9", d.fillRect(0, 0, s.width, s.height), d.fillStyle = "#94a3b8", 
        d.font = "18px sans-serif", d.textAlign = "center", d.fillText(e, s.width / 2, s.height / 2));
    }
    function S(e, t) {
        var r;
        l = e.subscribe("browser:" + c.uid), localStorage.setItem("video_downloader:uid", c.uid), 
        r = t, (e = l).on("frame", function(e) {
            var t = new Image;
            t.onload = function() {
                h(t), y();
            }, t.onerror = y, t.src = "data:image/jpeg;base64," + e;
        }), e.on("videoUrl", function(e) {
            e.detectedAfterUserClick = !0 === e.detectedAfterUserGesture || 0 < f && Date.now() - f <= i, 
            e.highlight = o.isLikelyMainVideo(e), o.prepareVideo(e), u(function() {
                c.videoUrls.push(e);
            });
        }), e.on("videoThumbnail", function(t) {
            u(function() {
                var e = c.videoUrls.find(function(e) {
                    return e.id === t.id;
                });
                e && (e.thumbnail = "data:image/jpeg;base64," + t.thumbnail, o.saveVideos(c.videoUrls));
            });
        }), e.on("pageInfo", function(e) {
            u(function() {
                c.status = e.title || e.url, e.url && (c.currentBrowserUrl = e.url);
            });
        }), e.on("navigationRecovered", function(e) {
            u(function() {
                c.browserStatus = "An advertisement redirect was blocked. The original page was restored.", 
                e.restoredUrl && (c.currentBrowserUrl = e.restoredUrl);
            });
        }), e.on("popupBlocked", function(e) {
            u(function() {
                c.blockedPopupCount = Math.max(c.blockedPopupCount || 0, Number(e && e.count) || 0);
            });
        }), e.on("navigationApprovalRequired", function(e) {
            u(function() {
                c.pendingNavigation = e, c.browserStatus = "A cross-site navigation is waiting for your approval.";
            });
        }), e.on("navigationApprovalResolved", function(e) {
            u(function() {
                c.pendingNavigation && c.pendingNavigation.id === e.id && (c.pendingNavigation = null, 
                c.browserStatus = e.allowed ? "Opening the approved website…" : "timeout" === e.reason ? "External navigation timed out and was blocked." : "External navigation blocked.");
            });
        }), e.on("navigationBlocked", function(e) {
            u(function() {
                c.browserStatus = "An unsolicited redirect to " + e.hostname + " was blocked.", 
                e.restoredUrl && (c.currentBrowserUrl = e.restoredUrl);
            });
        }), e.on("error", function(e) {
            u(function() {
                c.status = "Error: " + e.message, alert(e.message), c.browserStatus = e.message, 
                c.browserVisible = !1, $("#url-fetch-form").show(), $("#try-again-button").addClass("d-none");
            });
        }), e.on("close", function(e) {
            if (l = null, c.pendingNavigation = null, c.browserStatus = "Browser session closed.", 
            0 === c.videoUrls.length) {
                var t = "";
                try {
                    t = new URL(c.url).hostname;
                } catch (e) {}
                n.reportStat("undetectable", {
                    website: c.url,
                    domain: t,
                    url: c.url,
                    worker_domain: r
                }, {});
            }
            u(function() {
                d && (d.fillStyle = "#000000", d.fillRect(0, 0, s.width, s.height));
            }, 1e3), c.$apply();
        }), u(function() {
            var e = c.url;
            /^https?:\/\//i.test(e) || (e = "https://" + e);
            try {
                if (false && new URL(e).hostname.includes("video_downloader.app")) return void alert("This URL is not valid");
            } catch (e) {}
            c.currentBrowserUrl = e, l.emit("navigate", {
                url: e,
                frames: "binary"
            }), c.status = "Navigating…", c.browserStatus = "Please find the videos and play them within 1 minute.";
        }, 200);
    }
    c.init = function() {
        window.scrollTo(0, 0), s = document.getElementById("browserCanvas"), d = s ? s.getContext("2d") : null;
    };
    var E = 4, k = 7e3, A = 250, U = 0, r = "";
    function C(e) {
        var t = "function" == typeof $ ? $("#serverQueueModal") : null;
        t && "function" == typeof t.modal && t.modal(e ? "show" : "hide");
    }
    function T(e) {
        "undefined" != typeof document && "string" == typeof document.title && (r = r || document.title, 
        document.title = e);
    }
    function I() {
        r && "undefined" != typeof document && (document.title = r), r = "", C(!1), "undefined" != typeof window && "function" == typeof window.removeEventListener && window.removeEventListener("pagehide", M);
    }
    c.serverQueue = {
        state: "waiting",
        attempts: 0,
        secondsLeft: 0,
        progress: 0,
        elapsedLabel: "0:00",
        tipIndex: 0
    };
    var F = null;
    function D(e) {
        F && trackGaEvent(e, {
            wait_seconds: Math.round((Date.now() - F.startedAt) / 1e3),
            checks: F.checks,
            transport_type: "server_queue_abandon" === e ? "beacon" : void 0
        });
    }
    function M() {
        D("server_queue_abandon"), F = null;
    }
    function R(e) {
        D(e), F = null;
    }
    function L(s, d, l) {
        return new Promise(function(t) {
            var a = d, r = Date.now();
            !function e() {
                var n, o, i;
                return s !== U ? t(!1) : (n = Date.now(), (o = "undefined" != typeof document && !0 === document.hidden) || (a = Math.max(0, a - (n - r))), 
                r = n, i = Math.ceil(a / 1e3), u(function() {
                    var e, t, r = c.serverQueue;
                    r.state = o ? "paused" : "waiting", r.secondsLeft = i, r.progress = 1 - a / d, r.elapsedLabel = (e = n - l, 
                    t = (e = Math.max(0, Math.floor(e / 1e3))) % 60, Math.floor(e / 60) + ":" + (t < 10 ? "0" : "") + t), 
                    r.tipIndex = Math.floor((n - l) / k) % E;
                }), T(o ? "⏸ Waiting for a server" : "(" + i + "s) Waiting for a server"), a <= 0 ? t(!0) : void setTimeout(e, o ? A : Math.min(A, a)));
            }();
        });
    }
    async function e() {
        var t, r = ++U, n = Date.now(), o = 0;
        for (F = null; ;) try {
            var e, i = await a.get("/api/assign-worker");
            return r !== U ? null : (e = "string" == typeof i.data ? i.data.trim() : "", 0 < o && R(e ? "server_queue_seated" : "server_queue_error"), 
            0 < o && e && (u(function() {
                c.serverQueue.state = "ready", c.serverQueue.progress = 1;
            }), T("✅ Server ready"), await new Promise(function(e) {
                setTimeout(e, 1100);
            }), r !== U) ? null : (I(), e));
        } catch (e) {
            if (r !== U) return null;
            if (!e || 429 !== e.status) throw R("server_queue_error"), I(), e;
            if (o++, u(function() {
                c.serverQueue.attempts = o;
            }), F && (F.checks = o), 1 === o && (F = {
                startedAt: n,
                checks: o
            }, D("server_queue_enter"), "undefined" != typeof window && "function" == typeof window.addEventListener && window.addEventListener("pagehide", M), 
            u(function() {
                c.status = "Waiting for a free server", c.browserStatus = "All servers are busy. Waiting for a free one…";
            }), x("Waiting for a free server"), C(!0)), !await L(r, (t = (t = e) && "function" == typeof t.headers ? Number(t.headers("Retry-After")) : NaN, 
            t = isFinite(t) && 0 < t ? t : 15, Math.round(1e3 * t * (.8 + .4 * Math.random()))), n)) return null;
            u(function() {
                c.serverQueue.state = "checking";
            });
        }
    }
    c.leaveServerQueue = function() {
        U++, R("server_queue_leave"), I(), c.status = "", c.browserStatus = "", c.browserVisible = !1, 
        $("#url-fetch-form").show(), $("#try-again-button").addClass("d-none");
    }, c.browseWebsite = async function() {
        if (c.url) {
            c.workerAssignmentError = "", document.activeElement && document.activeElement.blur(), 
            c.browserVisible = !0, $("#url-fetch-form").hide(), $("#try-again-button").removeClass("d-none"), 
            c.videoUrls = [], c.videoFilter = "", c.videoSortField = "priority", c.videoSortReverse = !0, 
            c.showSmallVideos = !1, c.showUndefinedVideos = !1, c.pendingNavigation = null, 
            f = c.blockedPopupCount = 0, c.status = "Finding server", c.browserStatus = "Please find the videos and play them within 1 minute.", 
            x("Opening browser"), u(function() {
                var e = document.getElementById("browser-panel");
                e && window.scrollTo({
                    top: e.getBoundingClientRect().top + window.scrollY - 60,
                    behavior: "smooth"
                });
            }, 0);
            try {
                // Never connect before the server-issued session uid exists.
                await c.sessionReady;
                var n = (() => {
                    if (!0 !== window.VF_ALLOW_WORKER_OVERRIDE) return "";
                    try {
                        var e, t = new URLSearchParams(window.location.search).get("worker");
                        return t ? "https:" !== e0.protocol || e0.username || e0.password || e0.port || "/" !== e0.pathname || e0.search || e0.hash ? "" : e0.origin : "";
                    } catch (e) {
                        return "";
                    }
                })();
                var e0 = (() => {
                    try {
                        return new URLSearchParams(window.location.search).get("worker") ? new URL(new URLSearchParams(window.location.search).get("worker")) : null;
                    } catch (_) {
                        return null;
                    }
                })();
                if (n || (c.serverQueue = {
                    state: "waiting",
                    attempts: 0,
                    secondsLeft: 0,
                    progress: 0,
                    elapsedLabel: "0:00",
                    tipIndex: 0
                }, null !== (n = await e()))) {
                    if (!n) throw new Error("No healthy browser workers");
                    await u(function() {
                        var e, t, r;
                        t = (e = n).replace("https://", "wss://").replace("http://", "ws://"), x("Opening browser"), 
                        c.status = "Opening browser...", r = adonis.Ws(t, {
                            query: {
                                worker_domain: e
                            }
                        }), (c._ws = r).connect(), r.on("open", function() {
                            w(r), u(function() {
                                c.connected = !0, S(r, e);
                            });
                        }), r.on("close", function() {
                            c.connected = !1, c.status = "Disconnected", c.$apply();
                        });
                    });
                }
            } catch (e) {
                u(function() {
                    c.status = "Browser servers are temporarily unavailable. Please try again shortly.", 
                    c.workerAssignmentError = c.status, c.browserStatus = c.status, c.browserVisible = !1, 
                    $("#url-fetch-form").show(), $("#try-again-button").addClass("d-none");
                });
            }
        }
    }, c.disconnectBrowser = function() {
        l && (l.emit("close"), l = null), c.browserStatus = "Browser session closed.", c.pendingNavigation = null, 
        u(function() {
            d && (d.fillStyle = "#000000", d.fillRect(0, 0, s.width, s.height));
        }, 1e3);
    }, u(function() {
        var r, n, o, i;
        function a(e) {
            return b(e.clientX, e.clientY);
        }
        (s = document.getElementById("browserCanvas")) && (d = s.getContext("2d"), r = [ "left", "middle", "right" ], 
        n = 0, s.addEventListener("mousemove", function(e) {
            var t;
            !l || (t = Date.now()) - n < 50 || (n = t, t = a(e), l.emit("input", {
                type: "mousemove",
                x: t.x,
                y: t.y
            }));
        }), s.addEventListener("mousedown", function(e) {
            var t;
            s.focus(), l && (0 === e.button && _(), t = a(e), l.emit("input", {
                type: "mousedown",
                x: t.x,
                y: t.y,
                button: r[e.button] || "left"
            }));
        }), s.addEventListener("mouseup", function(e) {
            var t;
            l && (t = a(e), l.emit("input", {
                type: "mouseup",
                x: t.x,
                y: t.y,
                button: r[e.button] || "left"
            }));
        }), s.addEventListener("wheel", function(e) {
            e.preventDefault(), l && l.emit("input", {
                type: "wheel",
                deltaX: e.deltaX,
                deltaY: e.deltaY
            });
        }, {
            passive: !1
        }), s.addEventListener("keydown", function(e) {
            // Tab is never captured: a focusable widget must not trap keyboard
            // focus, so Tab always moves on to the next control. Escape is
            // forwarded to the remote page (its dialogs close on it) without
            // preventDefault. Every other key drives the remote page.
            if ("Tab" === e.key) return;
            "Escape" !== e.key && e.preventDefault(), l && l.emit("input", {
                type: "keydown",
                key: e.key
            });
        }), s.addEventListener("keyup", function(e) {
            l && l.emit("input", {
                type: "keyup",
                key: e.key
            });
        }), s.addEventListener("contextmenu", function(e) {
            e.preventDefault();
        }), o = 0, i = !1, s.addEventListener("touchstart", function(e) {
            s.focus(), o = e.touches[0].clientY, i = !1, e.preventDefault(), l && (e = b((e = e.touches[0]).clientX, e.clientY), 
            l.emit("input", {
                type: "mousemove",
                x: e.x,
                y: e.y
            }), l.emit("input", {
                type: "mousedown",
                x: e.x,
                y: e.y,
                button: "left"
            }));
        }, {
            passive: !1
        }), s.addEventListener("touchend", function(e) {
            l && (i || _(), e = b((e = e.changedTouches[0]).clientX, e.clientY), l.emit("input", {
                type: "mouseup",
                x: e.x,
                y: e.y,
                button: "left"
            }));
        }, {
            passive: !0
        }), s.addEventListener("touchmove", function(e) {
            var t;
            e.preventDefault(), l && (t = 2 * -(e.touches[0].clientY - o), 5 < Math.abs(e.touches[0].clientY - o) && (i = !0), 
            o = e.touches[0].clientY, i) && l.emit("input", {
                type: "wheel",
                deltaX: 0,
                deltaY: t
            });
        }, {
            passive: !1
        }));
    }, 0), c.scrollVirtualBrowser = function(e) {
        l && l.emit("input", {
            type: "wheel",
            deltaX: 0,
            deltaY: e
        });
    }, c.goBackVirtualBrowser = function() {
        l && (l.emit("back"), c.status = "Going back…");
    }, c.decideNavigation = function(e) {
        var t;
        l && c.pendingNavigation && (t = c.pendingNavigation, c.pendingNavigation = null, 
        l.emit("navigationDecision", {
            id: t.id,
            allow: !0 === e
        }), c.browserStatus = e ? "Opening the approved website…" : "External navigation blocked.");
    }, c.downloadVideo = function(e) {
        switch (localStorage.setItem("video_downloader:download", e.id), n.reportStat("detected_url_clicked", e, {}), 
        e.ext) {
          case "m3u8":
          case "hls":
            location.href = Helper.localizedPath("/download-hls");
            break;

          case "stream":
            location.href = Helper.localizedPath("/download-mp4");
        }
    }, c.preview = function(e) {
        c.previewVideo = null, c.previewError = null, c.previewLoading = !0, $("#previewIframeEl").attr("src", ""), 
        $("#videoPreviewModal").modal("show"), a.get("/api/video/" + c.uid + "/" + e.id).then(function(e) {
            c.previewLoading = !1, e.data && e.data.data && e.data.data.video ? (c.previewVideo = e.data.data.video, 
            e = c.previewVideo.proxy_url || c.previewVideo.url, $("#previewIframeEl").attr("src", e), 
            n.reportStat("preview_started", c.previewVideo, {})) : c.previewError = "Could not load video details.";
        }).catch(function() {
            c.previewLoading = !1, c.previewError = "Request failed.";
        });
    }, $("#videoPreviewModal").on("hidden.bs.modal", function() {
        var e = document.getElementById("previewIframeEl");
        e && (e.src = ""), u(function() {
            c.previewVideo = null, c.previewError = null;
        });
    });
} ]);

/* ============================================================================
   App constants + video classification service (VideoService)
   ============================================================================ */
app.constant("SMALL_VIDEO_SIZE_THRESHOLD", 2097152), app.constant("SHORT_VIDEO_DURATION_THRESHOLD_SECONDS", 30), 
app.constant("VIDEO_HIGHLIGHT_WINDOW_MS", 1e4), app.factory("VideoService", [ "SMALL_VIDEO_SIZE_THRESHOLD", "SHORT_VIDEO_DURATION_THRESHOLD_SECONDS", function(t, r) {
    function i(e) {
        e = Number(e);
        return isFinite(e) && 0 < e;
    }
    function a(e) {
        return !(!e || !0 !== e.ad);
    }
    function s(e) {
        return !!e && !(a(e) || ("stream" === e.ext ? i(e.duration) || i(e.estimate_size) : "hls" !== e.ext || e.verifiedPlaylist || i(e.estimate_size)));
    }
    function d(e) {
        return !a(e) && !s(e) && (e = Number(e && e.estimate_size), isFinite(e)) && 0 < e && e < t;
    }
    function l(e) {
        return !!i(e && e.duration) && Number(e.duration) <= r;
    }
    function c(e) {
        return !(!e || !e.detectedAfterUserClick || a(e) || d(e) || l(e) || s(e));
    }
    function n(e) {
        var t, r, n, o;
        return e ? (t = i(e.estimate_size) ? Number(e.estimate_size) : 0, r = i(e.duration) ? Number(e.duration) : 0, 
        o = !(n = a(e)) && !d(e) && !s(e), (!n && (c(e) || !0 === e.highlight && !l(e)) ? 1e15 : 0) + (o ? 1e12 : 0) + Math.min(t, 1e12 - 1) + 1e6 * Math.min(r, 86400)) : 0;
    }
    function o(e) {
        return e && (e.priority = n(e)), e;
    }
    return {
        isAdVideo: a,
        isSmallVideo: d,
        isShortDurationVideo: l,
        isUndefinedVideo: s,
        isLikelyMainVideo: c,
        getPriority: n,
        prepareVideo: o,
        saveVideos: function(e) {
            try {
                localStorage.setItem("video_downloader:videos", JSON.stringify(e));
            } catch (e) {}
        },
        loadVideos: function() {
            try {
                var e = JSON.parse(localStorage.getItem("video_downloader:videos")) || [];
                return e.forEach(function(e) {
                    (a(e) || d(e) || l(e) || s(e)) && (e.highlight = !1), o(e);
                }), e;
            } catch (e) {
                return [];
            }
        }
    };
} ]), app.filter("videoDuration", function() {
    return function(e) {
        var t, r;
        return null == e || isNaN(e) || e < 0 ? "" : (e = Math.round(e), t = Math.floor(e / 3600), 
        r = Math.floor(e % 3600 / 60), e = e % 60, 0 < t ? t + ":" + (r < 10 ? "0" : "") + r + ":" + (e < 10 ? "0" : "") + e : r + ":" + (e < 10 ? "0" : "") + e);
    };
}), app.filter("fileSize", function() {
    return function(e) {
        return null == e || isNaN(e) || e < 0 ? "" : e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : e < 1073741824 ? (e / 1048576).toFixed(1) + " MB" : (e / 1073741824).toFixed(2) + " GB";
    };
/* ============================================================================
   URL item directive (vfUrlItem)
   ============================================================================ */
}), app.directive("vfUrlItem", function() {
    var e, t = "vf-video-highlight-styles";
    return document.getElementById(t) || ((e = document.createElement("style")).id = t, 
    e.textContent = ".vf-url-item.vf-video-highlight {border:2px solid #f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.2),0 4px 14px rgba(245,158,11,.22);animation:vf-video-highlight-pulse 1.8s ease-in-out 2;}.vf-video-highlight-badge {background:#f59e0b!important;color:#422006!important;font-weight:800!important;}@keyframes vf-video-highlight-pulse {0%,100%{box-shadow:0 0 0 3px rgba(245,158,11,.2),0 4px 14px rgba(245,158,11,.22);}50%{box-shadow:0 0 0 6px rgba(245,158,11,.32),0 5px 18px rgba(245,158,11,.32);}}", 
    document.head.appendChild(e)), {
        restrict: "C",
        link: function(e, t) {
            var r = null;
            e.$watch("video.highlight", function(e) {
                t.toggleClass("vf-video-highlight", !0 === e), !0 !== e || r ? !0 !== e && r && (r.remove(), 
                r = null) : (e = t[0].querySelector(".vf-url-meta")) && (r = angular.element('<span class="vf-url-badge vf-video-highlight-badge">&#9733; Likely match</span>'), 
                angular.element(e).append(r));
            });
        }
    };
});

// Explicit bootstrap: this file is deferred, and so is everything else on
// the page — Angular's auto-bootstrap (jQuery.ready -> angularInit) can run
// before the module above is registered, which used to throw
// [$injector:modulerr] and leave the page ng-cloaked. Bootstrapping right
// here ties the injector to module registration; the guard keeps it
// idempotent.
if (!angular.element(document.body).injector()) {
    angular.bootstrap(document.body, ["app"]);
}