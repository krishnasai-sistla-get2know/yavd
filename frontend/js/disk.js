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
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(e) {
        var t = 16 * Math.random() | 0;
        return ("x" == e ? t : 3 & t | 8).toString(16);
    });
};

/* ============================================================================
   Angular app module ("app"): directives, controllers and factories
   (single chained registration; order is load order)
   ============================================================================ */
var app = angular.module("app", []).directive("vfAccountDropdown", function() {
    return {
        link: function(e, t) {
            var r = t[0];
            function n() {
                var e = r.querySelector(".vf-account-menu a[href], .vf-account-menu button:not([disabled])");
                e && e.focus();
            }
            r.addEventListener("shown.bs.dropdown", n), e.$on("$destroy", function() {
                r.removeEventListener("shown.bs.dropdown", n);
            });
        }
    };
/* ============================================================================
   Root controller (RootController): storage status + stat reporting
   ============================================================================ */
}).controller("RootController", [ "$scope", "$rootScope", "$http", function(e, i, a) {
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
            e.preventDefault(), l && l.emit("input", {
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
/* ============================================================================
   Download filename service (DownloadFilenameService)
   ============================================================================ */
} ]), app.factory("DownloadFilenameService", function() {
    var d = new Set([ "download", "file", "index", "index.php", "remote_control", "remote_control.php", "stream", "video" ]);
    function l(e) {
        var e = String(e || ""), t = e.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i);
        if (t) {
            t = t[1].trim().replace(/^"|"$/g, "");
            try {
                return decodeURIComponent(t);
            } catch (e) {
                return t;
            }
        }
        t = e.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
        return t ? String(t[1] || t[2] || "").trim() : "";
    }
    function c(e, t) {
        for (var e = e || {}, r = [ e.website, e.domain, t, e.display_url, e.url ], n = 0; n < r.length; n++) {
            var o = String(r[n] || "").trim();
            if (o) try {
                var i = new URL(/^https?:\/\//i.test(o) ? o : "https://" + o).hostname.toLowerCase().replace(/\.$/, "");
                if (i) return i.slice(0, 100);
            } catch (e) {}
        }
        return "unknown-site";
    }
    function u(e) {
        var t, r = "", n = 0;
        for (t of String(e || "").normalize("NFKC").replace(/\p{Script=Latin}/gu, function(e) {
            return e.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
        }).toLowerCase().replace(/&/g, " and ").replace(/[’']/g, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, "-").replace(/^-+|-+$/g, "") || "video") {
            var o = t.codePointAt(0), o = o <= 127 ? 1 : o <= 2047 ? 2 : o <= 65535 ? 3 : 4;
            if (140 < n + o) break;
            r += t, n += o;
        }
        return r.replace(/-+$/g, "") || "video";
    }
    return {
        cloudBase: function(e) {
            for (var t = (t = "[" + c(e) + "]" + u(e && e.title)).replace(/["*:<>?\/\\|\x00-\x1f\x7f]/g, "_"); 200 < encodeURIComponent(t).replace(/%[A-F0-9]{2}/gi, "x").length; ) t = Array.from(t).slice(0, -1).join("");
            return t;
        },
        cloudError: function(e) {
            if ("string" != typeof e) return "empty";
            if (!(e = e.normalize("NFC").trim())) return "empty";
            if (/^[.]+$/.test(e) || /["*:<>?\/\\|\x00-\x1f\x7f]/.test(e) || /[.]$/.test(e) || /^~\$/.test(e) || /_vti_/i.test(e) || /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(e)) return "characters";
            try {
                if (200 < encodeURIComponent(e).replace(/%[A-F0-9]{2}/gi, "x").length) return "length";
            } catch (e) {
                return "characters";
            }
            return "";
        },
        derive: function(e, t, r) {
            for (var n, o, e = e || {}, t = t || (t = e.responseHeaders, n = "content-disposition", 
            t && (o = String(n || "").toLowerCase(), n = Object.keys(t).find(function(e) {
                return e.toLowerCase() === o;
            })) ? String(t[n] || "") : ""), i = [ e.title, l(t), (e => {
                try {
                    var t = new URL(e, window.location.origin).pathname.split("/").filter(Boolean).pop() || "";
                    try {
                        t = decodeURIComponent(t);
                    } catch (e) {}
                    return d.has(t.toLowerCase()) ? "" : t;
                } catch (e) {
                    return "";
                }
            })(r || e.display_url || e.url), "video" ], a = "", s = 0; s < i.length; s++) if (String(i[s] || "").trim()) {
                a = i[s];
                break;
            }
            return "[" + c(e, r) + "]" + u(a) + ".mp4";
        },
        filenameFromContentDisposition: l,
        hostnameFromVideo: c,
        slugify: u
    };
/* ============================================================================
   Cloud filename directive (vfCloudFilename)
   ============================================================================ */
}), app.directive("vfCloudFilename", [ "DownloadFilenameService", function(n) {
    return {
        restrict: "A",
        scope: !1,
        link: function(r) {
            r.cloudFilename = {
                value: "",
                error: "empty",
                valid: !1
            }, r.$watch(function() {
                return r.video && (r.video.display_url || r.video.url);
            }, function(e, t) {
                !e || e === t && r.cloudFilename.initialized || (r.cloudFilename.value = n.cloudBase(r.video), 
                r.cloudFilename.initialized = !0);
            }), r.$watch("cloudFilename.value", function(e) {
                r.cloudFilename.error = n.cloudError(e), r.cloudFilename.valid = !r.cloudFilename.error;
            });
        }
    };
/* ============================================================================
   Cloud library folder directive (vfCloudLibraryFolder)
   ============================================================================ */
} ]), app.directive("vfCloudLibraryFolder", [ "$http", function(n) {
    var o = /^[A-Za-z0-9]{15}$/;
    return {
        restrict: "A",
        scope: !1,
        link: function(r) {
            var t = !(r.cloudSaveFolder = {
                uid: "root"
            });
            r.cloudLibraryFolderVisible = function() {
                var e = r.cloudSelectedDestination;
                return !(!e || ![ "google_drive", "onedrive", "dropbox" ].includes(e.type)) && ("dropbox" !== e.type || Boolean(r.dropbox && r.dropbox.fixedDestination));
            }, r.cloudLibraryFolderUid = function() {
                var t = r.cloudSaveFolder.uid;
                return o.test(t || "") && (r.cloudFolders || []).some(function(e) {
                    return e.uid === t;
                }) ? t : null;
            }, r.cloudLibraryUrl = function(e) {
                return o.test(e || "") ? "/cloud/folder/" + encodeURIComponent(e) : "/cloud";
            }, r.$watch(function() {
                return 3 === r.cloudWizardStep && r.cloudLibraryFolderVisible();
            }, function(e) {
                !e || t || r.cloudFolders && r.cloudFolders.length || (t = !0, n.get("/api/folders", {
                    cache: !1,
                    headers: {
                        "Cache-Control": "no-cache"
                    }
                }).then(function(e) {
                    e = e && e.data && e.data.data;
                    !Array.isArray(e) || r.cloudFolders && r.cloudFolders.length || (r.cloudFolders = e);
                }).catch(function() {}).finally(function() {
                    t = !1;
                }));
            }), r.$watch(function() {
                return r.video && (r.video.display_url || r.video.url);
            }, function(e, t) {
                e !== t && (r.cloudSaveFolder.uid = "root");
            });
        }
    };
/* ============================================================================
   Sound service (SoundService)
   ============================================================================ */
} ]), app.factory("SoundService", [ "$log", function(t) {
    var r = null;
    return {
        play: function(e) {
            r && r.pause();
            try {
                (r = new Audio(e)).play();
            } catch (e) {
                t.error("Failed to play audio:", e);
            }
        },
        stop: function() {
            r && (r.pause(), r.currentTime = 0);
        }
    };
/* ============================================================================
   URL item directive (vfUrlItem)
   ============================================================================ */
} ]), app.directive("vfUrlItem", function() {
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
/* ============================================================================
   Video list controller (VideoListController)
   ============================================================================ */
}), app.controller("VideoListController", [ "$scope", "$timeout", "$http", "$rootScope", "VideoService", function(r, t, n, o, e) {
    r.videoUrls = e.loadVideos(), r.videoFilter = "", r.videoSortField = "priority", 
    r.videoSortReverse = !0, r.showSmallVideos = !1, r.showUndefinedVideos = !1, r.showAdVideos = !1, 
    r.isAdVideo = e.isAdVideo, r.isSmallVideo = e.isSmallVideo, r.isUndefinedVideo = e.isUndefinedVideo, 
    r.previewVideo = null, r.previewLoading = !1, r.previewError = null, r.videoFilterFn = function(e) {
        return (!r.videoFilter || e.ext === r.videoFilter) && (r.isAdVideo(e) ? r.showAdVideos : r.isUndefinedVideo(e) ? r.showUndefinedVideos : r.showSmallVideos || !r.isSmallVideo(e));
    }, r.hiddenSmallVideoCount = function() {
        return r.showSmallVideos ? 0 : r.videoUrls.filter(function(e) {
            return (!r.videoFilter || e.ext === r.videoFilter) && r.isSmallVideo(e);
        }).length;
    }, r.smallVideoCount = function() {
        return r.videoUrls.filter(r.isSmallVideo).length;
    }, r.hiddenUndefinedVideoCount = function() {
        return r.showUndefinedVideos ? 0 : r.videoUrls.filter(function(e) {
            return (!r.videoFilter || e.ext === r.videoFilter) && r.isUndefinedVideo(e);
        }).length;
    }, r.undefinedVideoCount = function() {
        return r.videoUrls.filter(r.isUndefinedVideo).length;
    }, r.hiddenAdVideoCount = function() {
        return r.showAdVideos ? 0 : r.videoUrls.filter(function(e) {
            return (!r.videoFilter || e.ext === r.videoFilter) && r.isAdVideo(e);
        }).length;
    }, r.adVideoCount = function() {
        return r.videoUrls.filter(r.isAdVideo).length;
    }, r.downloadVideo = function(e) {
        switch (localStorage.setItem("video_downloader:download", e.id), o.reportStat("detected_url_clicked", e, {}), 
        e.ext) {
          case "m3u8":
          case "hls":
            location.href = Helper.localizedPath("/download-hls");
            break;

          case "stream":
            location.href = Helper.localizedPath("/download-mp4");
        }
    }, r.preview = function(e) {
        r.previewVideo = null, r.previewError = null, r.previewLoading = !0, $("#previewIframeEl").attr("src", ""), 
        $("#videoPreviewModal").modal("show");
        var t = localStorage.getItem("video_downloader:uid");
        t ? n.get("/api/video/" + t + "/" + e.id).then(function(e) {
            r.previewLoading = !1, e.data && e.data.data && e.data.data.video ? (r.previewVideo = e.data.data.video, 
            e = r.previewVideo.proxy_url || r.previewVideo.url, $("#previewIframeEl").attr("src", e), 
            o.reportStat("preview_started", r.previewVideo, {})) : r.previewError = "Could not load video details.";
        }).catch(function() {
            r.previewLoading = !1, r.previewError = "Request failed.";
        }) : (r.previewLoading = !1, r.previewError = "No active session. Please go back and browse a page first.");
    }, $("#videoPreviewModal").on("hidden.bs.modal", function() {
        var e = document.getElementById("previewIframeEl");
        e && (e.src = ""), t(function() {
            r.previewVideo = null, r.previewError = null;
        });
    });
} ]), app.filter("videoDuration", function() {
    return function(e) {
        var t, r;
        return null == e || isNaN(e) || e < 0 ? "" : (e = Math.round(e), t = Math.floor(e / 3600), 
        r = Math.floor(e % 3600 / 60), e = e % 60, 0 < t ? t + ":" + (r < 10 ? "0" : "") + r + ":" + (e < 10 ? "0" : "") + e : r + ":" + (e < 10 ? "0" : "") + e);
    };
}), app.filter("joinArr", function() {
    return function(e, t) {
        return e && e.length ? e.join(void 0 !== t ? t : " / ") : "";
    };
}), app.filter("fileSize", function() {
    return function(e) {
        return null == e || isNaN(e) || e < 0 ? "" : e < 1024 ? e + " B" : e < 1048576 ? (e / 1024).toFixed(1) + " KB" : e < 1073741824 ? (e / 1048576).toFixed(1) + " MB" : (e / 1073741824).toFixed(2) + " GB";
    };
/* ============================================================================
   HLS download controller (HlsDownloadController)
   ============================================================================ */
}), app.controller("HlsDownloadController", [ "$scope", "$http", "$timeout", "$rootScope", "SoundService", "DownloadFilenameService", function(O, B, j, n, W, oe) {
    let q = window.VFErrorReporter || {
        startRun() {},
        resume() {},
        endRun() {},
        runId() {
            return null;
        },
        step() {},
        note() {},
        setContext() {},
        setVideo() {},
        setPlaylist() {},
        report() {}
    }, H = (O.variants = [], O.status = "", O.progress = 0, O.busy = !1, O.downloadStarted = !1, 
    O.isError = !1, O.initializing = !1, O.muxServerActive = !1, O.muxFallbackActive = !1, 
    O.muxIndeterminate = !1, O.downloadMode = null, O.proxyRestartReady = !1, O.attentionTarget = "inspect", 
    O.threads = 5, O.streamInfo = null, O.videos = [], O.video = null, O.selectedPreviewSrc = "", 
    O.previewProbePending = !1, O.cfPreviewValidated = !1, O.videoLoading = !1, O.mediaTab = "guides", 
    O.previewOpensInNewTab = !0, O.previewOpened = !1, O.previewSeen = !1, O.videoUrlCopied = !1, 
    O.copyToastVisible = !1, O.cloudTransferCompleted = !1, O.cloudCompletion = null, 
    O.cloudAuthChecking = !1, O.cloudAccessPrompt = "signin", O.cloudLoginUrl = "/auth/google?returnTo=" + encodeURIComponent(window.location.pathname + window.location.search), 
    O.cloudWizardStep = 1, O.cloudProvider = "", O.cloudListingState = "folders", O.cloudTransferState = "idle", 
    O.cloudTransferError = "", O.cloudFolders = [], O.cloudPendingFolderUid = "", O.cloudSelectedDestination = null, 
    O.cloudRequiredBytes = 0, O.cloudRequiredLabel = "", O.cloudAvailableLabel = "", 
    O.cloudStorageUsage = null), X = null, y = !1, o = new Map, i = null, a = null, u = null, b = null, t = null;
    function _() {
        var e = document.getElementById("vf-cloud-signin-modal");
        e && window.bootstrap && window.bootstrap.Modal && (b = b || new window.bootstrap.Modal(e)).show();
    }
    function x() {
        var e = document.getElementById("vf-cloud-destination-modal");
        e && window.bootstrap && window.bootstrap.Modal && (t = t || new window.bootstrap.Modal(e)).show();
    }
    function c(e) {
        e = Number(e);
        return Number.isFinite(e) && 0 < e ? e : 0;
    }
    function f(e) {
        var t, r, e = c(e);
        return e ? (t = [ "B", "KB", "MB", "GB", "TB" ], r = Math.min(Math.floor(Math.log(e) / Math.log(1024)), t.length - 1), 
        (e = e / Math.pow(1024, r)).toFixed(10 <= e || 0 === r ? 0 : 1).replace(/\.0$/, "") + " " + t[r]) : "0 B";
    }
    async function S() {
        var e, t;
        O.cloudWizardStep = 1, O.cloudProvider = "", O.cloudTransferState = "loading", O.cloudTransferError = "", 
        O.cloudFolders = [], O.cloudPendingFolderUid = "", O.cloudSelectedDestination = null, 
        O.cloudRequiredBytes = (t = c(O.video && O.video.estimate_size)) ? Math.ceil(t) : (t = c(O.video && O.video.duration) || c(O.streamInfo && O.streamInfo.duration)) ? (e = (O.video && Array.isArray(O.video.variants) ? O.video.variants : []).reduce(function(e, t) {
            return Math.max(e, c(t && t.bandwidth));
        }, 0)) ? Math.ceil(t * e / 8) : Math.ceil(1024 * t * 1024) : 0, O.cloudRequiredLabel = f(O.cloudRequiredBytes), 
        O.cloudAvailableLabel = "", O.cloudStorageUsage = null, x();
        try {
            var r = await B.get("/api/storage", {
                cache: !1,
                headers: {
                    "Cache-Control": "no-cache"
                }
            }), n = r && r.data && r.data.data, o = c(n && n.available_bytes);
            if (!n || !Number.isFinite(Number(n.available_bytes)) || Number(n.available_bytes) < 0) throw new Error("Storage API returned an invalid response");
            O.cloudAvailableLabel = f(o);
            var i = Number(n.used_bytes), a = Number(n.limit_bytes), s = Number(n.used_percent);
            if (null != n.used_bytes && null != n.limit_bytes && null != n.used_percent && Number.isFinite(i) && 0 <= i && Number.isFinite(a) && 0 <= a && Number.isFinite(s) && 0 <= s && (O.cloudStorageUsage = {
                used: f(i),
                limit: f(a),
                percent: Math.round(s)
            }), O.cloudRequiredBytes > o) O.cloudTransferState = "insufficient"; else {
                var d = await B.get("/api/folders", {
                    cache: !1,
                    headers: {
                        "Cache-Control": "no-cache"
                    }
                }), l = d && d.data && d.data.data;
                if (!Array.isArray(l)) throw new Error("Folder API returned an invalid response");
                O.cloudFolders = l, O.cloudTransferState = "folders";
            }
        } catch (e) {
            O.cloudTransferError = e && e.data && e.data.error ? e.data.error : "Unable to prepare your cloud destination right now.", 
            O.cloudTransferState = "error";
        } finally {
            O.cloudListingState = O.cloudTransferState, O.$applyAsync();
        }
    }
    function e() {
        return USER_AGENT.is.webkit && !USER_AGENT.is.chrome || USER_AGENT.is.firefox || O.video && !0 === O.video.demuxed || USER_AGENT.is_mobile;
    }
    function G(e) {
        e = e && e.url;
        if (e) try {
            var t, r = new URL(e);
            for (t of [ O.video.proxy_url, O.video.cf_proxy_url ]) if (t) {
                var n = new URL(t);
                if (r.origin === n.origin && r.pathname === n.pathname) return r.searchParams.get("url") || O.video.display_url;
            }
        } catch (e) {}
        return e;
    }
    function r(e) {
        var e = new URL(e, window.location.origin), t = new URL(O.video.cf_worker_origin || O.video.cf_proxy_url, window.location.origin), r = new URL(O.video.cf_proxy_url, window.location.origin), n = O.video.proxy_url ? new URL(O.video.proxy_url, window.location.origin) : null;
        return (e.origin === t.origin ? e : n && e.origin === n.origin && e.pathname === n.pathname ? (e.protocol = t.protocol, 
        e.hostname = t.hostname, e.port = t.port, e) : (r.protocol = t.protocol, r.hostname = t.hostname, 
        r.port = t.port, r.searchParams.set("type", "hls_segment"), r.searchParams.set("url", e.toString()), 
        r)).toString();
    }
    O.cloudTransferAvailable = function() {
        return Boolean(c(O.video && O.video.estimate_size) || c(O.video && O.video.duration));
    }, O.chooseCloudProvider = function(e) {
        !O.busy && [ "video_downloader", "google_drive", "dropbox", "onedrive" ].includes(e) && ([ "folders", "insufficient", "error" ].includes(O.cloudTransferState) && (O.cloudListingState = O.cloudTransferState), 
        O.cloudProvider = e, O.cloudWizardStep = 2, O.cloudPendingFolderUid = "video_downloader" === e ? "" : e, 
        O.cloudSelectedDestination = null, O.cloudTransferState = O.cloudListingState);
    }, O.selectCloudDestination = function(e) {
        [ "google_drive", "dropbox", "onedrive" ].includes(e) ? O.chooseCloudProvider(e) : O.cloudPendingFolderUid = e;
    }, O.backCloudWizard = function() {
        O.busy || O.cloudWizardStep <= 1 || (O.cloudWizardStep--, O.cloudSelectedDestination = null, 
        O.cloudTransferState = O.cloudListingState, O.googleDrive && O.googleDrive.editing && O.googleDrive.cancelSetup());
    }, O.confirmCloudDestination = function() {
        let t = O.cloudPendingFolderUid;
        if (t) {
            if ("dropbox" === t) {
                if (!O.dropbox || "idle" !== O.dropbox.state) return;
                if (O.dropbox.fixedDestination && (!O.dropbox.selected || "ready" !== O.dropbox.selected.availability)) return;
                O.cloudSelectedDestination = {
                    type: "dropbox",
                    uid: O.dropbox.fixedDestination ? O.dropbox.selected.uid : null,
                    name: O.dropbox.fixedDestination ? "Dropbox · App Folder" : "Dropbox"
                };
            } else if ("google_drive" === t) {
                if (!O.googleDrive || "idle" !== O.googleDrive.state || !O.googleDrive.selected || ![ "ready", "unconfigured", "attention_required" ].includes(O.googleDrive.selected.availability)) return;
                O.cloudSelectedDestination = {
                    type: "google_drive",
                    uid: O.googleDrive.selected.uid,
                    name: "Google Drive" + (O.googleDrive.selected.destination.name ? " · " + O.googleDrive.selected.destination.name : ""),
                    destination_revision: O.googleDrive.selected.destination.revision
                };
            } else if ("onedrive" === t) {
                if (!O.oneDrive || "idle" !== O.oneDrive.state || !O.oneDrive.selected || ![ "ready", "unconfigured", "attention_required" ].includes(O.oneDrive.selected.availability)) return;
                O.cloudSelectedDestination = {
                    type: "onedrive",
                    uid: O.oneDrive.selected.uid,
                    name: "OneDrive" + (O.oneDrive.selected.destination.name ? " · " + O.oneDrive.selected.destination.name : ""),
                    destination_revision: O.oneDrive.selected.destination.revision
                };
            } else if ("root" === t) O.cloudSelectedDestination = {
                uid: null,
                name: "My cloud",
                root: !0
            }; else {
                var e = O.cloudFolders.find(function(e) {
                    return e.uid === t;
                });
                if (!e) return;
                O.cloudSelectedDestination = {
                    uid: e.uid,
                    name: e.name,
                    root: !1
                };
            }
            O.cloudWizardStep = 3, O.cloudTransferState = "selected";
        }
    }, O.startCloudTransfer = function() {
        var e;
        if (!(!O.cloudSelectedDestination || O.busy || O.cloudTransferCompleted || O.cloudFilename && !O.cloudFilename.valid)) return t && t.hide(), 
        "dropbox" === O.cloudSelectedDestination.type ? O.dropbox.prepare() : "google_drive" === O.cloudSelectedDestination.type ? O.googleDrive.prepare() : "onedrive" === O.cloudSelectedDestination.type ? O.oneDrive.prepare() : (e = (O.video && O.video.variants || []).reduce(function(e, t) {
            return !e || Number(t.bandwidth || 0) > Number(e.bandwidth || 0) ? t : e;
        }, null), void O.downloadVariant(e, {
            cloudTransfer: !0,
            downloadMode: "mux"
        }));
    }, O.checkCloudAccess = async function() {
        if (!(O.cloudAuthChecking || O.busy || O.cloudTransferCompleted)) {
            O.cloudAuthChecking = !0;
            try {
                var e = await B.get("/api/me"), t = e && e.data && e.data.user;
                if (!t) throw new Error("User API returned an invalid response");
                O.dropbox && O.dropbox.setAccount(t), O.googleDrive && O.googleDrive.setAccount(t), 
                O.oneDrive && O.oneDrive.setAccount(t), t.plan ? await S() : (O.cloudAccessPrompt = "claim", 
                _());
            } catch (e) {
                O.dropbox && O.dropbox.setAccount(null), O.googleDrive && O.googleDrive.setAccount(null), 
                O.oneDrive && O.oneDrive.setAccount(null), (e && 401 === e.status ? (O.cloudAccessPrompt = "signin", 
                _) : (O.cloudTransferState = "error", O.cloudTransferError = "Unable to check your cloud access right now.", 
                x))();
            } finally {
                O.cloudAuthChecking = !1, O.$applyAsync();
            }
        }
    }, O.useValidatedCloudflare = function() {
        return O.cfPreviewValidated && !e();
    }, O.waitForCloudflareChoice = function() {
        return O.previewProbePending && !e();
    };
    function E() {
        var e = document.getElementById("vf-cloud-transfer-tip");
        e && window.bootstrap && window.bootstrap.Tooltip && new window.bootstrap.Tooltip(e, {
            title: function() {
                return e.getAttribute("data-title-" + (e.getAttribute("data-state") || "available")) || "";
            }
        });
    }
    O.init = function() {
        var e = localStorage.getItem("video_downloader:uid"), t = localStorage.getItem("video_downloader:download");
        O.initializing = !0, j(E), B.get("/api/video/" + e).then(function(e) {
            O.videos = e.data.data.videos || [];
            e = collect(O.videos).firstWhere("id", t);
            if (e) return O.selectVideo(e);
        }).finally(function() {
            O.initializing = !1;
        });
    }, O.urlFieldState = function() {
        return O.initializing || O.videoLoading ? "loading" : O.initializationError && !O.video ? "error" : "ready";
    }, O.urlText = function(e) {
        var t = document.querySelector("#hls-download-page .url-copy");
        return t && t.getAttribute("data-vf-" + e) || "";
    }, O.storyAdPlaying = !1;
    var s = O.adNotice = !1, d = O.adNoticeSeconds = null;
    function k() {
        var e = document.querySelector("#hls-download-page .media-tabs-section .vf-story");
        return e && e.vfStory;
    }
    function A(e) {
        return e.target && e.target.closest && e.target.closest("#hls-download-page .media-tabs-section");
    }
    function l() {
        var e;
        O.adNotice && (e = k(), O.adNoticeSeconds = e ? e.adRemaining() : null, d = j(l, 500));
    }
    document.addEventListener("vfstory:adbreakstart", function(e) {
        A(e) && (O.storyAdPlaying = !0, O.$applyAsync());
    }), document.addEventListener("vfstory:adbreakend", function(e) {
        A(e) && (O.storyAdPlaying = !1, O.adNotice = !1, d && j.cancel(d), s && (s = !1, 
        O.showMediaTab("preview")), O.$applyAsync());
    }), O.showMediaTab = function(e) {
        var t = k();
        if ("preview" === e && O.previewOpensInNewTab) return t && t.adPlaying ? void (O.adNotice || (O.adNotice = !0, 
        l())) : "ready" !== O.previewState() ? void 0 : (O.previewOpened = !0, O.recordSelectedPreview(), 
        void window.open(O.selectedPreviewSrc, "_blank", "noopener"));
        "preview" === e && t && t.adPlaying ? (s = !0, O.adNotice || (O.adNotice = !0, l())) : "preview" === (O.mediaTab = e) && (O.previewSeen = !0);
    }, O.previewState = function() {
        return O.video && O.selectedPreviewSrc && !O.previewProbePending ? "ready" : O.previewProbePending || O.initializing || O.videoLoading ? "preparing" : "unavailable";
    }, O.selectVideo = async function(e) {
        O.videoLoading = !0, u && u.abort(), O.selectedPreviewSrc = "", O.cfPreviewValidated = !1;
        var t = localStorage.getItem("video_downloader:uid");
        O.initializationError = "", O.video = null;
        try {
            var r = await B.get(e.worker_domain + "/api/video/" + t + "/" + e.id, {
                params: {
                    cf_worker_origin: CF_WORKER_DOMAIN || ""
                }
            });
            if (!r.data || "ok" !== r.data.status || !r.data.data || !r.data.data.video) throw new Error(r.data && r.data.message || "Unable to resolve video details from the source");
            O.video = r.data.data.video, O.videoUrl = O.video.url, O.variants = [], O.streamInfo = null, 
            a && j.cancel(a), a = null, O.videoUrlCopied = !1, O.copyToastVisible = !1, O.attentionTarget = "inspect", 
            O.downloadMode = null, O.proxyRestartReady = !1, X = null, O.selectedPreviewSrc = O.video.proxy_url, 
            (async n => {
                if (u && u.abort(), AUTO_CF_PREVIEW_CHECK && n.cf_proxy_url) {
                    let r = new AbortController;
                    u = r, O.previewProbePending = !0;
                    var e = setTimeout(function() {
                        r.abort();
                    }, 8e3);
                    try {
                        var o = n.cf_proxy_url, i = await v(o, r.signal);
                        if (!i.trimStart().startsWith("#EXTM3U")) throw new Error("Invalid playlist");
                        let e = o, t = i;
                        if (F(i)) {
                            var a = D(i, g(o), !1);
                            if (!a.length) throw new Error("No variant streams found");
                            e = a[0].url, t = null;
                        }
                        var s = await te(e, r.signal, t), d = await fetch(s.segments[0].url, {
                            signal: r.signal
                        });
                        if (!d.ok || /text\/html|application\/json/i.test(d.headers.get("Content-Type") || "")) throw new Error("First segment is unavailable");
                        var l = d.body && d.body.getReader();
                        if (!l) throw new Error("First segment has no body");
                        var c = await l.read();
                        if (await l.cancel(), c.done || !c.value || !c.value.byteLength) throw new Error("First segment is empty");
                        r.signal.aborted || O.video !== n || (O.selectedPreviewSrc = o, O.cfPreviewValidated = !0, 
                        O.$applyAsync());
                    } catch (e) {} finally {
                        clearTimeout(e), u === r && (u = null, O.previewProbePending = !1, O.$applyAsync());
                    }
                } else O.previewProbePending = !1;
            })(O.video), y || (y = !0, ne("download_page_opened"));
        } catch (e) {
            O.initializationError = e.data && e.data.message || e.message || "Unable to resolve video details from the source";
        } finally {
            O.videoLoading = !1, O.$evalAsync();
        }
    }, O.copyVideoUrl = async function() {
        if (O.video && O.video.url && !O.videoUrlCopied) try {
            await navigator.clipboard.writeText(O.video.display_url), ne("video_url_copied"), 
            O.videoUrlCopied = !0, O.copyToastVisible = !0, a && j.cancel(a), a = j(function() {
                O.copyToastVisible = !1;
            }, 2500), O.$applyAsync();
        } catch (e) {}
    };
    let K = null, U = 0, Y = new Map, Z = null, C = 6e4;
    function Q(e, t) {
        var r = new Error(e && e.error || "Video processor failed");
        return r.name = e && e.errorName || t || "WorkerError", e && e.errorStack && (r.workerStack = e.errorStack), 
        r.workerError = !0, r;
    }
    function J(t) {
        Y.forEach(function(e) {
            clearTimeout(e.timer), e.reject(t);
        }), Y.clear();
    }
    function ie(o, i, a, s, d) {
        return new Promise((e, t) => {
            if (Z) return t(Z);
            let r = U++;
            var n = setTimeout(() => {
                var e;
                Y.has(r) && (Y.delete(r), (e = new Error("The video processor stopped responding" + (d ? " (" + d + ")" : "") + ". Your browser may be low on memory — close other tabs and try again.")).name = "WorkerTimeout", 
                e.workerError = !0, q.note("worker_timeout", o + (d ? " " + d : "")), t(e));
            }, s);
            Y.set(r, {
                resolve: e,
                reject: t,
                timer: n
            });
            try {
                K.postMessage({
                    cmd: o,
                    args: Object.assign({}, i, {
                        messageId: r
                    })
                }, a || []);
            } catch (e) {
                Y.delete(r), clearTimeout(n), t(e);
            }
        });
    }
    let p = new Map;
    async function T(e, t, r, n) {
        t = await (async (e, t) => {
            if (p.has(e)) return p.get(e);
            var r;
            if ((t = await fetch(e, {
                signal: t
            })).ok) return r = await t.arrayBuffer(), r = await crypto.subtle.importKey("raw", r, "AES-CBC", !1, [ "decrypt" ]), 
            p.set(e, r), r;
            throw new Error("AES key fetch failed: " + t.status);
        })(t, n);
        return crypto.subtle.decrypt({
            name: "AES-CBC",
            iv: r
        }, t, e);
    }
    async function ae(r, n, o) {
        let i = new Array(r.length), a = 0, s = 0;
        var e = Math.min(Math.max(1, O.threads || 5), r.length, 10);
        return await Promise.all(Array.from({
            length: e
        }, () => (async () => {
            for (;a < r.length; ) {
                var e = a++, t = await ee(r[e], e, o);
                if (t.error) throw t.error;
                i[e] = t.data, s++, n(s, r.length);
            }
        })())), i;
    }
    async function ee(o, i, a) {
        let s = null;
        for (let n = 1; n <= m.attempts; n++) {
            let e = new AbortController, t = !1;
            var d = setTimeout(() => {
                t = !0, e.abort();
            }, m.timeoutMs), l = () => e.abort();
            if (a) {
                if (a.aborted) return clearTimeout(d), {
                    error: a.reason || new Error("Aborted")
                };
                a.addEventListener("abort", l, {
                    once: !0
                });
            }
            let r = null;
            try {
                var c = await fetch(o.url, {
                    signal: e.signal
                });
                if (c.ok) {
                    let e = await c.arrayBuffer();
                    return {
                        data: e = o.encKey ? await T(e, o.encKey, o.encIV ? (e => {
                            if (!e) return null;
                            var t = e.startsWith("0x") || e.startsWith("0X") ? e.slice(2) : e;
                            if (32 !== t.length) return null;
                            var r = new Uint8Array(16);
                            for (let e = 0; e < 16; e++) r[e] = parseInt(t.substr(2 * e, 2), 16);
                            return r;
                        })(o.encIV) : (e => {
                            var t = new Uint8Array(16);
                            let r = e;
                            for (let e = 15; 0 <= e; e--) t[e] = 255 & r, r = Math.floor(r / 256);
                            return t;
                        })(o.sn), a) : e
                    };
                }
                if (s = new Error(`Segment ${i + 1} HTTP ` + c.status), !m.retryStatuses.includes(c.status)) return {
                    error: s
                };
                r = c.headers && c.headers.get ? c.headers.get("retry-after") : null;
            } catch (e) {
                if (a && a.aborted) return {
                    error: e
                };
                s = t ? new Error(`Segment ${i + 1} HTTP 504 (timed out after ${Math.round(m.timeoutMs / 1e3)}s)`) : e;
            } finally {
                clearTimeout(d), a && a.removeEventListener("abort", l);
            }
            if (n < m.attempts) try {
                await ((n, o) => new Promise((e, t) => {
                    if (o && o.aborted) return t(o.reason || new Error("Aborted"));
                    let r = setTimeout(e, n);
                    o && o.addEventListener("abort", () => {
                        clearTimeout(r), t(o.reason || new Error("Aborted"));
                    }, {
                        once: !0
                    });
                }))(((e, t) => 0 < (t = Number(t)) ? Math.min(1e3 * t, 6e4) : (t = m.baseDelayMs * Math.pow(2, e - 1), 
                Math.min(t, m.maxDelayMs) + Math.random() * m.baseDelayMs * .5))(n, r), a);
            } catch (e) {
                return {
                    error: e
                };
            }
        }
        return {
            error: s
        };
    }
    var m = {
        attempts: 6,
        timeoutMs: 45e3,
        baseDelayMs: 1e3,
        maxDelayMs: 15e3,
        retryStatuses: [ 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524 ]
    };
    let I = 9e4;
    function se(e, t) {
        let r;
        var n = new Promise((e, t) => {
            r = setTimeout(() => {
                var e = new Error("Saving the file stalled — the browser stopped accepting data. Click Download to try again.");
                e.name = "WriteStallError", t(e);
            }, I);
        });
        return Promise.race([ e.write(t), n ]).finally(() => clearTimeout(r));
    }
    async function de(r, e, t, n, o) {
        K.postMessage({
            cmd: "INIT_STREAM",
            args: {
                totalDuration: e
            }
        });
        var i, a = Math.min(Math.max(1, O.threads || 5), 8);
        let s = [], d = 0;
        function l() {
            var e, t;
            d >= r.length || (e = d++, t = r[e], s.push(ee(t, e, o)));
        }
        for (let e = 0; e < a; e++) l();
        for (let e = 0; e < r.length; e++) {
            var c = await s.shift();
            if (c.error) throw c.error;
            c = c.data, c = (l(), i = e + 1, await ie("PUSH_TS_STREAM", {
                data: c
            }, [ c ], C, i ? "segment " + i : ""));
            0 < c.byteLength && await se(t, c), n(e + 1, r.length, "Downloading");
        }
    }
    async function v(e, t) {
        e = await fetch(e, {
            signal: t
        });
        if (e.ok) return e.text();
        throw new Error(`Playlist fetch failed: ${e.status} ` + e.statusText);
    }
    function g(e) {
        return e.substring(0, e.lastIndexOf("/") + 1);
    }
    function w(e, t) {
        return e ? e.startsWith("http://") || e.startsWith("https://") ? e : t + e : "";
    }
    function F(e) {
        return e.includes("#EXT-X-STREAM-INF");
    }
    function h(e) {
        for (var t, r = {}, n = /([A-Z0-9-]+)=("(?:[^"\\]|\\.)*"|[^,]*)/g; null !== (t = n.exec(e)); ) r[t[1]] = t[2];
        return r;
    }
    function le(e, t) {
        var r = O.video || {}, n = parseInt(r.quality) || 0, o = Number(r.estimate_size) || 0;
        return {
            url: e,
            media: t,
            bandwidth: 0,
            resolution: "",
            width: 0,
            height: n,
            bitrateLabel: "—",
            codecLabel: "",
            resLabel: n ? n + "p" : r.quality || "Source",
            estSizeMB: o ? (o / 1024 / 1024).toFixed(1) : null
        };
    }
    function D(e, n, t = !0) {
        var o = e.split("\n").map(e => e.trim()), i = [];
        for (let t = 0; t < o.length; t++) if (o[t].startsWith("#EXT-X-STREAM-INF:")) {
            var a = h(o[t].slice("#EXT-X-STREAM-INF:".length));
            let r = "";
            for (let e = t + 1; e < o.length; e++) if (o[e] && !o[e].startsWith("#")) {
                r = o[e];
                break;
            }
            if (r) {
                var s = parseInt(a.BANDWIDTH || "0"), d = (a.RESOLUTION || "").replace(/"/g, ""), a = (a.CODECS || "").replace(/"/g, "");
                let e = 0, t = 0;
                var l = d.split("x");
                2 === l.length && (e = parseInt(l[0]), t = parseInt(l[1])), i.push({
                    url: w(r, n),
                    bandwidth: s,
                    resolution: d,
                    width: e,
                    height: t,
                    bitrateLabel: (l = s) ? 1e6 <= l ? (l / 1e6).toFixed(1) + " Mbps" : Math.round(l / 1e3) + " kbps" : "?",
                    codecLabel: (e => {
                        var t;
                        return e ? (t = e.includes("hvc1") || e.includes("hev1") ? "H.265" : e.includes("av01") ? "AV1" : e.includes("avc1") ? "H.264" : "video", 
                        (e = e.includes("ac-3") || e.includes("ec-3") ? "AC-3" : e.includes("mp4a") ? "AAC" : "") ? t + " + " + e : t) : "";
                    })(a),
                    resLabel: t ? t + "p" : d || "?"
                });
            }
        }
        return t && i.sort((e, t) => t.bandwidth - e.bandwidth), i;
    }
    async function te(e, t, r) {
        r = r || await v(e, t);
        if (!r.trimStart().startsWith("#EXTM3U")) throw new Error("Invalid media playlist");
        var n = g(e), o = r.split("\n").map(e => e.trim());
        let i = 0, a = !1, s = null, d = null, l = null;
        var c = [];
        let u = 0;
        t = o.find(e => e.startsWith("#EXT-X-MEDIA-SEQUENCE:"));
        t && (u = parseInt(t.split(":")[1]) || 0);
        for (let e = 0; e < o.length; e++) {
            var f, p, m = o[e];
            m.startsWith("#EXT-X-MAP:") ? (f = (h(m.slice("#EXT-X-MAP:".length)).URI || "").replace(/"/g, "")) && (s = w(f, n), 
            a = !0) : m.startsWith("#EXT-X-KEY:") ? "AES-128" === (p = ((f = h(m.slice("#EXT-X-KEY:".length))).METHOD || "").replace(/"/g, "")) ? (d = w((f.URI || "").replace(/"/g, ""), n), 
            l = (f.IV || "").replace(/"/g, "") || null) : "NONE" === p && (d = null, l = null) : m.startsWith("#EXTINF:") ? i += parseFloat(m.substring(8).split(",")[0]) || 0 : m && !m.startsWith("#") && (c.push({
                url: w(m, n),
                sn: u,
                encKey: d,
                encIV: l
            }), u++);
        }
        if (c.length) return {
            segments: c,
            totalDuration: i,
            isFmp4: a,
            initSegmentUrl: s,
            encrypted: !!d,
            playlistText: r
        };
        throw new Error("No segments found in media playlist");
    }
    function re(e) {
        O.status = e, q.step(e);
    }
    function ne(e, t) {
        var r = O.streamInfo || {}, r = Object.assign({
            ext: (O.video || {}).ext || "hls",
            duration: r.duration || null
        }, t || {});
        "transfer_start" === e ? o.set(r.download_mode, Date.now()) : "transfer_end" !== e && "transfer_fail" !== e || !o.has(r.download_mode) || (r.time_spent = Math.max(0, Math.round((Date.now() - o.get(r.download_mode)) / 1e3)), 
        o.delete(r.download_mode)), "download_start" === e ? i = Date.now() : "download_end" === e && null !== i && (r.time_spent = Math.max(0, Math.round((Date.now() - i) / 1e3)), 
        i = null), n.reportStat(e, O.video, r);
    }
    O.reportTransferStat = function(e, t, r) {
        ne(e, Object.assign({}, r || {}, {
            download_mode: t
        }));
    }, O.resTagClass = function(e) {
        return 2160 <= e.height ? "tag-4k" : 1080 <= e.height ? "tag-1080" : 720 <= e.height ? "tag-720" : "tag-other";
    }, O.analyse = async function() {
        if (!(O.busy || O.cloudTransferCompleted || O.waitForCloudflareChoice())) {
            O.attentionTarget = null, O.downloadStarted = !1, O.downloadMode = null, O.proxyRestartReady = !1, 
            X = null, O.busy = !0, O.isError = !1, O.variants = [], O.streamInfo = null, O.progress = 0, 
            re("Fetching playlist…");
            var t = async e => {
                var t = await v(e), r = g(e);
                if (F(t)) {
                    r = D(t, r);
                    if (!r.length) throw new Error("No variant streams found in master playlist");
                    re("Reading stream info from first variant…"), O.$apply();
                    var n = await Promise.all(r.map(async t => {
                        try {
                            return {
                                variant: t,
                                media: await te(t.url)
                            };
                        } catch (e) {
                            return t.fetchFailed = !0, {
                                variant: t,
                                error: e
                            };
                        }
                    })), o = n.find(e => e.media);
                    if (!o) throw n.map(e => e.error).filter(Boolean).pop() || new Error("No playable variant streams found");
                    var i, {segments: n, totalDuration: a, isFmp4: o, encrypted: s} = o.media;
                    for (i of r) i.estSizeMB = 0 < a ? (i.bandwidth / 8 * a / 1024 / 1024).toFixed(1) : null;
                    O.streamInfo = {
                        isFmp4: o,
                        encrypted: s,
                        segCount: n.length,
                        duration: a
                    }, O.variants = r, O.busy = !1, O.attentionTarget = "download", ne("inspect_completed"), 
                    re(`Found ${r.length} quality option${1 < r.length ? "s" : ""} — choose one to download`);
                } else {
                    var o = await te(e, void 0, t), {segments: s, totalDuration: n, isFmp4: r, encrypted: t} = o, r = (O.streamInfo = {
                        isFmp4: r,
                        encrypted: t,
                        segCount: s.length,
                        duration: n
                    }, O.busy = !1, O.attentionTarget = "download", ne("inspect_completed"), navigator.userActivation), t = !r || r.isActive;
                    "function" != typeof window.showSaveFilePicker || t ? (O.$apply(), await O.downloadVariant({
                        url: e
                    }, {
                        media: o
                    })) : (O.variants = [ le(e, o) ], re("Stream ready — click Download to choose where to save it"));
                }
            }, r = O.useValidatedCloudflare(), n = r ? O.video.cf_proxy_url : O.videoUrl;
            try {
                await t(n);
            } catch (e) {
                r && (O.cfPreviewValidated = !1, O.selectedPreviewSrc = O.video.proxy_url);
                r = O.video && O.video.proxy_url;
                if (r && r !== n) {
                    re("Primary URL failed — retrying with proxy…"), O.$apply();
                    try {
                        await t(r);
                    } catch (e) {
                        O.isError = !0, O.busy = !1, O.attentionTarget = "inspect", ne("inspect_fail", {
                            error_message: e.message || "Request failed"
                        }), re("Error: " + e.message);
                    }
                } else O.isError = !0, O.busy = !1, O.attentionTarget = "inspect", ne("inspect_fail", {
                    error_message: e.message || "Request failed"
                }), re("Error: " + e.message);
            }
            O.$apply();
        }
    }, O.restartWithCloudflareProxy = function() {
        if (!O.cloudTransferCompleted && O.video && O.video.cf_proxy_url && "mux" !== O.downloadMode) {
            var e = H && H.media ? {
                variant: H.variant,
                media: H.media
            } : X;
            if (e && e.media) return H && (H.cancelled = !0, H.controller.abort()), O.busy = !1, 
            re("Restarting download through the Data Center proxy…"), O.downloadVariant(e.variant, {
                media: (e = e.media, Object.assign({}, e, {
                    initSegmentUrl: e.initSegmentUrl ? r(e.initSegmentUrl) : null,
                    segments: e.segments.map(function(e) {
                        return Object.assign({}, e, {
                            url: r(e.url),
                            encKey: e.encKey ? r(e.encKey) : null
                        });
                    })
                })),
                downloadMode: "cloudflare_proxy"
            });
        }
    }, O.downloadVariant = async function(u, r) {
        if (!(u && u.fetchFailed || O.busy || O.cloudTransferCompleted || O.waitForCloudflareChoice())) {
            r = r || {}, O.attentionTarget = null;
            var n = r.downloadMode || (e() ? "mux" : O.useValidatedCloudflare() ? "cloudflare_proxy" : "direct");
            if (O.downloadStarted = !0, O.downloadMode = n, O.proxyRestartReady = !1, O.busy = !0, 
            O.isError = !1, O.progress = 0, O.muxFallbackActive = !1, r.cloudTransfer || ne("download_start", {
                download_mode: n
            }), r.cloudTransfer) {
                O.cloudSavedFileUid = null, O.cloudSavedFileUrl = null, O.cloudLibraryUrl = null;
                let t = localStorage.getItem("video_downloader:uid"), r = localStorage.getItem("video_downloader:download"), n = (O.video.worker_domain || window.location.origin).replace(/\/+$/, ""), o, i = !1, a = !1, s = function(e) {
                    O.$$phase || O.$root.$$phase ? e() : O.$apply(e);
                }, d = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(function(e) {
                    return e.toString(16).padStart(2, "0");
                }).join(""), l = (O.muxServerActive = !0, O.muxIndeterminate = !0, re("Connecting for cloud transfer…"), 
                function(e, t) {
                    if (!i && (i = !0, s(function() {
                        O.busy = !1, O.muxServerActive = !1, O.muxIndeterminate = !1, O.isError = !!e, e ? (ne("transfer_fail", {
                            download_mode: "video_downloader",
                            error_message: e.message
                        }), re("Cloud transfer failed: " + e.message)) : (O.progress = 100, O.cloudTransferCompleted = !0, 
                        O.attentionTarget = null, ne("transfer_end", {
                            download_mode: "video_downloader"
                        }), O.cloudSavedFileUid = t && t.file_uid, O.cloudSavedFileUrl = t && t.file_url, 
                        O.cloudLibraryUrl = O.cloudSelectedDestination.uid ? "/cloud/folder/" + encodeURIComponent(O.cloudSelectedDestination.uid) : "/cloud", 
                        re("Saved to " + O.cloudSelectedDestination.name + "."), O.cloudCompletion = {
                            provider: "video_downloader",
                            filename: t.filename,
                            url: O.cloudLibraryUrl,
                            message: O.status
                        }, W.play("sound/success.mp3"));
                    }), o)) try {
                        o.close();
                    } catch (e) {}
                }), c = async function() {
                    if (!a) {
                        a = !0, ne("transfer_start", {
                            download_mode: "video_downloader"
                        });
                        try {
                            var e = (await B.post(n + "/api/cloud-transfer/" + encodeURIComponent(t) + "/" + encodeURIComponent(r), {
                                source_url: u && u.uri || O.video.display_url,
                                folder_uid: O.cloudSelectedDestination.uid,
                                filename_base: O.cloudFilename && O.cloudFilename.value,
                                progress_channel: d,
                                run_id: q.runId()
                            }, {
                                withCredentials: !0
                            })).data;
                            if (!e || "ok" !== e.status || !e.data || "cloud" !== e.data.destination) throw new Error(e && e.message || "Cloud transfer did not complete. Please try again.");
                            l(null, e.data);
                        } catch (e) {
                            l(new Error(e.data && (e.data.message || e.data.error) || e.message || "Request failed"));
                        }
                    }
                };
                try {
                    (o = adonis.Ws(n.replace(/^https/, "wss").replace(/^http/, "ws"))).on("open", function() {
                        var e = o.subscribe("download:" + d);
                        e.on("progress", function(e) {
                            i || s(function() {
                                O.muxIndeterminate = !!e.indeterminate, O.progress = e.pct || 1, re((e.phase || "Processing…") + (e.pct ? " (" + e.pct + "%)" : ""));
                            });
                        }), e.on("ready", c), e.on("error", c);
                    }), o.on("error", c), o.connect(), j(c, 1e3);
                } catch (e) {
                    await c();
                }
            } else {
                if ("mux" === n) {
                    var o = localStorage.getItem("video_downloader:uid"), i = localStorage.getItem("video_downloader:download");
                    if (o && i) return q.setContext({
                        phase: "server_mux",
                        variant_url: G(u)
                    }), void V(o, i, G(u));
                }
                o = {
                    cancelled: !1,
                    controller: new AbortController,
                    media: null,
                    variant: u
                };
                H = o;
                let t = null, e = null;
                i = u.url || O.videoUrl;
                var a, s, d, l, c, f, p = oe.derive(O.video, "", i);
                if ("function" == typeof window.showSaveFilePicker) try {
                    re("Choose where to save the video…"), O.$evalAsync();
                    var m = await window.showSaveFilePicker({
                        suggestedName: p,
                        types: [ {
                            description: "MP4 Video",
                            accept: {
                                "video/mp4": [ ".mp4" ]
                            }
                        } ]
                    });
                    t = await m.createWritable(), e = m.name;
                } catch (e) {
                    if ("AbortError" === e.name) return q.endRun(), H === o && (H = null), O.busy = !1, 
                    void O.$apply();
                    if ("SecurityError" === e.name) return q.endRun(), H === o && (H = null), !O.variants.length && r.media && (O.variants = [ le(u.url, r.media) ]), 
                    O.busy = !1, O.downloadStarted = !1, O.attentionTarget = "download", re("Click Download to choose where to save the video"), 
                    void O.$evalAsync();
                }
                if (!t && void 0 !== window.streamSaver) try {
                    t = (e => {
                        let t = streamSaver.createWriteStream(e).getWriter();
                        return {
                            write: e => t.write(e instanceof ArrayBuffer ? new Uint8Array(e) : e),
                            close: () => t.close(),
                            abort: e => t.abort(e)
                        };
                    })(p);
                } catch (e) {}
                try {
                    K && ((f = new Error("Download cancelled")).name = "AbortError", J(f), K.terminate()), 
                    Z = null, f = new Blob([ `\nimportScripts('${atob("aHR0cHM6Ly9jZG4uanNkZWxpdnIubmV0L25wbS9tdXguanNANi4zLjAvZGlzdC9tdXguanM=")}');\n\n// Fragment store — mirrors fetchv web-worker.js fragments object\nconst frags = { video: [], audio: [] };\n\n// ── Streaming mode state ─────────────────────────────────────────────────────\n// Used by INIT_STREAM / PUSH_TS_STREAM — one segment at a time, no full-file\n// accumulation, so RAM stays proportional to concurrency × segment-size.\nlet _streamTx = null;\nlet _streamChunks = [];\nlet _streamMsgId = null;\nlet _streamTotal = 0;      // totalDuration passed with INIT_STREAM\nlet _streamFirstPush = false;\n\n// Every command runs through this wrapper. handleMessage is async, so a throw\n// inside it (e.g. a mux.js RangeError on a corrupt segment, or an ArrayBuffer\n// allocation failure) becomes a rejected promise, which does NOT fire the\n// page's worker.onerror. Without this the page waits for a reply forever.\nfunction describeError(err) {\n    return {\n        error: (err && err.message) || String(err),\n        errorName: (err && err.name) || 'Error',\n        errorStack: err && err.stack ? String(err.stack).slice(0, 2000) : null,\n    };\n}\nfunction replyError(err, messageId) {\n    const detail = describeError(err);\n    if (messageId !== undefined && messageId !== null) {\n        postMessage({ type: 'response', response: Object.assign({ messageId: messageId }, detail) });\n    } else {\n        postMessage({ type: 'fatal', response: detail });\n    }\n}\nself.onunhandledrejection = function (event) {\n    event.preventDefault();\n    replyError(event.reason, null);\n};\nonmessage = function (e) {\n    const args = (e.data && e.data.args) || {};\n    // PUSH_TS_STREAM leaves its id in _streamMsgId until the 'done' event fires;\n    // take it back so a later 'done' cannot answer a request we already failed.\n    handleMessage(e).catch(function (err) {\n        const messageId = args.messageId !== undefined ? args.messageId : _streamMsgId;\n        _streamMsgId = null;\n        _streamChunks = [];\n        replyError(err, messageId);\n    });\n};\n\nasync function handleMessage(e) {\n    const { cmd, args } = e.data;\n\n    if (cmd === 'PUSH') {\n        // Each frag: { type:'main'|'audio', sn, data:ArrayBuffer }\n        (args.frag.type === 'audio' ? frags.audio : frags.video).push(args.frag);\n        return;\n    }\n\n    if (cmd === 'CLEAR') {\n        frags.video.length = 0;\n        frags.audio.length = 0;\n        return;\n    }\n\n    if (cmd === 'FLUSH') {\n        const { isFmp4, initSegment, totalDuration, messageId } = args;\n        // Sort by sequence number before muxing (mirrors fetchv sort step)\n        frags.video.sort((a, b) => a.sn - b.sn);\n        frags.audio.sort((a, b) => a.sn - b.sn);\n\n        try {\n            const result = isFmp4\n                ? concatFmp4(initSegment, frags.video)\n                : await muxTs(frags.video);\n\n            // Fix the duration in mvhd/tkhd/mdhd boxes before sending back.\n            // mux.js and fMP4 init segments both write 0xFFFFFFFF (~13h) as duration.\n            // We patch all three box types in-place using the real playlist duration.\n            fixMp4Duration(result, totalDuration);\n\n            // Transfer the ArrayBuffer (zero-copy) back to main thread\n            postMessage({ type: 'response', response: { result, messageId } }, [result]);\n        } catch (err) {\n            replyError(err, messageId);\n        }\n    }\n\n    // ── Streaming mode ─────────────────────────────────────────────────────\n    // INIT_STREAM creates a persistent Transmuxer.  PUSH_TS_STREAM feeds one\n    // raw TS segment and returns the muxed output immediately so the main\n    // thread can write it straight to disk before fetching the next segment.\n    // Peak RAM = concurrency × avg-segment-size  (not total-file-size).\n    // ────────────────────────────────────────────────────────────────────────\n    if (cmd === 'INIT_STREAM') {\n        _streamChunks = [];\n        _streamMsgId = null;\n        _streamTotal = args.totalDuration || 0;\n        _streamFirstPush = true;\n\n        _streamTx = new muxjs.mp4.Transmuxer();\n\n        _streamTx.on('data', seg => {\n            if (seg.initSegment && seg.initSegment.byteLength > 0)\n                _streamChunks.push(new Uint8Array(seg.initSegment));\n            if (seg.data && seg.data.byteLength > 0)\n                _streamChunks.push(new Uint8Array(seg.data));\n        });\n\n        _streamTx.on('done', () => {\n            const mid = _streamMsgId;\n            if (mid === null) return;\n            const local = _streamChunks;\n            _streamChunks = [];\n            _streamMsgId = null;\n\n            const total = local.reduce((s, c) => s + c.byteLength, 0);\n            if (total === 0) {\n                postMessage({ type: 'response', response: { result: new ArrayBuffer(0), messageId: mid } });\n                return;\n            }\n            const out = new Uint8Array(total);\n            let off = 0;\n            for (const c of local) { out.set(c, off); off += c.byteLength; }\n\n            // First flush returns ftyp+moov — patch duration while still in worker\n            if (_streamFirstPush && _streamTotal > 0) {\n                fixMp4Duration(out.buffer, _streamTotal);\n                _streamFirstPush = false;\n            }\n            postMessage({ type: 'response', response: { result: out.buffer, messageId: mid } }, [out.buffer]);\n        });\n\n        _streamTx.on('error', err => {\n            const mid = _streamMsgId;\n            if (mid === null) return;\n            _streamChunks = [];\n            _streamMsgId = null;\n            postMessage({ type: 'response', response: { error: 'Transmuxer stream error: ' + (err.message || err), messageId: mid } });\n        });\n        return;\n    }\n\n    if (cmd === 'PUSH_TS_STREAM') {\n        const { data, messageId } = args;\n        _streamChunks = [];        // reset buffer for this segment\n        _streamMsgId = messageId;\n        if (!_streamTx) throw new Error('Transmuxer was not initialised');\n        _streamTx.push(new Uint8Array(data));\n        _streamTx.flush();         // synchronously fires done → postMessage result\n        if (_streamMsgId === messageId) {\n            // 'done' never fired: answer anyway so the page cannot wait forever.\n            _streamMsgId = null;\n            _streamChunks = [];\n            throw new Error('Transmuxer produced no output event for this segment');\n        }\n        return;\n    }\n};\n\n// ── ISO BMFF duration patcher ──────────────────────────────────────────────\n// Walks the MP4 box tree and patches duration fields in mvhd, tkhd, and mdhd.\n// This fixes the classic "13:15:22" bug from mux.js setting duration=0xFFFFFFFF.\n//\n//  Box offsets (FullBox = 8-byte header + 4-byte version/flags):\n//   mvhd v0: timescale @ +20, duration @ +24\n//   mvhd v1: timescale @ +28, duration @ +32 (8 bytes)\n//   tkhd v0: duration  @ +28  (no own timescale — uses movie timescale)\n//   tkhd v1: duration  @ +36\n//   mdhd v0: timescale @ +20, duration @ +24\n//   mdhd v1: timescale @ +28, duration @ +32 (8 bytes)\nfunction fixMp4Duration(buffer, totalSeconds) {\n    if (!totalSeconds || totalSeconds <= 0) return;\n    const view = new DataView(buffer);\n    let movieTimescale = 0;\n\n    // Pass 1 — find mvhd, read + patch movie timescale\n    walkBoxes(view, 0, buffer.byteLength, (type, off) => {\n        if (type !== 'mvhd') return;\n        const ver = view.getUint8(off + 8);\n        const tsOff  = ver === 0 ? off + 20 : off + 28;\n        const durOff = tsOff + 4;\n        movieTimescale = view.getUint32(tsOff);\n        if (!movieTimescale) return;\n        const dur = Math.min(Math.round(totalSeconds * movieTimescale), 0x7FFFFFFF);\n        if (ver === 0) {\n            view.setUint32(durOff, dur);\n        } else {\n            view.setUint32(durOff,     0);    // high 32 bits\n            view.setUint32(durOff + 4, dur);   // low  32 bits\n        }\n    });\n\n    // Pass 2 — patch tkhd (movie timescale) and mdhd (own timescale)\n    walkBoxes(view, 0, buffer.byteLength, (type, off) => {\n        if (type === 'tkhd' && movieTimescale) {\n            const ver    = view.getUint8(off + 8);\n            const durOff = ver === 0 ? off + 28 : off + 36;\n            const dur    = Math.min(Math.round(totalSeconds * movieTimescale), 0x7FFFFFFF);\n            if (ver === 0) view.setUint32(durOff, dur);\n            else { view.setUint32(durOff, 0); view.setUint32(durOff + 4, dur); }\n        }\n        if (type === 'mdhd') {\n            const ver    = view.getUint8(off + 8);\n            const tsOff  = ver === 0 ? off + 20 : off + 28;\n            const ts     = view.getUint32(tsOff);\n            if (!ts) return;\n            const durOff = tsOff + 4;\n            const dur    = Math.min(Math.round(totalSeconds * ts), 0x7FFFFFFF);\n            if (ver === 0) view.setUint32(durOff, dur);\n            else { view.setUint32(durOff, 0); view.setUint32(durOff + 4, dur); }\n        }\n    });\n}\n\nconst CONTAINER_BOXES = new Set(['moov','trak','mdia','minf','stbl','mvex','udta','meta']);\n\nfunction walkBoxes(view, start, end, cb) {\n    let off = start;\n    while (off < end - 8) {\n        const size = view.getUint32(off);\n        if (size < 8 || off + size > end) break;\n        const type = String.fromCharCode(\n            view.getUint8(off+4), view.getUint8(off+5),\n            view.getUint8(off+6), view.getUint8(off+7)\n        );\n        cb(type, off, size);\n        if (CONTAINER_BOXES.has(type)) walkBoxes(view, off + 8, off + size, cb);\n        off += size;\n    }\n}\n\n// ── fMP4 path ──────────────────────────────────────────────────────────────\n// HLS fMP4 segments are already valid ISO BMFF boxes (moof + mdat).\n// Prepend the initSegment (ftyp + moov) and concatenate — no remux needed.\n// This is exactly what fetchv's fmp4-muxer.js does conceptually.\nfunction concatFmp4(initSegment, frags) {\n    const parts = [];\n    if (initSegment) parts.push(new Uint8Array(initSegment));\n    for (const f of frags) parts.push(new Uint8Array(f.data));\n\n    const total = parts.reduce((s, p) => s + p.byteLength, 0);\n    const out = new Uint8Array(total);\n    let off = 0;\n    for (const p of parts) { out.set(p, off); off += p.byteLength; }\n    return out.buffer;\n}\n\n// ── MPEG-TS path ───────────────────────────────────────────────────────────\n// Feed raw TS buffers through mux.js. Mirrors fetchv's hls-muxer.js role.\n// mux.js produces:  initSegment (ftyp+moov)  +  N×(moof+mdat)\nfunction muxTs(frags) {\n    return new Promise((resolve, reject) => {\n        const tx = new muxjs.mp4.Transmuxer();\n        const chunks = [];\n        let initWritten = false;\n\n        tx.on('data', seg => {\n            if (!initWritten && seg.initSegment && seg.initSegment.byteLength > 0) {\n                chunks.push(new Uint8Array(seg.initSegment));\n                initWritten = true;\n            }\n            if (seg.data && seg.data.byteLength > 0) {\n                chunks.push(new Uint8Array(seg.data));\n            }\n            postMessage({ type: 'progress', response: { muxedChunks: chunks.length } });\n        });\n\n        tx.on('done', () => {\n            const total = chunks.reduce((s, c) => s + c.byteLength, 0);\n            const out = new Uint8Array(total);\n            let off = 0;\n            for (const c of chunks) { out.set(c, off); off += c.byteLength; }\n            resolve(out.buffer);\n        });\n\n        tx.on('error', err => reject(new Error('mux.js: ' + (err.message || err))));\n\n        for (const f of frags) {\n            tx.push(new Uint8Array(f.data));\n        }\n        tx.flush();\n    });\n}` ], {
                        type: "text/javascript"
                    }), f = URL.createObjectURL(f), K = new Worker(f), URL.revokeObjectURL(f), K.onmessage = function(e) {
                        var {type: e, response: t} = e.data;
                        "progress" !== e && ("fatal" === e ? (Z = Q(t, "WorkerError"), q.note("worker_fatal", Z.name + ": " + Z.message), 
                        J(Z)) : "response" === e && (e = Y.get(t.messageId)) && (Y.delete(t.messageId), 
                        clearTimeout(e.timer), t.error ? e.reject(Q(t)) : e.resolve(t.result)));
                    }, K.onerror = function(e) {
                        Z = Q({
                            error: "Video processor crashed: " + (e.message || "unknown error"),
                            errorName: "WorkerCrash"
                        }), q.note("worker_crash", e.message || "unknown error"), J(Z);
                    }, K.onmessageerror = function() {
                        J(Z = Q({
                            error: "Video processor could not read a message",
                            errorName: "WorkerMessageError"
                        }));
                    }, K.postMessage({
                        cmd: "CLEAR",
                        args: {}
                    });
                    var v = r.media || u.media || await te(u.url), {segments: g, totalDuration: w, isFmp4: h, initSegmentUrl: y, encrypted: b} = v, _ = (o.media = v, 
                    X = {
                        variant: u,
                        media: v
                    }, O.proxyRestartReady = !0, q.setContext({
                        phase: "fetch_segments",
                        sink: t ? e ? "fs_access" : "streamsaver" : "blob",
                        variant_url: u.url || O.videoUrl,
                        segments_total: g.length,
                        segments_done: 0,
                        is_fmp4: h,
                        encrypted: b,
                        total_duration: w
                    }), q.setPlaylist(u.url || O.videoUrl, v.playlistText), h ? "fMP4/CMAF" : "MPEG-TS"), x = b ? " 🔒 AES-128" : "", S = (re(`${g.length} segments · ${w.toFixed(1)}s · ${_}${x} — downloading…`), 
                    O.streamInfo = {
                        isFmp4: h,
                        encrypted: b,
                        segCount: g.length,
                        duration: w
                    }, O.$apply(), (e, t, r) => {
                        q.setContext({
                            segments_done: e,
                            phase: "fetch_segments"
                        }), O.progress = Math.min(Math.round(e / t * 95) + 2, 97), re(`${r || "Downloading"}… ${e} / ${t} segments`), 
                        O.$apply();
                    });
                    if (t) try {
                        if (h) {
                            {
                                var E = g;
                                var k = y;
                                var A = t;
                                var U = S;
                                var C = o.controller.signal;
                                if (k) {
                                    k = await fetch(k, {
                                        signal: C
                                    });
                                    if (!k.ok) throw new Error("Init segment fetch failed: " + k.status);
                                    await A.write(await k.arrayBuffer());
                                }
                                var T = Math.min(Math.max(1, O.threads || 5), 8);
                                let r = [], n = 0;
                                function I() {
                                    var e, t;
                                    n >= E.length || (e = n++, t = E[e], r.push(ee(t, e, C)));
                                }
                                for (let e = 0; e < T; e++) I();
                                for (let e = 0; e < E.length; e++) {
                                    var F = await r.shift();
                                    if (F.error) throw F.error;
                                    F = F.data;
                                    I(), await se(A, F), U(e + 1, E.length, "Downloading & writing");
                                }
                            }
                            await 0;
                        } else await de(g, w, t, S, o.controller.signal);
                        q.setContext({
                            phase: "writable_close"
                        }), re("Finishing the file…"), O.$apply();
                        var $ = t, N = (t = null, await (e => {
                            let t;
                            var r = new Promise(e => {
                                t = setTimeout(() => e(!1), 12e4);
                            }), n = Promise.resolve().then(() => e.close()).then(() => !0);
                            return n.then(() => {
                                O.busy || q.note("close_finished", "writable.close() resolved");
                            }, e => q.note("close_failed", e && e.message)), Promise.race([ n, r ]).finally(() => clearTimeout(t));
                        })($));
                        O.progress = 100, N ? re(`Done — saved to '${e || p}'`) : (re(`All segments saved. Your browser is still finishing '${e || p}' — ` + "check your downloads in a minute. If the file is missing, click Download to try again."), 
                        q.report("stall", null, {
                            phase: "writable_close",
                            error_name: "CloseStall",
                            error_message: "writable.close() did not finish within " + Math.round(120) + "s"
                        })), ne("download_end", {
                            download_mode: n
                        }), W.play("sound/success.mp3");
                    } catch (e) {
                        if (t) {
                            try {
                                await t.abort();
                            } catch (e) {}
                            t = null;
                        }
                        throw e;
                    } else {
                        re("Warning: Streaming save unavailable in this browser. All segments will be buffered in RAM — files above ~400 MB may crash the tab."), 
                        O.$apply(), await new Promise(e => setTimeout(e, 2500));
                        let e = null;
                        if (h && y) {
                            var D = await fetch(y, {
                                signal: o.controller.signal
                            });
                            if (!D.ok) throw new Error("Init segment fetch failed: " + D.status);
                            e = await D.arrayBuffer();
                        }
                        var M = await ae(g, (e, t) => {
                            O.progress = Math.round(e / t * 75), re(`Downloading… ${e} / ${t} segments`), O.$apply();
                        }, o.controller.signal);
                        q.setContext({
                            phase: "mux_flush"
                        }), re("Pushing fragments to mux worker…"), O.progress = 78, O.$apply();
                        for (let e = 0; e < M.length; e++) {
                            R = void 0;
                            var R = {
                                type: "main",
                                sn: g[e].sn,
                                data: M[e]
                            };
                            if (Z) throw Z;
                            K.postMessage({
                                cmd: "PUSH",
                                args: {
                                    frag: R
                                }
                            }, [ R.data ]);
                        }
                        re(h ? "Assembling fragmented MP4…" : "Muxing MPEG-TS → MP4 (worker)…"), O.progress = 82, 
                        O.$apply();
                        l = h, c = e;
                        var z = await ie("FLUSH", {
                            isFmp4: l,
                            initSegment: c,
                            totalDuration: w
                        }, null, 3e5, "assembling MP4"), L = (O.progress = 100, new Blob([ z ], {
                            type: "video/mp4"
                        }));
                        let t = URL.createObjectURL(L);
                        var P = document.createElement("a");
                        P.style.display = "none", P.href = t, P.download = p, document.body.appendChild(P), 
                        P.click(), document.body.removeChild(P), setTimeout(() => URL.revokeObjectURL(t), 15e3), 
                        re(`Done — ${(L.size / 1024 / 1024).toFixed(2)} MB — saving…`), ne("download_end", {
                            download_mode: n
                        }), W.play("sound/success.mp3");
                    }
                    O.busy = !1;
                } catch (e) {
                    if (t) try {
                        await t.abort();
                    } catch (e) {}
                    o.cancelled || e && "AbortError" === e.name || (o.controller.abort(), a = /^Segment \d+ (?:returned )?HTTP \d+/.test(e.message) || /^Init segment fetch failed/.test(e.message), 
                    s = localStorage.getItem("video_downloader:uid"), d = localStorage.getItem("video_downloader:download"), 
                    q.report("download_fail", e, {
                        download_mode: n
                    }), "direct" === n && a && s && d ? (ne("download_fail", {
                        download_mode: "direct",
                        error_message: e.message
                    }), q.resume("server mux fallback"), q.setContext({
                        download_mode: "mux",
                        phase: "server_mux"
                    }), O.isError = !1, O.busy = !0, V(s, d, G(u), e.message), O.$apply()) : (O.isError = !0, 
                    O.busy = !1, re("Error: " + e.message), ne("download_fail", {
                        download_mode: n,
                        error_message: e.message
                    })));
                } finally {
                    H === o && (H = null, O.muxServerActive || (O.busy = !1)), O.muxServerActive || O.busy || q.endRun(), 
                    O.$applyAsync();
                }
                function V(t, r, e, n) {
                    function o(e) {
                        O.$$phase || O.$root.$$phase ? e() : O.$apply(e);
                    }
                    let i = n ? "Automatic retry — " : "";
                    re(n ? "Direct download interrupted (" + n + "). Retrying on server…" : "Connecting to server…"), 
                    O.progress = 1, O.muxServerActive = !0, O.muxFallbackActive = !!n, O.muxIndeterminate = !0, 
                    O.downloadMode = "mux", O.proxyRestartReady = !1;
                    var a = O.video.worker_domain.replace(/^https/, "wss").replace(/^http/, "ws");
                    let s = adonis.Ws(a), d = O.video.worker_domain + "/api/mux-proxy/" + t + "/" + r + "?source_url=" + encodeURIComponent(e || O.video.display_url) + (q.runId() ? "&run_id=" + encodeURIComponent(q.runId()) : ""), l = null, c = !1, u = !1, f = async () => l = l || (async () => {
                        var t = await fetch(d);
                        if (!t.ok) {
                            let e = null;
                            try {
                                e = await t.json();
                            } catch (e) {}
                            throw new Error(e && (e.message || e.detail || e.error) || "Mux request failed: HTTP " + t.status);
                        }
                    })(), p = e => {
                        if (!c) {
                            c = !0, o(function() {
                                O.muxServerActive = !1, O.muxIndeterminate = !1, O.isError = !0, O.busy = !1, re("Error: " + (e.message || "Request failed")), 
                                ne("download_fail", {
                                    download_mode: "mux",
                                    error_message: e.message || "Request failed"
                                });
                            });
                            try {
                                s.close();
                            } catch (e) {}
                        }
                    };
                    s.connect(), s.on("open", function() {
                        var e = s.subscribe("download:" + t);
                        e.on("progress", function(t) {
                            o(function() {
                                O.muxIndeterminate = !!t.indeterminate, O.progress = t.pct || (t.indeterminate ? 1 : O.progress);
                                let e = i + (t.phase || "Processing…");
                                t.elapsed_str && t.total_str ? e += " — " + t.elapsed_str + " / " + t.total_str : t.elapsed_str && (e += " — " + t.elapsed_str), 
                                t.pct && (e += " (" + t.pct + "%)"), re(e);
                            });
                        }), e.on("done", function() {
                            c || (c = !0, o(function() {
                                O.muxServerActive = !1, O.muxIndeterminate = !1, O.progress = 100, re(n ? "Automatic retry complete — starting download…" : "Processing complete — starting download…"), 
                                O.busy = !1;
                                try {
                                    s.close();
                                } catch (e) {}
                            }), ne("download_end", {
                                download_mode: "mux"
                            }), W.play("sound/success.mp3"), window.location.href = (O.video.cf_worker_origin || O.video.worker_domain) + "/api/mux-stream/" + t + "/" + r);
                        }), e.on("error", function(e) {
                            c || (c = !0, o(function() {
                                O.muxServerActive = !1, O.muxIndeterminate = !1, O.isError = !0, O.busy = !1, re((n ? "Automatic retry failed: " : "Server error: ") + (e && e.message || "Unknown error")), 
                                ne("download_fail", {
                                    download_mode: "mux",
                                    error_message: e && e.message || "Unknown error"
                                });
                                try {
                                    s.close();
                                } catch (e) {}
                            }));
                        }), setTimeout(async function() {
                            if (!c) {
                                o(function() {
                                    re(i + "server is processing your video… please wait.");
                                });
                                try {
                                    await f();
                                } catch (e) {
                                    p(e);
                                }
                            }
                        }, 300);
                    }), s.on("error", async function() {
                        if (!c && !u) {
                            u = !0, re(i + "processing your video… please wait (no progress available)."), O.$apply();
                            try {
                                await f(), c || (c = !0, ne("download_end", {
                                    download_mode: "mux"
                                }), W.play("sound/success.mp3"), window.location.href = (O.video.cf_worker_origin || O.video.worker_domain) + "/api/mux-stream/" + t + "/" + r);
                            } catch (e) {
                                p(e);
                            }
                        }
                    });
                }
            }
        }
    }, O.previewUrl = null, O.previewVideo = function(e) {
        O.previewUrl = e.url, ne("preview_started", {
            download_mode: "direct"
        }), $("#preview-modal").removeClass("d-none"), setTimeout(function() {
            $("#preview-iframe").attr("src", e.url);
        }, 50);
    }, O.closePreview = function() {
        $("#preview-iframe").attr("src", ""), $("#preview-modal").addClass("d-none"), O.previewUrl = null;
    }, O.recordSelectedPreview = function() {
        ne("preview_started", {
            download_mode: O.cfPreviewValidated ? "cloudflare_proxy" : "direct"
        });
    }, O.downloadVideo = function(e) {
        localStorage.setItem("video_downloader:download", e.id), n.reportStat("detected_url_clicked", e, {}), 
        j(function() {
            switch (e.ext) {
              case "m3u8":
              case "hls":
                window.location.href = Helper.localizedPath("/download-hls");
                break;

              case "mp4":
                window.location.href = Helper.localizedPath("/download-mp4");
            }
        }, 100);
    };
/* ============================================================================
   Stream (mp4) download controller (StreamDownloadController)
   ============================================================================ */
} ]), app.controller("StreamDownloadController", [ "$scope", "$http", "$timeout", "$rootScope", "SoundService", "DownloadFilenameService", function(W, u, q, _, H, x) {
    W.videoUrl = "", W.threads = 4, W.chunkMB = 20, W.useProxy = !1, W.fileInfo = null, 
    W.chunks = [], W.status = "", W.progress = 0, W.busy = !1, W.downloadStarted = !1, 
    W.isError = !1, W.initializing = !1, W.muxServerActive = !1, W.muxIndeterminate = !1, 
    W.selectedPreviewSrc = "", W.previewProbePending = !1, W.cfPreviewValidated = !1, 
    W.videoLoading = !1, W.mediaTab = "guides", W.previewOpensInNewTab = !0, W.previewOpened = !1, 
    W.previewSeen = !1, W.videoUrlCopied = !1, W.copyToastVisible = !1, W.proxyFallbackActive = !1, 
    W.attentionTarget = "inspect", W.cloudTransferActive = !1, W.cloudTransferCompleted = !1, 
    W.cloudCompletion = null, W.cloudAuthChecking = !1, W.cloudAccessPrompt = "signin", 
    W.cloudLoginUrl = "/auth/google?returnTo=" + encodeURIComponent(window.location.pathname + window.location.search), 
    W.cloudWizardStep = 1, W.cloudProvider = "", W.cloudListingState = "folders", W.cloudTransferState = "idle", 
    W.cloudTransferError = "", W.cloudFolders = [], W.cloudPendingFolderUid = "", W.cloudSelectedDestination = null, 
    W.cloudRequiredBytes = 0, W.cloudRequiredLabel = "", W.cloudAvailableLabel = "";
    let t = W.cloudStorageUsage = null, f = null;
    function r() {
        var e = document.getElementById("vf-cloud-signin-modal");
        e && window.bootstrap && window.bootstrap.Modal && (t = t || new window.bootstrap.Modal(e)).show();
    }
    function d() {
        var e = document.getElementById("vf-cloud-destination-modal");
        e && window.bootstrap && window.bootstrap.Modal && (f = f || new window.bootstrap.Modal(e)).show();
    }
    function l(e) {
        e = Number(e);
        return Number.isFinite(e) && 0 < e ? e : 0;
    }
    function c(e) {
        var t, r, e = l(e);
        return e ? (t = [ "B", "KB", "MB", "GB", "TB" ], r = Math.min(Math.floor(Math.log(e) / Math.log(1024)), t.length - 1), 
        (e = e / Math.pow(1024, r)).toFixed(10 <= e || 0 === r ? 0 : 1).replace(/\.0$/, "") + " " + t[r]) : "0 B";
    }
    async function S() {
        W.cloudWizardStep = 1, W.cloudProvider = "", W.cloudTransferState = "loading", W.cloudTransferError = "", 
        W.cloudFolders = [], W.cloudPendingFolderUid = "", W.cloudSelectedDestination = null, 
        W.cloudRequiredBytes = Math.ceil(l(W.fileInfo && W.fileInfo.contentLength) || l(W.video && W.video.estimate_size)), 
        W.cloudRequiredLabel = W.cloudRequiredBytes ? c(W.cloudRequiredBytes) : "Unknown (checked on server)", 
        W.cloudAvailableLabel = "", W.cloudStorageUsage = null, d();
        try {
            var e = await u.get("/api/storage", {
                cache: !1,
                headers: {
                    "Cache-Control": "no-cache"
                }
            }), t = e && e.data && e.data.data, r = l(t && t.available_bytes);
            if (!t || !Number.isFinite(Number(t.available_bytes)) || Number(t.available_bytes) < 0) throw new Error("Storage API returned an invalid response");
            W.cloudAvailableLabel = c(r);
            var n = Number(t.used_bytes), o = Number(t.limit_bytes), i = Number(t.used_percent);
            if (null != t.used_bytes && null != t.limit_bytes && null != t.used_percent && Number.isFinite(n) && 0 <= n && Number.isFinite(o) && 0 <= o && Number.isFinite(i) && 0 <= i && (W.cloudStorageUsage = {
                used: c(n),
                limit: c(o),
                percent: Math.round(i)
            }), W.cloudRequiredBytes > r) W.cloudTransferState = "insufficient"; else {
                var a = await u.get("/api/folders", {
                    cache: !1,
                    headers: {
                        "Cache-Control": "no-cache"
                    }
                }), s = a && a.data && a.data.data;
                if (!Array.isArray(s)) throw new Error("Folder API returned an invalid response");
                W.cloudFolders = s, W.cloudTransferState = "folders";
            }
        } catch (e) {
            W.cloudTransferError = e && e.data && e.data.error ? e.data.error : "Unable to prepare your cloud destination right now.", 
            W.cloudTransferState = "error";
        } finally {
            W.cloudListingState = W.cloudTransferState, W.$applyAsync();
        }
    }
    W.cloudTransferAvailable = function() {
        return Boolean(W.video && W.video.display_url);
    }, W.chooseCloudProvider = function(e) {
        !W.busy && [ "video_downloader", "google_drive", "dropbox", "onedrive" ].includes(e) && ([ "folders", "insufficient", "error" ].includes(W.cloudTransferState) && (W.cloudListingState = W.cloudTransferState), 
        W.cloudProvider = e, W.cloudWizardStep = 2, W.cloudPendingFolderUid = "video_downloader" === e ? "" : e, 
        W.cloudSelectedDestination = null, W.cloudTransferState = W.cloudListingState);
    }, W.selectCloudDestination = function(e) {
        [ "google_drive", "dropbox", "onedrive" ].includes(e) ? W.chooseCloudProvider(e) : W.cloudPendingFolderUid = e;
    }, W.backCloudWizard = function() {
        W.busy || W.cloudWizardStep <= 1 || (W.cloudWizardStep--, W.cloudSelectedDestination = null, 
        W.cloudTransferState = W.cloudListingState, W.googleDrive && W.googleDrive.editing && W.googleDrive.cancelSetup());
    }, W.confirmCloudDestination = function() {
        let t = W.cloudPendingFolderUid;
        if (t) {
            if ("dropbox" === t) {
                if (!W.dropbox || "idle" !== W.dropbox.state) return;
                if (W.dropbox.fixedDestination && (!W.dropbox.selected || "ready" !== W.dropbox.selected.availability)) return;
                W.cloudSelectedDestination = {
                    type: "dropbox",
                    uid: W.dropbox.fixedDestination ? W.dropbox.selected.uid : null,
                    name: W.dropbox.fixedDestination ? "Dropbox · App Folder" : "Dropbox"
                };
            } else if ("google_drive" === t) {
                if (!W.googleDrive || "idle" !== W.googleDrive.state || !W.googleDrive.selected || ![ "ready", "unconfigured", "attention_required" ].includes(W.googleDrive.selected.availability)) return;
                W.cloudSelectedDestination = {
                    type: "google_drive",
                    uid: W.googleDrive.selected.uid,
                    name: "Google Drive" + (W.googleDrive.selected.destination.name ? " · " + W.googleDrive.selected.destination.name : ""),
                    destination_revision: W.googleDrive.selected.destination.revision
                };
            } else if ("onedrive" === t) {
                if (!W.oneDrive || "idle" !== W.oneDrive.state || !W.oneDrive.selected || ![ "ready", "unconfigured", "attention_required" ].includes(W.oneDrive.selected.availability)) return;
                W.cloudSelectedDestination = {
                    type: "onedrive",
                    uid: W.oneDrive.selected.uid,
                    name: "OneDrive" + (W.oneDrive.selected.destination.name ? " · " + W.oneDrive.selected.destination.name : ""),
                    destination_revision: W.oneDrive.selected.destination.revision
                };
            } else if ("root" === t) W.cloudSelectedDestination = {
                uid: null,
                name: "My cloud",
                root: !0
            }; else {
                var e = W.cloudFolders.find(function(e) {
                    return e.uid === t;
                });
                if (!e) return;
                W.cloudSelectedDestination = {
                    uid: e.uid,
                    name: e.name,
                    root: !1
                };
            }
            W.cloudWizardStep = 3, W.cloudTransferState = "selected";
        }
    }, W.startCloudTransfer = async function() {
        if (!(!W.cloudSelectedDestination || W.busy || W.cloudTransferCompleted || W.cloudFilename && !W.cloudFilename.valid)) {
            if (f && f.hide(), "dropbox" === W.cloudSelectedDestination.type) return W.dropbox.prepare();
            if ("google_drive" === W.cloudSelectedDestination.type) return W.googleDrive.prepare();
            if ("onedrive" === W.cloudSelectedDestination.type) return W.oneDrive.prepare();
            W.cloudSavedFileUid = null, W.cloudSavedFileUrl = null, W.cloudLibraryUrl = null, 
            W.cloudTransferActive = !0, W.attentionTarget = null, W.downloadStarted = !0, W.downloadMode = "mux", 
            W.busy = !0, W.isError = !1, W.chunks = [], W.progress = 0;
            let t = localStorage.getItem("video_downloader:uid"), r = localStorage.getItem("video_downloader:download"), n = (W.video.worker_domain || window.location.origin).replace(/\/+$/, ""), o, i = !1, a = !1, s = function(e) {
                W.$$phase || W.$root.$$phase ? e() : W.$apply(e);
            }, d = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(function(e) {
                return e.toString(16).padStart(2, "0");
            }).join(""), l = (W.muxServerActive = !0, W.muxIndeterminate = !0, Y("Connecting for cloud transfer…"), 
            function(e, t) {
                if (!i && (i = !0, s(function() {
                    W.busy = !1, W.cloudTransferActive = !1, W.muxServerActive = !1, W.muxIndeterminate = !1, 
                    W.isError = !!e, e ? (Z("transfer_fail", {
                        download_mode: "video_downloader",
                        error_message: e.message
                    }), Y("Cloud transfer failed: " + e.message)) : (W.progress = 100, W.cloudTransferCompleted = !0, 
                    W.attentionTarget = null, Z("transfer_end", {
                        download_mode: "video_downloader"
                    }), W.cloudSavedFileUid = t && t.file_uid, W.cloudSavedFileUrl = t && t.file_url, 
                    W.cloudLibraryUrl = W.cloudSelectedDestination.uid ? "/cloud/folder/" + encodeURIComponent(W.cloudSelectedDestination.uid) : "/cloud", 
                    Y("Saved to " + W.cloudSelectedDestination.name + "."), W.cloudCompletion = {
                        provider: "video_downloader",
                        filename: t.filename,
                        url: W.cloudLibraryUrl,
                        message: W.status
                    }, H.play("sound/success.mp3"));
                }), o)) try {
                    o.close();
                } catch (e) {}
            }), c = async function() {
                if (!a) {
                    a = !0, Z("transfer_start", {
                        download_mode: "video_downloader"
                    });
                    try {
                        var e = (await u.post(n + "/api/cloud-transfer-mp4/" + encodeURIComponent(t) + "/" + encodeURIComponent(r), {
                            source_url: W.video.display_url,
                            folder_uid: W.cloudSelectedDestination.uid,
                            filename_base: W.cloudFilename && W.cloudFilename.value,
                            progress_channel: d,
                            threads: W.threads,
                            chunkMB: W.chunkMB,
                            run_id: window.VFErrorReporter ? window.VFErrorReporter.runId() : null
                        }, {
                            withCredentials: !0
                        })).data;
                        if (!e || "ok" !== e.status || !e.data || "cloud" !== e.data.destination) throw new Error(e && e.message || "Cloud transfer did not complete. Please try again.");
                        l(null, e.data);
                    } catch (e) {
                        l(new Error(e.data && (e.data.message || e.data.error) || e.message || "Request failed"));
                    }
                }
            };
            try {
                (o = adonis.Ws(n.replace(/^https/, "wss").replace(/^http/, "ws"))).on("open", function() {
                    var e = o.subscribe("download:" + d);
                    e.on("progress", function(e) {
                        i || s(function() {
                            W.muxIndeterminate = !!e.indeterminate, W.progress = e.pct || 1, Y((e.phase || "Processing…") + (e.pct ? " (" + e.pct + "%)" : ""));
                        });
                    }), e.on("ready", c), e.on("error", c);
                }), o.on("error", c), o.connect(), q(c, 1e3);
            } catch (e) {
                await c();
            }
        }
    };
    let X = null, G = null, n = !(W.checkCloudAccess = async function() {
        if (!(W.cloudAuthChecking || W.busy || W.cloudTransferCompleted) && W.video) {
            W.cloudAuthChecking = !0;
            try {
                var e = await u.get("/api/me"), t = e && e.data && e.data.user;
                if (!t) throw new Error("User API returned an invalid response");
                W.dropbox && W.dropbox.setAccount(t), W.googleDrive && W.googleDrive.setAccount(t), 
                W.oneDrive && W.oneDrive.setAccount(t), t.plan ? (W.fileInfo || await W.inspect(), 
                await S()) : (W.cloudAccessPrompt = "claim", r());
            } catch (e) {
                W.dropbox && W.dropbox.setAccount(null), W.googleDrive && W.googleDrive.setAccount(null), 
                W.oneDrive && W.oneDrive.setAccount(null), (e && 401 === e.status ? (W.cloudAccessPrompt = "signin", 
                r) : (W.cloudTransferState = "error", W.cloudTransferError = "Unable to check your cloud access right now.", 
                d))();
            } finally {
                W.cloudAuthChecking = !1, W.$applyAsync();
            }
        }
    }), o = new Map, i = null, a = null, s = null;
    function K() {
        return USER_AGENT.is.webkit && !USER_AGENT.is.chrome || USER_AGENT.is.firefox;
    }
    function Y(e) {
        W.status = e, window.VFErrorReporter && window.VFErrorReporter.step(e), W.$applyAsync();
    }
    function Z(e, t) {
        t = Object.assign({
            ext: (W.video || {}).ext || "mp4"
        }, t || {});
        "transfer_start" === e ? o.set(t.download_mode, Date.now()) : "transfer_end" !== e && "transfer_fail" !== e || !o.has(t.download_mode) || (t.time_spent = Math.max(0, Math.round((Date.now() - o.get(t.download_mode)) / 1e3)), 
        o.delete(t.download_mode)), "download_start" === e ? i = Date.now() : "download_end" === e && null !== i && (t.time_spent = Math.max(0, Math.round((Date.now() - i) / 1e3)), 
        i = null), _.reportStat(e, W.video, t);
    }
    function g(e, t) {
        return t ? [ e ] : (t = e, e = W.useProxy ? "/proxy?url=" + encodeURIComponent(t) : t, 
        t = W.video && W.video.proxy_url, W.proxyFallbackActive && t ? [ t ] : t && t !== e ? [ e, t ] : [ e ]);
    }
    function w() {
        W.proxyFallbackActive || (W.proxyFallbackActive = !0, Y("Direct download failed — retrying through the Video Downloader proxy…"));
    }
    async function p(e, r, n, t) {
        var o = g(e, t);
        let i;
        for (let t = 0; t < o.length; t++) try {
            var a = await fetch(o[t], r);
            if (a.ok) return n && n(a), 0 < t && w(), a;
            throw new Error("HTTP " + a.status);
        } catch (e) {
            i = e, 0 === t && 1 < o.length && w();
        }
        throw i || new Error("Request failed");
    }
    function E() {
        var e = document.getElementById("vf-cloud-transfer-tip");
        e && window.bootstrap && window.bootstrap.Tooltip && new window.bootstrap.Tooltip(e, {
            title: function() {
                return e.getAttribute("data-title-" + (e.getAttribute("data-state") || "available")) || "";
            }
        });
    }
    W.useValidatedCloudflare = function() {
        return W.cfPreviewValidated && !K();
    }, W.waitForCloudflareChoice = function() {
        return W.previewProbePending && !K();
    }, W.reportTransferStat = function(e, t, r) {
        Z(e, Object.assign({}, r || {}, {
            download_mode: t
        }));
    }, W.init = function() {
        var e = localStorage.getItem("video_downloader:uid"), t = localStorage.getItem("video_downloader:download");
        W.initializing = !0, q(E), u.get("/api/video/" + e).then(function(e) {
            e = e.data.data.videos || [], e = collect(e).firstWhere("id", t);
            if (e) return W.selectVideo(e);
        }).finally(function() {
            W.initializing = !1;
        });
    }, W.urlFieldState = function() {
        return W.initializing || W.videoLoading ? "loading" : W.initializationError && !W.video ? "error" : "ready";
    }, W.urlText = function(e) {
        var t = document.querySelector("#stream-download-page .url-copy");
        return t && t.getAttribute("data-vf-" + e) || "";
    }, W.storyAdPlaying = !1;
    var m = W.adNotice = !1, v = W.adNoticeSeconds = null;
    function h() {
        var e = document.querySelector("#stream-download-page .media-tabs-section .vf-story");
        return e && e.vfStory;
    }
    function y(e) {
        return e.target && e.target.closest && e.target.closest("#stream-download-page .media-tabs-section");
    }
    function b() {
        var e;
        W.adNotice && (e = h(), W.adNoticeSeconds = e ? e.adRemaining() : null, v = q(b, 500));
    }
    function Q(e) {
        return x.derive(W.video, W.fileInfo && W.fileInfo.contentDisposition, e);
    }
    function J(e) {
        return e.toLocaleString();
    }
    function ee(e, t, r) {
        W.chunks[e].state = t, W.chunks[e].stateLabel = {
            pending: "Pending",
            active: "Downloading…",
            done: "Done",
            error: "Error"
        }[t] || t, W.chunks[e].pct = r ?? W.chunks[e].pct, W.$applyAsync();
    }
    function te() {
        var e = W.chunks.filter(e => "done" === e.state).length;
        W.progress = Math.round(e / W.chunks.length * 95), Y(`Downloading… (${e} / ${W.chunks.length} chunks complete)`);
    }
    function re(e) {
        return window.showSaveFilePicker({
            suggestedName: e,
            types: [ {
                description: "Video file",
                accept: {
                    "video/mp4": [ ".mp4" ]
                }
            } ]
        });
    }
    document.addEventListener("vfstory:adbreakstart", function(e) {
        y(e) && (W.storyAdPlaying = !0, W.$applyAsync());
    }), document.addEventListener("vfstory:adbreakend", function(e) {
        y(e) && (W.storyAdPlaying = !1, W.adNotice = !1, v && q.cancel(v), m && (m = !1, 
        W.showMediaTab("preview")), W.$applyAsync());
    }), W.showMediaTab = function(e) {
        var t = h();
        if ("preview" === e && W.previewOpensInNewTab) return t && t.adPlaying ? void (W.adNotice || (W.adNotice = !0, 
        b())) : "ready" !== W.previewState() ? void 0 : (W.previewOpened = !0, W.recordSelectedPreview(), 
        void window.open(W.selectedPreviewSrc, "_blank", "noopener"));
        "preview" === e && t && t.adPlaying ? (m = !0, W.adNotice || (W.adNotice = !0, b())) : "preview" === (W.mediaTab = e) && (W.previewSeen = !0);
    }, W.previewState = function() {
        return W.video && W.selectedPreviewSrc && !W.previewProbePending ? "ready" : W.previewProbePending || W.initializing || W.videoLoading ? "preparing" : "unavailable";
    }, W.selectVideo = async function(e) {
        W.videoLoading = !0, s && s.abort(), W.selectedPreviewSrc = "", W.cfPreviewValidated = !1;
        var t = localStorage.getItem("video_downloader:uid");
        W.initializationError = "", W.video = null;
        try {
            var r = await u.get(e.worker_domain + "/api/video/" + t + "/" + e.id, {
                params: {
                    cf_worker_origin: CF_WORKER_DOMAIN || ""
                }
            });
            if (!r.data || "ok" !== r.data.status || !r.data.data || !r.data.data.video) throw new Error(r.data && r.data.message || "Unable to resolve video details from the source");
            W.video = r.data.data.video, W.videoUrl = W.video.url, W.fileInfo = null, W.chunks = [], 
            a && q.cancel(a), a = null, W.videoUrlCopied = !1, W.copyToastVisible = !1, W.proxyFallbackActive = !1, 
            W.attentionTarget = "inspect", W.selectedPreviewSrc = W.video.proxy_url, (async t => {
                if (s && s.abort(), AUTO_CF_PREVIEW_CHECK && t.cf_proxy_url) {
                    let e = new AbortController;
                    s = e, W.previewProbePending = !0;
                    var r = setTimeout(function() {
                        e.abort();
                    }, 8e3);
                    try {
                        var n = await fetch(t.cf_proxy_url, {
                            method: "HEAD",
                            signal: e.signal
                        });
                        if (!n.ok || /text\/html|application\/json/i.test(n.headers.get("Content-Type") || "")) throw new Error("Cloudflare stream is unavailable");
                        var o = await fetch(t.cf_proxy_url, {
                            headers: {
                                Range: "bytes=0-4095"
                            },
                            signal: e.signal
                        });
                        if (!o.ok || /text\/html|application\/json/i.test(o.headers.get("Content-Type") || "")) throw new Error("Cloudflare stream has no playable bytes");
                        var i = o.body && o.body.getReader();
                        if (!i) throw new Error("Cloudflare stream has no body");
                        var a = await i.read();
                        if (await i.cancel(), a.done || !a.value || !a.value.byteLength) throw new Error("Cloudflare stream is empty");
                        e.signal.aborted || W.video !== t || (W.selectedPreviewSrc = t.cf_proxy_url, W.cfPreviewValidated = !0, 
                        W.$applyAsync());
                    } catch (e) {} finally {
                        clearTimeout(r), s === e && (s = null, W.previewProbePending = !1, W.$applyAsync());
                    }
                } else W.previewProbePending = !1;
            })(W.video), n || (n = !0, Z("download_page_opened"));
        } catch (e) {
            W.initializationError = e.data && e.data.message || e.message || "Unable to resolve video details from the source";
        } finally {
            W.videoLoading = !1, W.$evalAsync();
        }
    }, W.copyVideoUrl = async function() {
        if (W.video && W.video.url && !W.videoUrlCopied) try {
            await navigator.clipboard.writeText(W.video.display_url), Z("video_url_copied"), 
            W.videoUrlCopied = !0, W.copyToastVisible = !0, a && q.cancel(a), a = q(function() {
                W.copyToastVisible = !1;
            }, 2500), W.$applyAsync();
        } catch (e) {}
    }, W.recordSelectedPreview = function() {
        Z("preview_started", {
            download_mode: W.cfPreviewValidated ? "cloudflare_proxy" : "direct"
        });
    }, W.downloadWithCloudflareProxy = async function() {
        if (!W.cloudTransferCompleted && W.video && W.video.cf_proxy_url) {
            var t = new URL(W.video.cf_proxy_url, window.location.origin);
            if (!K()) {
                var r = X;
                r && (r.cancelled = !0, r.controller.abort(), r.started) && window.VFErrorReporter && window.VFErrorReporter.endRun(), 
                Y("Restarting download through the Data Center proxy…");
                let e = null;
                if ("function" == typeof window.showSaveFilePicker) try {
                    e = await re(Q(W.video.display_url || t.toString()));
                } catch (e) {
                    return r && await r.finished, W.busy = !1, void Y(e && "AbortError" === e.name ? "Proxy download cancelled." : "Unable to select a save location.");
                }
                return r && await r.finished, W.busy = !1, W.proxyFallbackActive = !1, W.download({
                    sourceUrl: t.toString(),
                    downloadMode: "cloudflare_proxy",
                    cloudflareOnly: !0,
                    fileHandle: e
                });
            }
            if (G) {
                r = G;
                if (G = null, r.cancelled = !0, r.startTimer && clearTimeout(r.startTimer), r.controller.abort(), 
                r.ws) try {
                    r.ws.close();
                } catch (e) {}
                W.muxServerActive = !1, W.muxIndeterminate = !1;
            }
            t.searchParams.set("download", "1"), Z("download_start", {
                download_mode: "cloudflare_proxy"
            }), window.location.href = t.toString();
        }
    }, W.inspect = async function() {
        if (!(W.busy || W.cloudTransferCompleted || W.waitForCloudflareChoice()) && W.videoUrl) {
            W.attentionTarget = null, W.downloadStarted = !1, W.busy = !0, W.isError = !1, W.fileInfo = null, 
            W.chunks = [], W.progress = 0, Y("Inspecting URL…");
            var t = W.useValidatedCloudflare(), r = t ? W.video.cf_proxy_url : W.videoUrl;
            try {
                var n = await p(r, {
                    method: "HEAD"
                }, null, t), o = parseInt(n.headers.get("Content-Length") || "0", 10), i = "bytes" === (n.headers.get("Accept-Ranges") || "").toLowerCase(), a = 1024 * Math.max(1, Math.round(W.chunkMB)) * 1024, s = 0 < o && i ? Math.ceil(o / a) : 1;
                let e = !1;
                try {
                    var d = await (await p(r, {
                        headers: {
                            Range: "bytes=0-4095"
                        }
                    }, null, t)).arrayBuffer();
                    e = (e => {
                        let t = new DataView(e), r = 0;
                        for (;r + 8 <= e.byteLength; ) {
                            var n = t.getUint32(r), o = String.fromCharCode(t.getUint8(r + 4), t.getUint8(r + 5), t.getUint8(r + 6), t.getUint8(r + 7));
                            if (n < 8) break;
                            if ("moov" === o) return !1;
                            if ("mdat" === o) return !0;
                            if (r + n > e.byteLength) break;
                            r += n;
                        }
                        return !1;
                    })(d);
                } catch (e) {}
                W.fileInfo = {
                    contentLength: o,
                    acceptsRanges: i,
                    sizeMB: 0 < o ? (o / 1024 / 1024).toFixed(1) : "?",
                    chunkCount: s,
                    needsFaststart: e,
                    contentDisposition: n.headers.get("Content-Disposition") || ""
                }, W.busy = !1, W.attentionTarget = "download", Z("inspect_completed");
                var l = e ? " · seek-fix will be applied" : "";
                Y(`Ready — ${W.fileInfo.sizeMB} MB · ${s} chunk${1 !== s ? "s" : ""} · ${W.threads} thread` + (1 !== W.threads ? "s" : "") + l), 
                W.$apply();
            } catch (e) {
                if (t) return W.cfPreviewValidated = !1, W.selectedPreviewSrc = W.video.proxy_url, 
                W.busy = !1, W.inspect();
                W.isError = !0, W.busy = !1, W.attentionTarget = "inspect", Z("inspect_fail", {
                    error_message: e.message || "Request failed"
                }), Y("Inspect error: " + e.message), W.$apply();
            }
        }
    }, W.download = async function(e) {
        if (!(W.busy || W.cloudTransferCompleted || W.waitForCloudflareChoice()) && W.fileInfo) {
            W.attentionTarget = null, e = e || {};
            var c = K(), u = W.useValidatedCloudflare(), f = e.cloudflareOnly || u, a = e.downloadMode || (c ? "mux" : u ? "cloudflare_proxy" : "direct");
            if (W.downloadStarted = !0, W.busy = !0, W.isError = !1, W.progress = 0, c) {
                let o = localStorage.getItem("video_downloader:uid"), i = localStorage.getItem("video_downloader:download");
                if (o && i) {
                    Z("download_start", {
                        download_mode: a
                    });
                    let r = {
                        cancelled: !1,
                        controller: new AbortController,
                        startTimer: null,
                        ws: null
                    }, n = (G = r, function(e) {
                        W.$$phase || W.$root.$$phase ? e() : W.$apply(e);
                    });
                    Y("Connecting to server…"), W.progress = 1, W.muxServerActive = !0, W.muxIndeterminate = !0;
                    c = W.video.worker_domain.replace(/^https/, "wss").replace(/^http/, "ws");
                    let t = adonis.Ws(c);
                    return (r.ws = t).connect(), t.on("open", function() {
                        var e;
                        r.cancelled || ((e = t.subscribe("download:" + o)).on("progress", function(t) {
                            r.cancelled || n(function() {
                                W.muxIndeterminate = !!t.indeterminate, W.progress = t.pct || (t.indeterminate ? 1 : W.progress);
                                let e = t.phase || "Processing…";
                                t.elapsed_str && t.total_str ? e += " — " + t.elapsed_str + " / " + t.total_str : t.elapsed_str && (e += " — " + t.elapsed_str), 
                                t.pct && (e += " (" + t.pct + "%)"), Y(e);
                            });
                        }), e.on("done", function() {
                            r.cancelled || (G === r && (G = null), n(function() {
                                W.muxServerActive = !1, W.muxIndeterminate = !1, W.progress = 100, Y("Processing complete — starting download…"), 
                                W.busy = !1;
                                try {
                                    t.close();
                                } catch (e) {}
                            }), Z("download_end", {
                                download_mode: "mux"
                            }), H.play("sound/success.mp3"), window.location.href = (W.video.cf_worker_origin || W.video.worker_domain) + "/api/mux-stream/" + o + "/" + i);
                        }), e.on("error", function(e) {
                            r.cancelled || (G === r && (G = null), n(function() {
                                W.muxServerActive = !1, W.muxIndeterminate = !1, W.isError = !0, W.busy = !1, Y("Server error: " + (e && e.message || "Unknown error")), 
                                Z("download_fail", {
                                    download_mode: "mux",
                                    error_message: e && e.message || "Unknown error"
                                });
                                try {
                                    t.close();
                                } catch (e) {}
                            }));
                        }), r.startTimer = setTimeout(function() {
                            var e;
                            r.startTimer = null, r.cancelled || (e = W.video.worker_domain + "/api/mux-proxy-mp4/" + o + "/" + i + "?threads=" + encodeURIComponent(W.threads) + "&chunkMB=" + encodeURIComponent(W.chunkMB) + (window.VFErrorReporter && window.VFErrorReporter.runId() ? "&run_id=" + encodeURIComponent(window.VFErrorReporter.runId()) : ""), 
                            fetch(e, {
                                signal: r.controller.signal
                            }).catch(function(e) {
                                r.cancelled || e && e.name;
                            }), n(function() {
                                Y("Server is processing your video… please wait.");
                            }));
                        }, 300));
                    }), void t.on("error", function() {
                        var e;
                        r.cancelled || (Y("Processing your video… please wait (no progress available)."), 
                        W.$apply(), e = W.video.worker_domain + "/api/mux-proxy-mp4/" + o + "/" + i + "?threads=" + encodeURIComponent(W.threads) + "&chunkMB=" + encodeURIComponent(W.chunkMB) + (window.VFErrorReporter && window.VFErrorReporter.runId() ? "&run_id=" + encodeURIComponent(window.VFErrorReporter.runId()) : ""), 
                        fetch(e, {
                            signal: r.controller.signal
                        }).then(function() {
                            r.cancelled || (G === r && (G = null), Z("download_end", {
                                download_mode: "mux"
                            }), H.play("sound/success.mp3"), window.location.href = (W.video.cf_worker_origin || W.video.worker_domain) + "/api/mux-stream/" + o + "/" + i);
                        }).catch(function(e) {
                            r.cancelled || e && "AbortError" === e.name || (G === r && (G = null), n(function() {
                                W.muxServerActive = !1, W.muxIndeterminate = !1, W.isError = !0, W.busy = !1, Y("Error: " + (e.message || "Request failed")), 
                                Z("download_fail", {
                                    download_mode: "mux",
                                    error_message: e.message || "Request failed"
                                });
                            }));
                        }));
                    });
                }
            }
            let l = {
                cancelled: !1,
                started: !1,
                controller: new AbortController,
                bytesReceived: 0,
                lastByteReportAt: null
            };
            l.finished = new Promise(e => {
                l.resolveFinished = e;
            }), X = l;
            var c = e.sourceUrl || (u ? W.video.cf_proxy_url : W.videoUrl), u = Math.max(1, parseInt(W.threads) || 4), n = 1024 * Math.max(1, Math.round(W.chunkMB)) * 1024;
            let {contentLength: t, acceptsRanges: r} = W.fileInfo;
            var p = c, m = [];
            if (r && 0 < t) for (let e = 0; e < t; e += n) {
                var o = Math.min(e + n - 1, t - 1);
                m.push({
                    start: e,
                    end: o
                });
            } else m.push({
                start: 0,
                end: t - 1
            });
            W.chunks = m.map((e, t) => ({
                index: t,
                rangeLabel: r ? J(e.start) + "–" + J(e.end) : "full file",
                sizeMB: ((e.end - e.start + 1) / 1024 / 1024).toFixed(1),
                state: "pending",
                stateLabel: "Pending",
                pct: 0,
                data: null
            }));
            c = Q(W.video && W.video.display_url || c);
            try {
                var v = "function" == typeof window.showSaveFilePicker ? e.fileHandle || await re(c) : null;
                if (!l.cancelled) {
                    Z("download_start", {
                        download_mode: a
                    }), l.started = !0;
                    var i = W.fileInfo.needsFaststart, s = !v && !i && "undefined" != typeof streamSaver, d = window.VFErrorReporter;
                    if (d && d.setContext({
                        phase: "downloading",
                        sink: v ? "fs_access" : s ? "stream_saver" : "blob"
                    }), i) {
                        var g, w = p, h = c, y = m, b = u, _ = v, x = l.controller.signal, S = f;
                        Y("Downloading… (buffering for seek-fix)");
                        let e = await oe(w, y, b, x, S), t = (Y("Applying MP4 faststart (moving moov to front)…"), 
                        e.reduce((e, t) => e + t.byteLength, 0)), r = new Uint8Array(t), n = 0;
                        for (g of e) r.set(g, n), n += g.byteLength;
                        if (w = (e => {
                            let t = new DataView(e), r = e.byteLength, n = [], o = 0;
                            for (;o + 8 <= r; ) {
                                let e = t.getUint32(o);
                                var i = String.fromCharCode(t.getUint8(o + 4), t.getUint8(o + 5), t.getUint8(o + 6), t.getUint8(o + 7));
                                if (1 === e) break;
                                if ((e = 0 === e ? r - o : e) < 8 || o + e > r) break;
                                n.push({
                                    type: i,
                                    off: o,
                                    size: e
                                }), o += e;
                            }
                            let a = n.find(e => "moov" === e.type), s = n.find(e => "mdat" === e.type);
                            if (!a || !s || a.off < s.off) return e;
                            let d = new Uint8Array(e, a.off, a.size).slice(), l = (((e, u) => {
                                let f = new DataView(e), p = new Set([ "moov", "trak", "mdia", "minf", "stbl", "mvex", "udta", "meta" ]);
                                !function e(t, r) {
                                    let n = t;
                                    for (;n + 8 <= r; ) {
                                        var o = f.getUint32(n), i = String.fromCharCode(f.getUint8(n + 4), f.getUint8(n + 5), f.getUint8(n + 6), f.getUint8(n + 7));
                                        if (o < 8 || n + o > r) break;
                                        if ("stco" === i) {
                                            var a = f.getUint32(n + 12);
                                            for (let e = 0; e < a; e++) {
                                                var s = n + 16 + 4 * e;
                                                f.setUint32(s, f.getUint32(s) + u);
                                            }
                                        } else if ("co64" === i) {
                                            var d = f.getUint32(n + 12);
                                            for (let e = 0; e < d; e++) {
                                                var l = n + 16 + 8 * e, c = f.getUint32(l + 4) + u;
                                                f.setUint32(l, f.getUint32(l) + (4294967295 < c ? 1 : 0)), f.setUint32(l + 4, c >>> 0);
                                            }
                                        } else p.has(i) && e(n + 8, n + o);
                                        n += o;
                                    }
                                }(0, e.byteLength);
                            })(d.buffer, a.size), n.filter(e => e.off < s.off)), c = n.filter(e => e.off >= s.off && "moov" !== e.type), u = l.reduce((e, t) => e + t.size, 0) + a.size + c.reduce((e, t) => e + t.size, 0), f = new Uint8Array(u), p = 0;
                            for (var m of l) f.set(new Uint8Array(e, m.off, m.size), p), p += m.size;
                            f.set(d, p), p += a.size;
                            for (var v of c) f.set(new Uint8Array(e, v.off, v.size), p), p += v.size;
                            return f.buffer;
                        })(r.buffer), _) {
                            y = await _.createWritable();
                            await y.write(w), await y.close();
                        } else {
                            b = new Blob([ w ], {
                                type: "video/mp4"
                            });
                            let e = document.createElement("a");
                            e.href = URL.createObjectURL(b), e.download = h, e.click(), setTimeout(() => URL.revokeObjectURL(e.href), 6e4);
                        }
                    } else if (v) {
                        var E = p, k = v, A = m, U = u, C = l.controller.signal, T = f, I = window.VFErrorReporter;
                        I && (I.setContext({
                            phase: "writable_open"
                        }), I.step("Opening the selected file for writing"));
                        let n = await k.createWritable();
                        if (C.aborted) throw await n.abort(), C.reason;
                        I && (I.setContext({
                            phase: "downloading"
                        }), I.step("Requesting video data"));
                        let o = new Array(A.length).fill(null), i = new Array(A.length).fill(!1), a = 0, s = 0, d = Promise.resolve();
                        await Promise.all(Array.from({
                            length: Math.min(U, A.length)
                        }, async function() {
                            for (;s < A.length; ) {
                                var t = s++, {start: e, end: r} = A[t];
                                ee(t, "active", 0);
                                try {
                                    o[t] = await ne(E, e, r, t, C, T), i[t] = !0, ee(t, "done", 100);
                                } catch (e) {
                                    throw ee(t, "error", 0), await n.abort(), e;
                                }
                                te(), await (d = d.then(async () => {
                                    for (;a < A.length && i[a]; ) await n.write(o[a]), o[a] = null, a++;
                                }));
                            }
                        })), await d, await n.close();
                    } else if (s) {
                        var F = p, D = c, M = m, R = u, L = t, P = l.controller.signal, V = f;
                        let e = streamSaver.createWriteStream(D, {
                            size: 0 < L ? L : void 0
                        }), n = e.getWriter(), o = new Array(M.length).fill(null), i = new Array(M.length).fill(!1), a = 0, s = 0, d = Promise.resolve();
                        await Promise.all(Array.from({
                            length: Math.min(R, M.length)
                        }, async function() {
                            for (;s < M.length; ) {
                                var t = s++, {start: e, end: r} = M[t];
                                ee(t, "active", 0);
                                try {
                                    o[t] = await ne(F, e, r, t, P, V), i[t] = !0, ee(t, "done", 100);
                                } catch (e) {
                                    throw ee(t, "error", 0), n.abort(), e;
                                }
                                te(), await (d = d.then(async () => {
                                    for (;a < M.length && i[a]; ) await n.write(o[a]), o[a] = null, a++;
                                }));
                            }
                        })), await d, await n.close();
                    } else {
                        var $ = p, N = c, z = m, O = u, B = l.controller.signal, j = f;
                        Y("⚠ Streaming not available — buffering entire file in RAM…");
                        let e = await oe($, z, O, B, j), t = new Blob(e, {
                            type: "video/mp4"
                        }), r = document.createElement("a");
                        r.href = URL.createObjectURL(t), r.download = N, r.click(), setTimeout(() => URL.revokeObjectURL(r.href), 6e4);
                    }
                    await 0, W.progress = 100, Y("Download complete — saved as " + c), Z("download_end", {
                        download_mode: a
                    }), H.play("sound/success.mp3"), q(function() {
                        var e = document.querySelector("#stream-download-page .status-section");
                        e && e.scrollIntoView({
                            behavior: "smooth",
                            block: "center"
                        });
                    }, 0, !1);
                }
            } catch (e) {
                l.cancelled || !l.started && e && "AbortError" === e.name || (l.controller.abort(), 
                W.isError = !0, Y("Download error: " + e.message), l.started && Z("download_fail", {
                    download_mode: a,
                    error_message: e.message
                }));
            } finally {
                l.resolveFinished(), X === l && (X = null, W.busy = !1, W.$apply());
            }
        }
    };
    var A = {
        rounds: 5,
        idleTimeoutMs: 3e4,
        baseDelayMs: 1e3,
        maxDelayMs: 15e3,
        retryStatuses: [ 408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524 ]
    };
    async function k(r, n, o, i, a, s, d) {
        let l = new AbortController, t = !1, e = null;
        var c, u, f, p, m = () => {
            clearTimeout(e), e = setTimeout(() => {
                t = !0, l.abort();
            }, A.idleTimeoutMs);
        }, v = () => l.abort();
        d && d.addEventListener("abort", v, {
            once: !0
        }), m();
        try {
            var g, w, h = await fetch(r, {
                headers: n,
                signal: l.signal
            });
            if (!h.ok) throw (g = new Error("HTTP " + h.status)).retryable = A.retryStatuses.includes(h.status), 
            g.retryAfter = h.headers && h.headers.get ? h.headers.get("retry-after") : null, 
            g;
            if (o && 206 !== h.status) throw (w = new Error(`server ignored byte range (HTTP ${h.status})`)).retryable = !1, 
            w;
            if (!h.body) throw new Error("response body is unavailable");
            var y = o ? a - i + 1 : parseInt(h.headers.get("Content-Length") || "0", 10), b = h.body.getReader(), _ = [];
            let e = 0;
            for (;;) {
                var {done: x, value: S} = await b.read();
                if (x) break;
                m(), _.push(S), e += S.byteLength, c = d, u = S.byteLength, p = f = void 0, f = X, 
                p = window.VFErrorReporter, f && f.controller.signal === c && !c.aborted && p && u && (f.bytesReceived += u, 
                c = Date.now(), null === f.lastByteReportAt || 5e3 <= c - f.lastByteReportAt) && (f.lastByteReportAt = c, 
                p.step(`Receiving video data (${f.bytesReceived} bytes)`)), ee(s, "active", 0 < y ? Math.round(e / y * 100) : 50);
            }
            if (o && e !== y) throw new Error(`incomplete response (${e} of ${y} bytes)`);
            var E, k = new Uint8Array(e);
            let t = 0;
            for (E of _) k.set(E, t), t += E.byteLength;
            return k;
        } catch (e) {
            if (!t || d && d.aborted) throw e;
            throw new Error(`stalled — no data for ${Math.round(A.idleTimeoutMs / 1e3)}s`);
        } finally {
            clearTimeout(e), d && d.removeEventListener("abort", v);
        }
    }
    async function ne(t, o, i, a, s, d) {
        var l, c, u = !!(W.fileInfo.acceptsRanges && 0 <= i), f = u ? {
            Range: `bytes=${o}-` + i
        } : {};
        let p = null;
        for (let e = 1; e <= A.rounds; e++) {
            var m = g(t, d);
            let r = !1, n = null;
            for (let t = 0; t < m.length; t++) try {
                var v = await k(m[t], f, u, o, i, a, s);
                return 0 < t && w(), v;
            } catch (e) {
                if (s && s.aborted) throw e;
                !1 !== (p = e).retryable && (r = !0), e.retryAfter && (n = e.retryAfter), 0 === t && 1 < m.length && w();
            }
            if (!r || e === A.rounds) break;
            ee(a, "active", 0), await ((n, o) => new Promise((e, t) => {
                if (o && o.aborted) return t(o.reason || new Error("Aborted"));
                let r = setTimeout(e, n);
                o && o.addEventListener("abort", () => {
                    clearTimeout(r), t(o.reason || new Error("Aborted"));
                }, {
                    once: !0
                });
            }))((l = e, c = n, 0 < (c = Number(c)) ? Math.min(1e3 * c, 6e4) : (c = A.baseDelayMs * Math.pow(2, l - 1), 
            Math.min(c, A.maxDelayMs) + Math.random() * A.baseDelayMs * .5)), s);
        }
        throw new Error(`Chunk ${a + 1} failed: ` + (p && p.message || "request failed"));
    }
    async function oe(n, o, e, i, a) {
        let s = new Array(o.length), d = 0;
        return await Promise.all(Array.from({
            length: Math.min(e, o.length)
        }, async function() {
            for (;d < o.length; ) {
                var t = d++, {start: e, end: r} = o[t];
                ee(t, "active", 0);
                try {
                    s[t] = await ne(n, e, r, t, i, a), ee(t, "done", 100);
                } catch (e) {
                    throw ee(t, "error", 0), e;
                }
                te();
            }
        })), s;
    }
/* ============================================================================
   Dropbox transfer (vfDropboxTransfer)
   ============================================================================ */
} ]), app.directive("vfDropboxTransfer", [ "$http", "$q", function(N, z) {
    return {
        restrict: "A",
        scope: !1,
        link: function(u, t) {
            let f = u.dropbox = {
                state: "unavailable",
                files: [],
                saved: !1,
                fileUrl: null,
                folderUrl: null,
                rootFolder: !1,
                sdkReady: !1,
                selected: null,
                fixedDestination: !0,
                selectorVersion: 0
            }, r = "true" === t.attr("data-enabled"), p = t.attr("data-media-type"), m = {
                "X-Requested-With": "XmlHttpRequest"
            }, v = e => t.attr("data-" + e) || e, g = !1, w = !1;
            function h(e, t) {
                if (!g && ("transfer_start" !== e || !w) && ("transfer_start" === e || w)) {
                    w = "transfer_start" === e;
                    try {
                        "function" == typeof u.reportTransferStat && u.reportTransferStat(e, "dropbox", t ? {
                            error_message: t
                        } : void 0);
                    } catch (e) {}
                }
            }
            let y = null, b = null, _ = 0, x = !1, n = !1, S = new Map, o = new Set;
            async function E(e) {
                if (!o.has(e.token)) {
                    o.add(e.token);
                    try {
                        await window.fetch(e.cleanupUrl, {
                            method: "DELETE",
                            credentials: "include",
                            keepalive: !0,
                            headers: m
                        });
                    } catch (e) {}
                }
            }
            function e() {
                n = n || 0 < S.size || [ "validating", "preparing", "authorizing", "selecting", "uploading" ].includes(f.state), 
                x = !0, _++, w = !1, y && y.resolve();
                for (var e of S.values()) E(e);
                f.files = [], f.selectingUid = null, "unavailable" !== f.state && (f.state = "idle"), 
                f.selectingUid = null, u.busy = !1, U(), R(), F();
            }
            function i() {
                x && !g && (x = !1, n) && (n = !1, S.clear(), f.saved || I(v("cancelled")), T());
            }
            window.addEventListener("pagehide", e), window.addEventListener("pageshow", i);
            let d = null, l = null, c = null, k = null, A = null;
            function U() {
                if (null !== l && window.clearInterval(l), c && window.removeEventListener("message", c), 
                A && A.resolve(), A = null, d) try {
                    d.close();
                } catch (e) {}
                d = null, l = null, c = null;
                var e = k;
                k = null, e && e(Object.assign(new Error(v("cancelled")), {
                    cancelled: !0
                }));
            }
            function C() {
                return u.initializing || u.cloudTransferCompleted;
            }
            function T() {
                g || u.$applyAsync();
            }
            function I(e, t = !1) {
                f.saved = !1, f.message = e, u.status = e, u.isError = t;
            }
            function F() {
                u.muxServerActive = !1, u.muxIndeterminate = !1;
            }
            function D(e) {
                e = e && e.data;
                if (e && "ok" === e.status) return e.data;
                throw new Error(e && e.message || v("failed"));
            }
            function M(e) {
                return e && e.data && e.data.message || e && e.message || v("failed");
            }
            function R() {
                if (b) try {
                    b.close();
                } catch (e) {}
                b = null;
            }
            function L(e) {
                return e && /^[a-f0-9]{64}$/.test(e.token) && e.filename && Number.isFinite(e.expires_at) && e.expires_at > Date.now() && e.media_type === p && e.session_uid === String(localStorage.getItem("video_downloader:uid") || "").toLowerCase() && e.video_id === localStorage.getItem("video_downloader:download");
            }
            function s(e, t = !1) {
                g || (t && h("transfer_fail", e), w = !1, f.state = "idle", f.selectingUid = null, 
                u.busy = !1, U(), F(), R(), y = null, I(e, t), T());
            }
            async function P(e, t) {
                if (!g && !x && t === _) {
                    f.state = "uploading", I(v("saving")), U(), u.progress = 1, u.muxServerActive = !0, 
                    u.muxIndeterminate = !0;
                    var r = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join(""), n = e.workerOrigin, o = r;
                    if ("undefined" != typeof adonis) try {
                        (b = adonis.Ws(n.replace(/^https:/, "wss:").replace(/^http:/, "ws:"))).on("open", function() {
                            !g && b && b.subscribe("download:" + o).on("progress", function(e) {
                                g || "uploading" !== f.state || (u.progress = Math.min(99, Math.max(0, Number(e.pct) || 0)), 
                                u.muxIndeterminate = !!e.indeterminate, I(v("verifying" === e.phase ? "verifying" : "saving")), 
                                T());
                            });
                        }), b.connect();
                    } catch (e) {
                        R();
                    }
                    T();
                    try {
                        var i = D(await N.post(e.workerOrigin + "/api/dropbox/transfers/" + e.token, {
                            progress_channel: r
                        }, {
                            withCredentials: !0,
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && t === _) {
                            if (!i || "dropbox" !== i.destination || !/^id:[A-Za-z0-9_-]+$/.test(i.file_id)) throw new Error(v("failed"));
                            var a = new URL(i.file_url);
                            if ("https:" !== a.protocol || a.username || a.password || a.port || ![ atob("d3d3LmRyb3Bib3guY29t"), atob("ZHJvcGJveC5jb20=") ].includes(a.hostname)) throw new Error(v("failed"));
                            f.fileUrl = a.href, f.folderUrl = a.href, f.files = [], u.progress = 100, S.delete(e.token), 
                            h("transfer_end"), s(v("saved")), f.saved = !0, u.cloudCompletion = {
                                provider: "dropbox",
                                filename: i.filename || e.filename,
                                url: f.fileUrl,
                                libraryUrl: "function" == typeof u.cloudLibraryUrl ? u.cloudLibraryUrl(i.folder_uid) : "/cloud",
                                message: f.message
                            }, T();
                        }
                    } catch (e) {
                        x || t !== _ || s(M(e), !0);
                    }
                }
            }
            async function a(e, t) {
                let r = D(await N.post("/api/cloud-connections/dropbox/authorize", e ? {
                    reconnect_uid: e
                } : {}, {
                    timeout: y.promise,
                    headers: m
                }));
                if (g || x || t !== _) throw Object.assign(new Error(v("cancelled")), {
                    cancelled: !0
                });
                e = new URL(r.authorization_url);
                if (atob("aHR0cHM6Ly93d3cuZHJvcGJveC5jb20=") !== e.origin || !/^[a-f0-9]{64}$/.test(r.transaction_id)) throw new Error(v("failed"));
                let n = z.defer(), o = (k = n.reject, c = function(e) {
                    g || x || t !== _ || e.origin !== window.location.origin || e.source !== d || !e.data || "vf-dropbox-authorized" !== e.data.type || e.data.transaction_id !== r.transaction_id || (e.data.cancelled ? n.reject(Object.assign(new Error(v("cancelled")), {
                        cancelled: !0
                    })) : e.data.error ? n.reject(new Error(e.data.error)) : e.data.connection && /^[A-Za-z0-9]{15}$/.test(e.data.connection.uid) ? n.resolve(e.data.connection) : n.reject(new Error(v("failed"))));
                }, window.addEventListener("message", c), Date.now()), i = A = z.defer(), a = !0, s = !1;
                l = window.setInterval(function() {
                    (async () => {
                        if (a && !g && !x && t === _) if (6e5 <= Date.now() - o) n.reject(new Error(v("auth-timeout"))); else if (!s) {
                            s = !0;
                            try {
                                var e = D(await N.post("/api/cloud-connections/dropbox/authorization/" + r.transaction_id, {}, {
                                    timeout: i.promise,
                                    headers: m
                                }));
                                !a || g || x || t !== _ || e && !0 === e.pending || (e && e.cancelled ? n.reject(Object.assign(new Error(v("cancelled")), {
                                    cancelled: !0
                                })) : e && e.error ? n.reject(new Error(e.error)) : e && e.connection && /^[A-Za-z0-9]{15}$/.test(e.connection.uid) ? n.resolve(e.connection) : n.reject(new Error(v("failed"))));
                            } catch (e) {
                                a && !g && !x && t === _ && 400 <= e.status && e.status < 500 && 429 !== e.status && n.reject(new Error(M(e)));
                            } finally {
                                s = !1;
                            }
                        }
                    })();
                }, 1e3), d.location.replace(e.href);
                try {
                    return await n.promise;
                } finally {
                    a = !1, k = null, U();
                }
            }
            function V(e) {
                u.busy || C() || "idle" !== f.state || ((d = window.open("about:blank", "_blank", "popup,width=600,height=720")) ? (u.busy = !0, 
                f.state = "authorizing", y = z.defer(), I(v("authorizing")), (async (e, t) => {
                    try {
                        var r = await a(e, t);
                        if (!g && !x && t === _) {
                            if (e && r.uid !== e) throw new Error(v("failed"));
                            s(v("configured")), f.selectorVersion++, await f.selectConnection(r);
                        }
                    } catch (e) {
                        g || x || t !== _ || (f.selectorVersion++, s(M(e), !e.cancelled));
                    }
                })(e, ++_)) : (I(v("sdk-error"), !0), T()));
            }
            function $(e) {
                e.target && "vf-cloud-destination-modal" === e.target.id && [ "authorizing", "selecting" ].includes(f.state) && f.cancelSetup();
            }
            f.setAccount = async function(e) {
                var t = e && e.expired_at ? new Date(e.expired_at).getTime() : NaN;
                f.state = e && ("free" === e.plan || [ "silver", "gold", "diamond" ].includes(e.plan) && t > Date.now()) && r ? "idle" : "unavailable", 
                f.sdkReady = r;
            }, f.selectDestination = function() {
                u.busy || C() || "idle" !== f.state || (u.selectCloudDestination("dropbox"), u.cloudConnectionProvider = "dropbox", 
                u.cloudConnectionActions = u.dropboxConnectionActions, f.selectorVersion++);
            }, f.selectConnection = async function(e) {
                if (!u.busy && !C() && "idle" === f.state && e && "reconnect_required" !== e.availability) {
                    var t = ++_;
                    u.busy = !0, f.state = "selecting", f.selectingUid = e.uid, y = z.defer(), I(v("validating")), 
                    T();
                    try {
                        var r = D(await N.post("/api/cloud-connections/dropbox/" + e.uid + "/ensure", {}, {
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && t === _) {
                            if (!r || !r.connection || r.connection.uid !== e.uid || "ready" !== r.connection.availability) throw new Error(v("failed"));
                            s(v("configured")), f.selected = r.connection, u.selectCloudDestination("dropbox"), 
                            u.confirmCloudDestination(), T();
                        }
                    } catch (e) {
                        g || x || t !== _ || (f.selectorVersion++, s(M(e), !0));
                    }
                }
            }, u.dropboxConnectionActions = {
                select: e => f.selectConnection(e),
                add: () => f.addAccount(),
                reconnect: e => f.reconnect(e),
                pending: () => f.selectingUid,
                version: () => f.selectorVersion
            }, f.prepare = async function() {
                if (!u.busy && !C() && "idle" === f.state && u.video && f.selected && "ready" === f.selected.availability) {
                    let t = f.selected;
                    var n = f.files.find(e => L(e) && e.connection_uid === t.uid && e.destination_revision === t.destination.revision);
                    if (n) return f.retry(n);
                    var n = localStorage.getItem("video_downloader:uid"), o = localStorage.getItem("video_downloader:download");
                    if (n && o) {
                        w = !1, h("transfer_start");
                        let r = ++_;
                        u.busy = !0, f.state = "validating", I(v("validating")), f.pct = 0, u.progress = 1, 
                        u.downloadStarted = !0, u.downloadMode = "mux", u.attentionTarget = null, u.muxServerActive = !0, 
                        u.muxIndeterminate = !0, u.chunks = [], y = z.defer();
                        var i = (u.video.worker_domain || window.location.origin).replace(/\/+$/, "");
                        let e = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join("");
                        try {
                            var a = D(await N.post("/api/cloud-connections/dropbox/" + t.uid + "/validate", {
                                expected_revision: t.destination.revision
                            }, {
                                timeout: y.promise,
                                headers: m
                            }));
                            if (!g && !x && r === _) {
                                if (!a || !a.connection || a.connection.uid !== t.uid || "ready" !== a.connection.availability) throw new Error(v("failed"));
                                if (t = f.selected = a.connection, f.state = "preparing", I(v("preparing")), "undefined" != typeof adonis) try {
                                    var s = i.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
                                    (b = adonis.Ws(s)).on("open", function() {
                                        !g && r === _ && b && b.subscribe("download:" + e).on("progress", function(t) {
                                            if (!g && r === _ && "preparing" === f.state) {
                                                u.muxIndeterminate = !!t.indeterminate, f.pct = Math.min(99, Math.max(0, Number(t.pct) || 0)), 
                                                u.progress = f.pct || (t.indeterminate ? 1 : u.progress);
                                                let e = t.phase || v("preparing");
                                                t.elapsed_str && (e += " — " + t.elapsed_str + (t.total_str ? " / " + t.total_str : "")), 
                                                I(e), T();
                                            }
                                        });
                                    }), b.connect();
                                } catch (e) {
                                    R();
                                }
                                var d = (u.video.variants || []).reduce((e, t) => !e || Number(t.bandwidth || 0) > Number(e.bandwidth || 0) ? t : e, null), l = {
                                    progress_channel: e,
                                    threads: u.threads,
                                    connection_uid: t.uid,
                                    destination_revision: t.destination.revision,
                                    filename_base: u.cloudFilename && u.cloudFilename.value,
                                    folder_uid: "function" == typeof u.cloudLibraryFolderUid ? u.cloudLibraryFolderUid() : null,
                                    source_url: "hls" === p && d && d.uri || u.video.display_url
                                }, c = D(await N.post(i + "/api/dropbox/prepare/" + p + "/" + encodeURIComponent(n) + "/" + encodeURIComponent(o), l, {
                                    withCredentials: !0,
                                    timeout: y.promise,
                                    headers: m
                                }));
                                if (!L(c) || c.connection_uid !== t.uid || c.destination_revision !== t.destination.revision) throw new Error(v("failed"));
                                c.workerOrigin = i, c.cleanupUrl = i + "/api/dropbox/files/" + c.token, S.set(c.token, c), 
                                g || x || r !== _ ? E(c) : (f.files = [ c ], R(), await P(c, r));
                            }
                        } catch (e) {
                            r === _ && h("transfer_fail", M(e)), g || r !== _ || (I(M(e), !0), f.selectorVersion++);
                        } finally {
                            g || r !== _ || (f.state = "idle", u.busy = !1, F(), y = null, R(), T());
                        }
                    } else I(v("failed"), !0);
                }
            }, f.cancelAuthorization = function() {
                "authorizing" === f.state && (_++, y && y.resolve(), s(v("cancelled")));
            }, f.retry = async function(e) {
                u.busy || C() || "idle" !== f.state || (L(e) ? (h("transfer_start"), u.busy = !0, 
                y = z.defer(), await P(e, ++_)) : (f.files = [], I(v("expired"), !0)));
            }, f.manage = async function() {
                u.busy || C() || "idle" !== f.state || (await u.checkCloudAccess(), g) || x || f.selectDestination();
            }, f.cancelSetup = function() {
                [ "authorizing", "selecting" ].includes(f.state) && (_++, y && y.resolve(), s(v("cancelled")));
            }, f.addAccount = function() {
                V(null);
            }, f.reconnect = function(e) {
                e && V(e.uid);
            }, document.addEventListener("hidden.bs.modal", $), u.$on("$destroy", function() {
                document.removeEventListener("hidden.bs.modal", $), g = !0, e(), window.removeEventListener("pagehide", e), 
                window.removeEventListener("pageshow", i);
            });
        }
    };
/* ============================================================================
   Dropbox saver (vfDropboxSaver)
   ============================================================================ */
} ]), app.directive("vfDropboxSaver", [ "$http", "$q", function(F, D) {
    return {
        restrict: "A",
        scope: !1,
        link: function(l, t) {
            let c = l.dropbox = {
                state: "unavailable",
                files: [],
                message: "",
                pct: 0,
                savingToken: null,
                saved: !1
            }, u = (c.loginUrl = "/auth/google?returnTo=" + encodeURIComponent(window.location.pathname + window.location.search), 
            !1), f = !1;
            function p(e, t) {
                if (!u && ("transfer_start" !== e || !f) && ("transfer_start" === e || f)) {
                    f = "transfer_start" === e;
                    try {
                        "function" == typeof l.reportTransferStat && l.reportTransferStat(e, "dropbox", t ? {
                            error_message: t
                        } : void 0);
                    } catch (e) {}
                }
            }
            let m = null, v = null, g = {
                "X-Requested-With": "XmlHttpRequest"
            }, r = t.attr("data-app-key") || "", w = 0, h = !1, n = !1, y = new Map, o = new Set;
            async function b(e) {
                if (!o.has(e.token)) {
                    o.add(e.token);
                    try {
                        await window.fetch(e.cleanupUrl, {
                            method: "DELETE",
                            credentials: "include",
                            keepalive: !0,
                            headers: g
                        });
                    } catch (e) {}
                }
            }
            function e() {
                n = n || 0 < y.size || [ "preparing", "saving" ].includes(c.state), h = !0, w++, 
                f = !1, m && m.resolve();
                for (var e of y.values()) b(e);
                c.files = [], "unavailable" !== c.state && (c.state = "idle"), l.busy = !1, T(), 
                k();
            }
            function i() {
                h && !u && (h = !1, n) && (n = !1, y.clear(), c.saved || E(_("cancelled")), A());
            }
            window.addEventListener("pagehide", e), window.addEventListener("pageshow", i);
            let _ = e => t.attr("data-" + e) || e, x = t.attr("data-media-type");
            function S() {
                return l.initializing || l.cloudTransferCompleted;
            }
            function E(e, t = !1) {
                c.saved = !1, c.message = e, l.status = e, l.isError = t;
            }
            function k() {
                l.muxServerActive = !1, l.muxIndeterminate = !1;
            }
            function A() {
                u || l.$applyAsync();
            }
            function U(e) {
                e = e && e.data;
                if (e && "ok" === e.status) return e.data;
                throw new Error(e && e.message || _("failed"));
            }
            function C(e) {
                return e && e.data && e.data.message || e && e.message || _("failed");
            }
            function T() {
                if (v) try {
                    v.close();
                } catch (e) {}
                v = null;
            }
            function I(e) {
                if (e && /^[a-f0-9]{64}$/.test(e.token) && e.filename && Number.isFinite(e.expires_at)) try {
                    var t = new URL(e.download_url);
                    return ("https:" === t.protocol || "http:" === t.protocol && "localhost" === t.hostname) && !t.username && !t.password && !t.search && !t.hash && t.pathname === "/api/dropbox/files/" + e.token && e.expires_at > Date.now();
                } catch (e) {}
            }
            c.setAccount = function(e) {
                var t = e && e.expired_at ? new Date(e.expired_at).getTime() : NaN, e = e && ("free" === e.plan || [ "silver", "gold", "diamond" ].includes(e.plan) && t > Date.now());
                c.state = e && /^[a-zA-Z0-9]+$/.test(r) ? "idle" : "unavailable", "idle" !== c.state || document.getElementById("dropboxjs") || ((t = document.createElement("script")).id = "dropboxjs", 
                t.src = atob("aHR0cHM6Ly93d3cuZHJvcGJveC5jb20vc3RhdGljL2FwaS8yL2Ryb3BpbnMuanM="), t.setAttribute("data-app-key", r), 
                t.onerror = function() {
                    c.message = _("sdk-error"), A();
                }, document.head.appendChild(t));
            }, c.selectDestination = function() {
                l.busy || S() || "idle" !== c.state || l.selectCloudDestination("dropbox");
            }, c.prepare = async function() {
                if (!l.busy && !S() && "idle" === c.state && l.video) {
                    var t = localStorage.getItem("video_downloader:uid"), n = localStorage.getItem("video_downloader:download");
                    if (t && n) {
                        f = !1, p("transfer_start");
                        let r = ++w;
                        l.busy = !0, c.state = "preparing", E(_("preparing")), c.pct = 0, l.progress = 1, 
                        l.downloadStarted = !0, l.downloadMode = "mux", l.attentionTarget = null, l.muxServerActive = !0, 
                        l.muxIndeterminate = !0, l.chunks = [], m = D.defer();
                        var o = (l.video.worker_domain || window.location.origin).replace(/\/+$/, "");
                        let e = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join("");
                        try {
                            if ("undefined" != typeof adonis) try {
                                var i = o.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
                                (v = adonis.Ws(i)).on("open", function() {
                                    !u && r === w && v && v.subscribe("download:" + e).on("progress", function(t) {
                                        if (!u && r === w && "preparing" === c.state) {
                                            l.muxIndeterminate = !!t.indeterminate, c.pct = Math.min(99, Math.max(0, Number(t.pct) || 0)), 
                                            l.progress = c.pct || (t.indeterminate ? 1 : l.progress);
                                            let e = t.phase || _("preparing");
                                            t.elapsed_str && (e += " — " + t.elapsed_str + (t.total_str ? " / " + t.total_str : "")), 
                                            E(e), A();
                                        }
                                    });
                                }), v.connect();
                            } catch (e) {
                                T();
                            }
                            var a = (l.video.variants || []).reduce((e, t) => !e || Number(t.bandwidth || 0) > Number(e.bandwidth || 0) ? t : e, null), s = {
                                progress_channel: e,
                                threads: l.threads,
                                filename_base: l.cloudFilename && l.cloudFilename.value,
                                source_url: "hls" === x && a && a.uri || l.video.display_url
                            }, d = U(await F.post(o + "/api/dropbox/prepare/" + x + "/" + encodeURIComponent(t) + "/" + encodeURIComponent(n), s, {
                                withCredentials: !0,
                                headers: g,
                                timeout: m.promise
                            }));
                            if (!I(d)) throw new Error(_("failed"));
                            d.cleanupUrl = o + "/api/dropbox/files/" + d.token, y.set(d.token, d), u || h || r !== w ? b(d) : (c.files = [ d ], 
                            E(_("ready")), c.pct = 100, l.progress = 100);
                        } catch (e) {
                            r === w && p("transfer_fail", C(e)), u || r !== w || E(C(e), !0);
                        } finally {
                            u || r !== w || (c.state = "idle", l.busy = !1, k(), m = null, T(), A());
                        }
                    } else E(_("failed"), !0);
                }
            }, c.save = function(n) {
                if (!l.busy && !S() && "idle" === c.state) if (I(n)) if (window.Dropbox && window.Dropbox.isBrowserSupported()) {
                    p("transfer_start"), l.busy = !0, c.state = "saving", c.savingToken = n.token, c.pct = 0, 
                    l.progress = 0, E(_("saving"));
                    let t = w, r = !1;
                    try {
                        window.Dropbox.save({
                            files: [ {
                                url: n.download_url,
                                filename: n.filename
                            } ],
                            progress: function(e) {
                                u || h || t !== w || r || (c.pct = Math.round(100 * Math.max(0, Math.min(1, e))), 
                                l.progress = c.pct, A());
                            },
                            success: async function() {
                                if (!(u || h || t !== w || r)) {
                                    o("saved"), u || (c.files = c.files.filter(e => e.token !== n.token), A());
                                    try {
                                        U(await F.delete(n.cleanupUrl, {
                                            withCredentials: !0,
                                            headers: g
                                        })), y.delete(n.token);
                                    } catch (e) {}
                                }
                            },
                            cancel: function() {
                                o("cancelled");
                            },
                            error: function() {
                                o("save-error");
                            }
                        });
                    } catch (e) {
                        o("save-error");
                    }
                    function o(e) {
                        u || h || t !== w || r || (r = !0, "saved" === e && p("transfer_end"), "save-error" === e && p("transfer_fail", _("save-error")), 
                        f = !1, c.state = "idle", c.savingToken = null, l.busy = !1, c.saved = "saved" === e, 
                        c.saved && (c.fileUrl = atob("aHR0cHM6Ly93d3cuZHJvcGJveC5jb20vaG9tZQ=="), l.cloudCompletion = {
                            provider: "dropbox",
                            filename: n.filename,
                            url: c.fileUrl,
                            message: _(e)
                        }), c.message = _(e), l.status = c.message, l.isError = "save-error" === e, "saved" === e && (l.progress = 100), 
                        A());
                    }
                } else p("transfer_fail", _("sdk-error")), f = !1, E(_("sdk-error"), !0); else p("transfer_fail", _("expired")), 
                f = !1, E(_("expired"), !0), c.files = c.files.filter(e => e.token !== n.token);
            }, l.$on("$destroy", function() {
                u = !0, e(), window.removeEventListener("pagehide", e), window.removeEventListener("pageshow", i);
            });
        }
    };
/* ============================================================================
   OneDrive transfer (vfOnedriveTransfer)
   ============================================================================ */
} ]), app.directive("vfOnedriveTransfer", [ "$http", "$q", function(N, z) {
    return {
        restrict: "A",
        scope: !1,
        link: function(u, t) {
            let f = u.oneDrive = {
                state: "unavailable",
                files: [],
                saved: !1,
                fileUrl: null,
                folderUrl: null,
                rootFolder: !1,
                sdkReady: !1,
                selected: null,
                fixedDestination: !0,
                selectorVersion: 0
            }, r = "true" === t.attr("data-enabled"), p = t.attr("data-media-type"), m = {
                "X-Requested-With": "XmlHttpRequest"
            }, v = e => t.attr("data-" + e) || e, g = !1, w = !1;
            function h(e, t) {
                if (!g && ("transfer_start" !== e || !w) && ("transfer_start" === e || w)) {
                    w = "transfer_start" === e;
                    try {
                        "function" == typeof u.reportTransferStat && u.reportTransferStat(e, "onedrive", t ? {
                            error_message: t
                        } : void 0);
                    } catch (e) {}
                }
            }
            let y = null, b = null, _ = 0, x = !1, n = !1, S = new Map, o = new Set;
            async function E(e) {
                if (!o.has(e.token)) {
                    o.add(e.token);
                    try {
                        await window.fetch(e.cleanupUrl, {
                            method: "DELETE",
                            credentials: "include",
                            keepalive: !0,
                            headers: m
                        });
                    } catch (e) {}
                }
            }
            function e() {
                n = n || 0 < S.size || [ "validating", "preparing", "authorizing", "selecting", "uploading" ].includes(f.state), 
                x = !0, _++, w = !1, y && y.resolve();
                for (var e of S.values()) E(e);
                f.files = [], f.selectingUid = null, "unavailable" !== f.state && (f.state = "idle"), 
                f.selectingUid = null, u.busy = !1, U(), R(), F();
            }
            function i() {
                x && !g && (x = !1, n) && (n = !1, S.clear(), f.saved || I(v("cancelled")), T());
            }
            window.addEventListener("pagehide", e), window.addEventListener("pageshow", i);
            let d = null, l = null, c = null, k = null, A = null;
            function U() {
                if (null !== l && window.clearInterval(l), c && window.removeEventListener("message", c), 
                A && A.resolve(), A = null, d) try {
                    d.close();
                } catch (e) {}
                d = null, l = null, c = null;
                var e = k;
                k = null, e && e(Object.assign(new Error(v("cancelled")), {
                    cancelled: !0
                }));
            }
            function C() {
                return u.initializing || u.cloudTransferCompleted;
            }
            function T() {
                g || u.$applyAsync();
            }
            function I(e, t = !1) {
                f.saved = !1, f.message = e, u.status = e, u.isError = t;
            }
            function F() {
                u.muxServerActive = !1, u.muxIndeterminate = !1;
            }
            function D(e) {
                e = e && e.data;
                if (e && "ok" === e.status) return e.data;
                throw new Error(e && e.message || v("failed"));
            }
            function M(e) {
                return e && e.data && e.data.message || e && e.message || v("failed");
            }
            function R() {
                if (b) try {
                    b.close();
                } catch (e) {}
                b = null;
            }
            function L(e) {
                return e && /^[a-f0-9]{64}$/.test(e.token) && e.filename && Number.isFinite(e.expires_at) && e.expires_at > Date.now() && e.media_type === p && e.session_uid === String(localStorage.getItem("video_downloader:uid") || "").toLowerCase() && e.video_id === localStorage.getItem("video_downloader:download");
            }
            function s(e, t = !1) {
                g || (t && h("transfer_fail", e), w = !1, f.state = "idle", f.selectingUid = null, 
                u.busy = !1, U(), F(), R(), y = null, I(e, t), T());
            }
            async function P(e, t) {
                if (!g && !x && t === _) {
                    f.state = "uploading", I(v("saving")), U(), u.progress = 1, u.muxServerActive = !0, 
                    u.muxIndeterminate = !0;
                    var r = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join(""), n = e.workerOrigin, o = r;
                    if ("undefined" != typeof adonis) try {
                        (b = adonis.Ws(n.replace(/^https:/, "wss:").replace(/^http:/, "ws:"))).on("open", function() {
                            !g && b && b.subscribe("download:" + o).on("progress", function(e) {
                                g || "uploading" !== f.state || (u.progress = Math.min(99, Math.max(0, Number(e.pct) || 0)), 
                                u.muxIndeterminate = !!e.indeterminate, I(v("verifying" === e.phase ? "verifying" : "saving")), 
                                T());
                            });
                        }), b.connect();
                    } catch (e) {
                        R();
                    }
                    T();
                    try {
                        var i = D(await N.post(e.workerOrigin + "/api/onedrive/transfers/" + e.token, {
                            progress_channel: r
                        }, {
                            withCredentials: !0,
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && t === _) {
                            if (!i || "onedrive" !== i.destination || !/^[a-zA-Z0-9!_-]+$/.test(i.file_id)) throw new Error(v("failed"));
                            var a = new URL(i.file_url);
                            if ("https:" !== a.protocol || a.username || a.password || a.port || atob("b25lZHJpdmUubGl2ZS5jb20=") !== a.hostname && atob("bXkubWljcm9zb2Z0cGVyc29uYWxjb250ZW50LmNvbQ==") !== a.hostname && !new RegExp("^[a-z0-9-]+-my\\." + atob("c2hhcmVwb2ludC5jb20=") + "$").test(a.hostname)) throw new Error(v("failed"));
                            f.fileUrl = a.href, f.folderUrl = a.href, f.files = [], u.progress = 100, S.delete(e.token), 
                            h("transfer_end"), s(v("saved")), f.saved = !0, u.cloudCompletion = {
                                provider: "onedrive",
                                filename: i.filename || e.filename,
                                url: f.fileUrl,
                                libraryUrl: "function" == typeof u.cloudLibraryUrl ? u.cloudLibraryUrl(i.folder_uid) : "/cloud",
                                message: f.message
                            }, T();
                        }
                    } catch (e) {
                        x || t !== _ || s(M(e), !0);
                    }
                }
            }
            async function a(e, t) {
                let r = D(await N.post("/api/cloud-connections/onedrive/authorize", e ? {
                    reconnect_uid: e
                } : {}, {
                    timeout: y.promise,
                    headers: m
                }));
                if (g || x || t !== _) throw Object.assign(new Error(v("cancelled")), {
                    cancelled: !0
                });
                e = new URL(r.authorization_url);
                if (atob("aHR0cHM6Ly9sb2dpbi5taWNyb3NvZnRvbmxpbmUuY29t") !== e.origin || !/^[a-f0-9]{64}$/.test(r.transaction_id)) throw new Error(v("failed"));
                let n = z.defer(), o = (k = n.reject, c = function(e) {
                    g || x || t !== _ || e.origin !== window.location.origin || e.source !== d || !e.data || "vf-onedrive-authorized" !== e.data.type || e.data.transaction_id !== r.transaction_id || (e.data.cancelled ? n.reject(Object.assign(new Error(v("cancelled")), {
                        cancelled: !0
                    })) : e.data.error ? n.reject(new Error(e.data.error)) : e.data.connection && /^[A-Za-z0-9]{15}$/.test(e.data.connection.uid) ? n.resolve(e.data.connection) : n.reject(new Error(v("failed"))));
                }, window.addEventListener("message", c), Date.now()), i = A = z.defer(), a = !0, s = !1;
                l = window.setInterval(function() {
                    (async () => {
                        if (a && !g && !x && t === _) if (6e5 <= Date.now() - o) n.reject(new Error(v("auth-timeout"))); else if (!s) {
                            s = !0;
                            try {
                                var e = D(await N.post("/api/cloud-connections/onedrive/authorization/" + r.transaction_id, {}, {
                                    timeout: i.promise,
                                    headers: m
                                }));
                                !a || g || x || t !== _ || e && !0 === e.pending || (e && e.cancelled ? n.reject(Object.assign(new Error(v("cancelled")), {
                                    cancelled: !0
                                })) : e && e.error ? n.reject(new Error(e.error)) : e && e.connection && /^[A-Za-z0-9]{15}$/.test(e.connection.uid) ? n.resolve(e.connection) : n.reject(new Error(v("failed"))));
                            } catch (e) {
                                a && !g && !x && t === _ && 400 <= e.status && e.status < 500 && 429 !== e.status && n.reject(new Error(M(e)));
                            } finally {
                                s = !1;
                            }
                        }
                    })();
                }, 1e3), d.location.replace(e.href);
                try {
                    return await n.promise;
                } finally {
                    a = !1, k = null, U();
                }
            }
            function V(e) {
                u.busy || C() || "idle" !== f.state || ((d = window.open("about:blank", "_blank", "popup,width=600,height=720")) ? (u.busy = !0, 
                f.state = "authorizing", y = z.defer(), I(v("authorizing")), (async (e, t) => {
                    try {
                        var r = await a(e, t);
                        if (!g && !x && t === _) {
                            if (e && r.uid !== e) throw new Error(v("failed"));
                            s(v("configured")), f.selectorVersion++, await f.selectConnection(r);
                        }
                    } catch (e) {
                        g || x || t !== _ || (f.selectorVersion++, s(M(e), !e.cancelled));
                    }
                })(e, ++_)) : (I(v("sdk-error"), !0), T()));
            }
            function $(e) {
                e.target && "vf-cloud-destination-modal" === e.target.id && [ "authorizing", "selecting" ].includes(f.state) && f.cancelSetup();
            }
            f.setAccount = async function(e) {
                var t = e && e.expired_at ? new Date(e.expired_at).getTime() : NaN;
                f.state = e && ("free" === e.plan || [ "silver", "gold", "diamond" ].includes(e.plan) && t > Date.now()) && r ? "idle" : "unavailable", 
                f.sdkReady = r;
            }, f.selectDestination = function() {
                u.busy || C() || "idle" !== f.state || (u.selectCloudDestination("onedrive"), u.cloudConnectionProvider = "onedrive", 
                u.cloudConnectionActions = u.oneDriveConnectionActions, f.selectorVersion++);
            }, f.selectConnection = async function(e) {
                if (!u.busy && !C() && "idle" === f.state && e && "reconnect_required" !== e.availability) {
                    var t = ++_;
                    u.busy = !0, f.state = "selecting", f.selectingUid = e.uid, y = z.defer(), I(v("validating")), 
                    T();
                    try {
                        var r = D(await N.post("/api/cloud-connections/onedrive/" + e.uid + "/ensure", {}, {
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && t === _) {
                            if (!r || !r.connection || r.connection.uid !== e.uid || "ready" !== r.connection.availability) throw new Error(v("failed"));
                            s(v("configured")), f.selected = r.connection, u.selectCloudDestination("onedrive"), 
                            u.confirmCloudDestination(), T();
                        }
                    } catch (e) {
                        g || x || t !== _ || (f.selectorVersion++, s(M(e), !0));
                    }
                }
            }, u.oneDriveConnectionActions = {
                select: e => f.selectConnection(e),
                add: () => f.addAccount(),
                reconnect: e => f.reconnect(e),
                pending: () => f.selectingUid,
                version: () => f.selectorVersion
            }, f.prepare = async function() {
                if (!u.busy && !C() && "idle" === f.state && u.video && f.selected && "ready" === f.selected.availability) {
                    let t = f.selected;
                    var n = f.files.find(e => L(e) && e.connection_uid === t.uid && e.destination_revision === t.destination.revision);
                    if (n) return f.retry(n);
                    var n = localStorage.getItem("video_downloader:uid"), o = localStorage.getItem("video_downloader:download");
                    if (n && o) {
                        w = !1, h("transfer_start");
                        let r = ++_;
                        u.busy = !0, f.state = "validating", I(v("validating")), f.pct = 0, u.progress = 1, 
                        u.downloadStarted = !0, u.downloadMode = "mux", u.attentionTarget = null, u.muxServerActive = !0, 
                        u.muxIndeterminate = !0, u.chunks = [], y = z.defer();
                        var i = (u.video.worker_domain || window.location.origin).replace(/\/+$/, "");
                        let e = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join("");
                        try {
                            var a = D(await N.post("/api/cloud-connections/onedrive/" + t.uid + "/validate", {
                                expected_revision: t.destination.revision
                            }, {
                                timeout: y.promise,
                                headers: m
                            }));
                            if (!g && !x && r === _) {
                                if (!a || !a.connection || a.connection.uid !== t.uid || "ready" !== a.connection.availability) throw new Error(v("failed"));
                                if (t = f.selected = a.connection, f.state = "preparing", I(v("preparing")), "undefined" != typeof adonis) try {
                                    var s = i.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
                                    (b = adonis.Ws(s)).on("open", function() {
                                        !g && r === _ && b && b.subscribe("download:" + e).on("progress", function(t) {
                                            if (!g && r === _ && "preparing" === f.state) {
                                                u.muxIndeterminate = !!t.indeterminate, f.pct = Math.min(99, Math.max(0, Number(t.pct) || 0)), 
                                                u.progress = f.pct || (t.indeterminate ? 1 : u.progress);
                                                let e = t.phase || v("preparing");
                                                t.elapsed_str && (e += " — " + t.elapsed_str + (t.total_str ? " / " + t.total_str : "")), 
                                                I(e), T();
                                            }
                                        });
                                    }), b.connect();
                                } catch (e) {
                                    R();
                                }
                                var d = (u.video.variants || []).reduce((e, t) => !e || Number(t.bandwidth || 0) > Number(e.bandwidth || 0) ? t : e, null), l = {
                                    progress_channel: e,
                                    threads: u.threads,
                                    connection_uid: t.uid,
                                    destination_revision: t.destination.revision,
                                    filename_base: u.cloudFilename && u.cloudFilename.value,
                                    folder_uid: "function" == typeof u.cloudLibraryFolderUid ? u.cloudLibraryFolderUid() : null,
                                    source_url: "hls" === p && d && d.uri || u.video.display_url
                                }, c = D(await N.post(i + "/api/onedrive/prepare/" + p + "/" + encodeURIComponent(n) + "/" + encodeURIComponent(o), l, {
                                    withCredentials: !0,
                                    timeout: y.promise,
                                    headers: m
                                }));
                                if (!L(c) || c.connection_uid !== t.uid || c.destination_revision !== t.destination.revision) throw new Error(v("failed"));
                                c.workerOrigin = i, c.cleanupUrl = i + "/api/onedrive/files/" + c.token, S.set(c.token, c), 
                                g || x || r !== _ ? E(c) : (f.files = [ c ], R(), await P(c, r));
                            }
                        } catch (e) {
                            r === _ && h("transfer_fail", M(e)), g || r !== _ || (I(M(e), !0), f.selectorVersion++);
                        } finally {
                            g || r !== _ || (f.state = "idle", u.busy = !1, F(), y = null, R(), T());
                        }
                    } else I(v("failed"), !0);
                }
            }, f.cancelAuthorization = function() {
                "authorizing" === f.state && (_++, y && y.resolve(), s(v("cancelled")));
            }, f.retry = async function(e) {
                u.busy || C() || "idle" !== f.state || (L(e) ? (h("transfer_start"), u.busy = !0, 
                y = z.defer(), await P(e, ++_)) : (f.files = [], I(v("expired"), !0)));
            }, f.manage = async function() {
                u.busy || C() || "idle" !== f.state || (await u.checkCloudAccess(), g) || x || f.selectDestination();
            }, f.cancelSetup = function() {
                [ "authorizing", "selecting" ].includes(f.state) && (_++, y && y.resolve(), s(v("cancelled")));
            }, f.addAccount = function() {
                V(null);
            }, f.reconnect = function(e) {
                e && V(e.uid);
            }, document.addEventListener("hidden.bs.modal", $), u.$on("$destroy", function() {
                document.removeEventListener("hidden.bs.modal", $), g = !0, e(), window.removeEventListener("pagehide", e), 
                window.removeEventListener("pageshow", i);
            });
        }
    };
/* ============================================================================
   Google Drive transfer (vfGoogleDriveTransfer)
   ============================================================================ */
} ]), app.directive("vfGoogleDriveTransfer", [ "$http", "$q", function(j, W) {
    return {
        restrict: "A",
        scope: !1,
        link: function(u, t) {
            let f = u.googleDrive = {
                state: "unavailable",
                files: [],
                saved: !1,
                fileUrl: null,
                folderUrl: null,
                rootFolder: !1,
                sdkReady: !1,
                selected: null,
                editing: null,
                selectorVersion: 0
            }, r = t.attr("data-client-id") || "", i = t.attr("data-api-key") || "", a = t.attr("data-app-id") || "", p = t.attr("data-media-type"), m = {
                "X-Requested-With": "XmlHttpRequest"
            }, v = e => t.attr("data-" + e) || e, g = !1, w = !1;
            function h(e, t) {
                if (!g && ("transfer_start" !== e || !w) && ("transfer_start" === e || w)) {
                    w = "transfer_start" === e;
                    try {
                        "function" == typeof u.reportTransferStat && u.reportTransferStat(e, "google_drive", t ? {
                            error_message: t
                        } : void 0);
                    } catch (e) {}
                }
            }
            let y = null, b = null, _ = 0, x = !1, n = !1, S = new Map, o = new Set;
            async function E(e) {
                if (!o.has(e.token)) {
                    o.add(e.token);
                    try {
                        await window.fetch(e.cleanupUrl, {
                            method: "DELETE",
                            credentials: "include",
                            keepalive: !0,
                            headers: m
                        });
                    } catch (e) {}
                }
            }
            function e() {
                n = n || 0 < S.size || [ "validating", "preparing", "authorizing", "choosing", "uploading" ].includes(f.state), 
                x = !0, _++, w = !1, y && y.resolve();
                for (var e of S.values()) E(e);
                f.files = [], "unavailable" !== f.state && (f.state = "idle"), u.busy = !1, d && d.setVisible(!1), 
                M(!1), F(), C();
            }
            function s() {
                x && !g && (x = !1, n) && (n = !1, S.clear(), f.saved || U(v("cancelled")), A());
            }
            window.addEventListener("pagehide", e), window.addEventListener("pageshow", s);
            let d = null, l = null, c = null;
            function k() {
                return u.initializing || u.cloudTransferCompleted;
            }
            function A() {
                g || u.$applyAsync();
            }
            function U(e, t = !1) {
                f.saved = !1, f.message = e, u.status = e, u.isError = t;
            }
            function C() {
                u.muxServerActive = !1, u.muxIndeterminate = !1;
            }
            function T(e) {
                e = e && e.data;
                if (e && "ok" === e.status) return e.data;
                throw new Error(e && e.message || v("failed"));
            }
            function I(e) {
                return e && e.data && e.data.message || e && e.message || v("failed");
            }
            function F() {
                if (b) try {
                    b.close();
                } catch (e) {}
                b = null;
            }
            function D(e) {
                return e && /^[a-f0-9]{64}$/.test(e.token) && e.filename && Number.isFinite(e.expires_at) && e.expires_at > Date.now() && e.media_type === p && e.session_uid === String(localStorage.getItem("video_downloader:uid") || "").toLowerCase() && e.video_id === localStorage.getItem("video_downloader:download") && /^[A-Za-z0-9]{15}$/.test(e.connection_uid || "") && Number.isSafeInteger(e.destination_revision) && /^[A-Za-z0-9_-]{1,255}$/.test(e.folder_id || "");
            }
            function P() {
                if (!l) {
                    null !== c && (window.cancelAnimationFrame(c), c = null);
                    var e = document.documentElement;
                    let t = document.body;
                    var r, n = {
                        "--vf-drive-scroll-top": -(window.scrollY || 0) + "px",
                        "--vf-drive-scroll-left": -(window.scrollX || 0) + "px",
                        "--vf-drive-body-padding": window.getComputedStyle(t).paddingRight || "0px",
                        "--vf-drive-scrollbar": Math.max(0, window.innerWidth - e.clientWidth) + "px"
                    };
                    l = {
                        x: window.scrollX || 0,
                        y: window.scrollY || 0,
                        focus: document.activeElement,
                        properties: Object.keys(n).map(e => ({
                            name: e,
                            value: t.style.getPropertyValue(e),
                            priority: t.style.getPropertyPriority(e)
                        }))
                    };
                    for (r of Object.keys(n)) t.style.setProperty(r, n[r]);
                    e.classList.add("vf-google-drive-dialog-open");
                }
            }
            function M(e = !0) {
                if ((l || !e) && (null !== c && (window.cancelAnimationFrame(c), c = null), l)) {
                    let t = l;
                    l = null, document.documentElement.classList.remove("vf-google-drive-dialog-open");
                    for (var r of t.properties) r.value ? document.body.style.setProperty(r.name, r.value, r.priority) : document.body.style.removeProperty(r.name);
                    if (e) {
                        let e = () => window.scrollTo({
                            left: t.x,
                            top: t.y,
                            behavior: "instant"
                        });
                        e(), c = window.requestAnimationFrame(() => {
                            c = null, g || (t.focus && t.focus.isConnected && !t.focus.disabled && t.focus.focus({
                                preventScroll: !0
                            }), e());
                        });
                    }
                }
            }
            async function V(e, t) {
                let r = document.getElementById(e);
                if (r && r.vfLoad) return r.vfLoad;
                (r = document.createElement("script")).id = e, r.src = t, r.async = !0;
                let n = W.defer();
                return r.vfLoad = n.promise, r.onload = () => n.resolve(), r.onerror = () => {
                    r.remove(), n.reject(new Error(v("sdk-error")));
                }, document.head.appendChild(r), n.promise;
            }
            function R(e, t = !1) {
                g || (t && h("transfer_fail", e), w = !1, d && d.setVisible(!1), M(), f.state = "idle", 
                u.busy = !1, C(), F(), y = null, U(e, t), A());
            }
            async function $(e, t) {
                if (!g && !x && t === _) {
                    f.state = "uploading", U(v("saving")), u.progress = 1, u.muxServerActive = !0, u.muxIndeterminate = !0;
                    var r = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join(""), n = e.workerOrigin, o = r, i = t;
                    if ("undefined" != typeof adonis) try {
                        (b = adonis.Ws(n.replace(/^https:/, "wss:").replace(/^http:/, "ws:"))).on("open", function() {
                            !g && i === _ && b && b.subscribe("download:" + o).on("progress", function(e) {
                                g || i !== _ || "uploading" !== f.state || (u.progress = Math.min(99, Math.max(0, Number(e.pct) || 0)), 
                                u.muxIndeterminate = !!e.indeterminate, U(v("verifying" === e.phase ? "verifying" : "saving")), 
                                A());
                            });
                        }), b.connect();
                    } catch (e) {
                        F();
                    }
                    A();
                    try {
                        var a = T(await j.post(e.workerOrigin + "/api/google-drive/transfers/" + e.token, {
                            progress_channel: r
                        }, {
                            withCredentials: !0,
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && t === _) {
                            if (!a || "google_drive" !== a.destination || !/^[a-zA-Z0-9_-]+$/.test(a.file_id)) throw new Error(v("failed"));
                            f.fileUrl = atob("aHR0cHM6Ly9kcml2ZS5nb29nbGUuY29tL2ZpbGUvZC8=") + encodeURIComponent(a.file_id) + "/view", 
                            f.rootFolder = "root" === e.folder_id, f.folderUrl = f.rootFolder ? atob("aHR0cHM6Ly9kcml2ZS5nb29nbGUuY29tL2RyaXZlL215LWRyaXZl") : atob("aHR0cHM6Ly9kcml2ZS5nb29nbGUuY29tL2RyaXZlL2ZvbGRlcnMv") + encodeURIComponent(e.folder_id), 
                            f.files = [], u.progress = 100, S.delete(e.token), h("transfer_end"), R(v("saved")), 
                            f.saved = !0, u.cloudCompletion = {
                                provider: "google_drive",
                                filename: a.filename || e.filename,
                                url: f.folderUrl,
                                libraryUrl: "function" == typeof u.cloudLibraryUrl ? u.cloudLibraryUrl(a.folder_uid) : "/cloud",
                                message: f.message
                            }, A();
                        }
                    } catch (e) {
                        x || t !== _ || (R(I(e), !0), f.selectorVersion++);
                    }
                }
            }
            async function N(e, t, r) {
                t = T(await j.patch("/api/cloud-connections/google-drive/" + e.uid + "/destination", {
                    folder_id: t,
                    expected_revision: e.destination.revision
                }, {
                    timeout: y.promise,
                    headers: m
                }));
                if (!g && !x && r === _) {
                    if (!t || !t.connection || t.connection.uid !== e.uid || "ready" !== t.connection.availability) throw new Error(v("failed"));
                    R(v("configured")), f.selectorVersion++, f.selectConnection(t.connection);
                }
            }
            function L(e, t) {
                g || x || t !== _ || (e && [ 401, 409 ].includes(e.status) && (f.editing = null, 
                f.selectorVersion++), R(I(e), !0));
            }
            function z(s) {
                if (!u.busy && !k() && "idle" === f.state) if (f.sdkReady) {
                    u.busy = !0, f.state = "authorizing", y = W.defer(), U(v("authorizing"));
                    let t = ++_;
                    try {
                        P(), window.google.accounts.oauth2.initCodeClient({
                            client_id: r,
                            scope: atob("aHR0cHM6Ly93d3cuZ29vZ2xlYXBpcy5jb20vYXV0aC9kcml2ZS5maWxl"),
                            include_granted_scopes: !1,
                            ux_mode: "popup",
                            select_account: !0,
                            callback: async e => {
                                var r = s, n = t;
                                if (!g && !x && n === _ && "authorizing" === f.state) try {
                                    if ("access_denied" === e.error || !e.code && !e.error) R(v("cancelled")); else {
                                        if (e.error) throw new Error(v("failed"));
                                        let t = T(await j.post("/api/cloud-connections/google-drive", {
                                            code: e.code,
                                            ...r ? {
                                                reconnect_uid: r
                                            } : {}
                                        }, {
                                            timeout: y.promise,
                                            headers: m
                                        }));
                                        if (!g && !x && n === _) {
                                            if (!t || !t.connection || !/^[A-Za-z0-9]{15}$/.test(t.connection.uid)) throw new Error(v("failed"));
                                            var o = T(await j.get("/api/cloud-connections/google-drive", {
                                                cache: !1
                                            }));
                                            if (!g && !x && n === _) {
                                                var i, a = o && Array.isArray(o.connections) && o.connections.find(e => e.uid === t.connection.uid);
                                                if (!a) throw new Error(v("failed"));
                                                f.selectorVersion++, r && a.destination.folder_id ? (i = T(await j.post("/api/cloud-connections/google-drive/" + a.uid + "/validate", {
                                                    expected_revision: a.destination.revision
                                                }, {
                                                    timeout: y.promise,
                                                    headers: m
                                                })), g || x || n !== _ || (R(v("configured")), f.selectConnection(i.connection))) : (R(v("configure")), 
                                                f.updateDestination(a));
                                            }
                                        }
                                    }
                                } catch (e) {
                                    x || n !== _ || (f.selectorVersion++, R(I(e), !0));
                                }
                            },
                            error_callback: e => {
                                g || x || t !== _ || "authorizing" !== f.state || (e && "popup_closed" === e.type ? R(v("cancelled")) : R(v("sdk-error"), !0));
                            }
                        }).requestCode();
                    } catch (e) {
                        R(v("sdk-error"), !0);
                    }
                } else U(v("sdk-error"), !0);
            }
            function O(e) {
                e.target && "vf-cloud-destination-modal" === e.target.id && [ "authorizing", "choosing" ].includes(f.state) && f.cancelSetup();
            }
            function B(e) {
                "choosing" === f.state && e.target && "function" == typeof e.target.closest && e.target.closest(".picker-dialog") && e.stopImmediatePropagation();
            }
            f.setAccount = async function(e) {
                var t = e && e.expired_at ? new Date(e.expired_at).getTime() : NaN;
                if (f.state = e && ("free" === e.plan || [ "silver", "gold", "diamond" ].includes(e.plan) && t > Date.now()) && r && i && /^\d+$/.test(a) ? "idle" : "unavailable", 
                "idle" === f.state && !f.sdkReady) {
                    try {
                        await V("vf-google-gis", atob("aHR0cHM6Ly9hY2NvdW50cy5nb29nbGUuY29tL2dzaS9jbGllbnQ=")), await V("vf-google-api", atob("aHR0cHM6Ly9hcGlzLmdvb2dsZS5jb20vanMvYXBpLmpz"));
                        let e = W.defer();
                        window.gapi.load("picker", {
                            callback: () => e.resolve(),
                            onerror: () => e.reject(new Error(v("sdk-error"))),
                            timeout: 15e3,
                            ontimeout: () => e.reject(new Error(v("sdk-error")))
                        }), await e.promise, g || (f.sdkReady = !0);
                    } catch (e) {
                        g || U(I(e), !0);
                    }
                    A();
                }
            }, f.selectDestination = function() {
                u.busy || k() || "idle" !== f.state || (u.selectCloudDestination("google_drive"), 
                u.cloudConnectionProvider = "google-drive", u.cloudConnectionActions = u.googleDriveConnectionActions, 
                f.editing = null, f.selectorVersion++);
            }, f.selectConnection = function(e) {
                !u.busy && !k() && "idle" === f.state && e && [ "ready", "unconfigured", "attention_required" ].includes(e.availability) && (f.selected = e, 
                f.editing = null, u.selectCloudDestination("google_drive"), u.confirmCloudDestination(), 
                "ready" !== e.availability && (f.editing = e), A());
            }, u.googleDriveConnectionActions = {
                select: e => f.selectConnection(e),
                add: () => f.addAccount(),
                update: e => f.updateDestination(e),
                reconnect: e => f.reconnect(e),
                version: () => f.selectorVersion
            }, f.prepare = async function() {
                if (!u.busy && !k() && "idle" === f.state && u.video && f.selected && "ready" === f.selected.availability) {
                    let t = f.selected;
                    var n = f.files.find(e => D(e) && e.connection_uid === t.uid && e.destination_revision === t.destination.revision);
                    if (n) return f.retry(n);
                    var n = localStorage.getItem("video_downloader:uid"), o = localStorage.getItem("video_downloader:download");
                    if (n && o) {
                        w = !1, h("transfer_start");
                        let r = ++_;
                        u.busy = !0, f.state = "validating", U(v("validating")), f.pct = 0, u.progress = 1, 
                        u.downloadStarted = !0, u.downloadMode = "mux", u.attentionTarget = null, u.muxServerActive = !0, 
                        u.muxIndeterminate = !0, u.chunks = [], y = W.defer();
                        var i = (u.video.worker_domain || window.location.origin).replace(/\/+$/, "");
                        let e = Array.from(window.crypto.getRandomValues(new Uint8Array(16))).map(e => e.toString(16).padStart(2, "0")).join("");
                        try {
                            var a = T(await j.post("/api/cloud-connections/google-drive/" + t.uid + "/validate", {
                                expected_revision: t.destination.revision
                            }, {
                                timeout: y.promise,
                                headers: m
                            }));
                            if (!g && !x && r === _) {
                                if (!a || !a.connection || a.connection.uid !== t.uid || "ready" !== a.connection.availability) throw new Error(v("failed"));
                                if (f.selected = a.connection, f.state = "preparing", U(v("preparing")), "undefined" != typeof adonis) try {
                                    var s = i.replace(/^https:/, "wss:").replace(/^http:/, "ws:");
                                    (b = adonis.Ws(s)).on("open", function() {
                                        !g && r === _ && b && b.subscribe("download:" + e).on("progress", function(t) {
                                            if (!g && r === _ && "preparing" === f.state) {
                                                u.muxIndeterminate = !!t.indeterminate, f.pct = Math.min(99, Math.max(0, Number(t.pct) || 0)), 
                                                u.progress = f.pct || (t.indeterminate ? 1 : u.progress);
                                                let e = t.phase || v("preparing");
                                                t.elapsed_str && (e += " — " + t.elapsed_str + (t.total_str ? " / " + t.total_str : "")), 
                                                U(e), A();
                                            }
                                        });
                                    }), b.connect();
                                } catch (e) {
                                    F();
                                }
                                var d = (u.video.variants || []).reduce((e, t) => !e || Number(t.bandwidth || 0) > Number(e.bandwidth || 0) ? t : e, null), l = {
                                    progress_channel: e,
                                    threads: u.threads,
                                    connection_uid: t.uid,
                                    destination_revision: t.destination.revision,
                                    filename_base: u.cloudFilename && u.cloudFilename.value,
                                    folder_uid: "function" == typeof u.cloudLibraryFolderUid ? u.cloudLibraryFolderUid() : null,
                                    source_url: "hls" === p && d && d.uri || u.video.display_url
                                }, c = T(await j.post(i + "/api/google-drive/prepare/" + p + "/" + encodeURIComponent(n) + "/" + encodeURIComponent(o), l, {
                                    withCredentials: !0,
                                    timeout: y.promise,
                                    headers: m
                                }));
                                if (!D(c) || c.connection_uid !== t.uid || c.destination_revision !== t.destination.revision) throw new Error(v("failed"));
                                c.workerOrigin = i, c.cleanupUrl = i + "/api/google-drive/files/" + c.token, S.set(c.token, c), 
                                g || x || r !== _ ? E(c) : (f.files = [ c ], F(), await $(c, r));
                            }
                        } catch (e) {
                            r === _ && h("transfer_fail", I(e)), g || r !== _ || (U(I(e), !0), f.selectorVersion++);
                        } finally {
                            g || r !== _ || (f.state = "idle", u.busy = !1, C(), y = null, F(), A());
                        }
                    } else U(v("failed"), !0);
                }
            }, f.retry = async function(e) {
                u.busy || k() || "idle" !== f.state || (D(e) ? (h("transfer_start"), u.busy = !0, 
                y = W.defer(), await $(e, ++_)) : (f.files = [], U(v("expired"), !0)));
            }, f.manage = async function() {
                u.busy || k() || "idle" !== f.state || (await u.checkCloudAccess(), g) || x || f.selectDestination();
            }, f.updateDestination = function(e) {
                u.busy || k() || "idle" !== f.state || e && (f.selectConnection(e), f.editing = e, 
                U(v("configure")), A());
            }, f.cancelSetup = function() {
                "uploading" !== f.state && "preparing" !== f.state && "validating" !== f.state && (_++, 
                y && y.resolve(), f.editing = null, R(v("cancelled")));
            }, f.chooseRoot = async function() {
                if (!u.busy && !k() && "idle" === f.state && f.editing) {
                    var e = f.editing, t = ++_;
                    u.busy = !0, f.state = "choosing", y = W.defer();
                    try {
                        await N(e, "root", t);
                    } catch (e) {
                        L(e, t);
                    }
                }
            }, f.chooseFolder = async function() {
                if (!u.busy && !k() && "idle" === f.state && f.editing) if (f.sdkReady) {
                    let t = f.editing, r = ++_;
                    u.busy = !0, f.state = "choosing", y = W.defer(), U(v("choosing"));
                    try {
                        P();
                        var e = T(await j.post("/api/cloud-connections/google-drive/" + t.uid + "/picker-token", {}, {
                            timeout: y.promise,
                            headers: m
                        }));
                        if (!g && !x && r === _) {
                            if (!e || !e.picker_access_token) throw new Error(v("failed"));
                            var n = new window.google.picker.DocsView(window.google.picker.ViewId.FOLDERS).setIncludeFolders(!0).setSelectFolderEnabled(!0).setOwnedByMe(!0).setMode(window.google.picker.DocsViewMode.LIST).setParent("root").setLabel(v("my-drive")), o = new window.google.picker.DocsView(window.google.picker.ViewId.FOLDERS).setIncludeFolders(!0).setSelectFolderEnabled(!0).setEnableDrives(!0).setMode(window.google.picker.DocsViewMode.LIST).setLabel(v("shared-drives"));
                            (d = (new window.google.picker.PickerBuilder).setAppId(a).setDeveloperKey(i).setOAuthToken(e.picker_access_token).setOrigin(window.location.origin).addView(n).addView(o).setCallback(async function(e) {
                                if (!g && !x && r === _ && "choosing" === f.state) if (e.action === window.google.picker.Action.CANCEL) R(v("cancelled")); else if (e.action === window.google.picker.Action.PICKED && e.docs && e.docs[0]) {
                                    d && d.setVisible(!1), M();
                                    try {
                                        await N(t, e.docs[0].id, r);
                                    } catch (e) {
                                        L(e, r);
                                    }
                                }
                            }).build()).setVisible(!0), A();
                        }
                    } catch (e) {
                        L(e, r);
                    }
                } else U(v("sdk-error"), !0);
            }, f.addAccount = function() {
                z();
            }, f.reconnect = function(e) {
                e && z(e.uid);
            }, document.addEventListener("focusin", B, !0), document.addEventListener("hidden.bs.modal", O), 
            u.$on("$destroy", function() {
                document.removeEventListener("focusin", B, !0), document.removeEventListener("hidden.bs.modal", O), 
                g = !0, e(), window.removeEventListener("pagehide", e), window.removeEventListener("pageshow", s);
            });
        }
    };
/* ============================================================================
   Cloud connection selector (vfCloudConnectionSelector)
   ============================================================================ */
} ]), app.directive("vfCloudConnectionSelector", [ "$http", function(c) {
    return {
        restrict: "E",
        scope: {
            provider: "@",
            refreshKey: "@",
            disabled: "=?",
            pendingUid: "<?",
            onSelect: "&",
            onAdd: "&",
            onUpdate: "&",
            onReconnect: "&"
        },
        template: '<div class="vf-cloud-connections mb-2"><p class="small text-muted" ng-if="ui.loading" role="status" ng-bind="ui.text(\'loading\')"></p><div class="alert alert-danger" ng-if="ui.error" role="alert"><span ng-bind="ui.error"></span> <button type="button" class="btn btn-sm btn-outline-primary" ng-click="ui.load()" ng-bind="ui.text(\'retry\')"></button></div><p class="small text-muted" ng-if="!ui.loading && !ui.error && !ui.connections.length" ng-bind="ui.text(\'empty\')"></p><div class="vf-cloud-folder-list" ng-if="!ui.loading"><button type="button" class="vf-cloud-folder-option" ng-repeat="connection in ui.connections track by connection.uid" ng-disabled="disabled" ng-attr-aria-busy="{{ pendingUid === connection.uid }}" ng-click="connection.availability === \'reconnect_required\' ? onReconnect({connection: connection}) : onSelect({connection: connection})"><span class="vf-cloud-folder-icon"><i class="bi bi-person-fill" aria-hidden="true"></i></span><span class="vf-cloud-account-info"><strong class="text-break" ng-bind="connection.account_email || connection.account_label"></strong><small class="text-break" ng-bind="connection.destination.name || ui.text(\'unconfigured\')"></small><small ng-if="connection.availability === \'reconnect_required\'" ng-bind="provider === \'onedrive\' ? ui.text(\'reconnect-hint\') : ui.text(\'reconnect\')"></small><small ng-if="connection.availability === \'attention_required\'" ng-bind="ui.text(\'attention\')"></small></span><span ng-if="pendingUid === connection.uid" class="spinner-border spinner-border-sm text-primary ms-auto flex-shrink-0" role="status" aria-label="{{ ui.text(\'selecting\') }}"></span><i ng-if="pendingUid !== connection.uid" class="bi bi-chevron-right ms-auto" aria-hidden="true"></i></button><button type="button" class="vf-cloud-folder-option" ng-disabled="ui.loading || disabled" ng-click="onAdd()"><span class="vf-cloud-folder-icon"><i class="bi bi-plus-lg" aria-hidden="true"></i></span><span><strong ng-bind="ui.text(\'add-account\')"></strong></span><i class="bi bi-chevron-right ms-auto" aria-hidden="true"></i></button></div></div>',
        link: function(i, t) {
            let a = 0, s = !1, d = {
                "google-drive": "google_drive",
                onedrive: "onedrive",
                dropbox: "dropbox"
            }, l = i.ui = {
                loading: !1,
                error: null,
                connections: [],
                text: e => t.attr("data-" + e) || e,
                load: async function() {
                    let t = ++a, r = i.provider;
                    l.connections = [], l.error = null, l.loading = !0;
                    try {
                        if (!Object.prototype.hasOwnProperty.call(d, r)) throw new Error(l.text("failed"));
                        var e = await c.get("/api/cloud-connections/" + r, {
                            cache: !1,
                            headers: {
                                "Cache-Control": "no-cache"
                            }
                        }), n = e && e.data;
                        if (!n || "ok" !== n.status) throw new Error(n && n.message || l.text("failed"));
                        var o = n.data && n.data.connections;
                        if (!Array.isArray(o) || o.some(e => !(e && /^[A-Za-z0-9]{15}$/.test(e.uid) && e.provider === d[r] && e.destination && Number.isSafeInteger(e.destination.revision) && [ "ready", "unconfigured", "attention_required", "reconnect_required" ].includes(e.availability)))) throw new Error(l.text("failed"));
                        s || a !== t || (l.connections = o);
                    } catch (e) {
                        s || a !== t || (l.error = e && e.data && e.data.message || e.message || l.text("failed"));
                    } finally {
                        s || a !== t || (l.loading = !1, i.$applyAsync());
                    }
                }
            };
            i.$watch("provider", l.load), i.$watch("refreshKey", function(e, t) {
                e !== t && l.load();
            }), i.$on("$destroy", function() {
                s = !0, a++;
            });
        }
    };
} ]);

// Explicit bootstrap: this file is deferred, and so is everything else on
// the page — Angular's auto-bootstrap (jQuery.ready -> angularInit) can run
// before the module above is registered, which used to throw
// [$injector:modulerr] and leave the page ng-cloaked. Bootstrapping right
// here ties the injector to module registration; the guard keeps it
// idempotent.
if (!angular.element(document.body).injector()) {
    angular.bootstrap(document.body, ["app"]);
}