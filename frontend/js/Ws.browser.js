/* ============================================================================
   Ws.browser.js — adonis-websocket client (UMD: global.adonis.Ws).

   No features added or removed: this is the same program, only formatted
   (terser beautify, no compress/mangle) and given section banners. The
   bundled dependencies (Babel helpers, Emittery, querystring, ms,
   debugjs, Socket, Connection) are preserved verbatim; identifiers
   are intentionally unchanged so behaviour is identical.
   Loaded after the polyfill (regeneratorRuntime) and before disk.js.
   ============================================================================ */
(function(global, factory) {
    typeof exports === "object" && typeof module !== "undefined" ? module.exports = factory() : typeof define === "function" && define.amd ? define(factory) : (global.adonis = global.adonis || {}, 
    global.adonis.Ws = factory());
})(this, function() {
    "use strict";
/* ============================================================================
   Babel runtime helpers: _typeof, asyncToGenerator, class helpers
   (regeneratorRuntime is supplied by the polyfill loaded before this file)
   ============================================================================ */
    var _typeof = typeof Symbol === "function" && typeof Symbol.iterator === "symbol" ? function(obj) {
        return typeof obj;
    } : function(obj) {
        return obj && typeof Symbol === "function" && obj.constructor === Symbol && obj !== Symbol.prototype ? "symbol" : typeof obj;
    };
    var asyncToGenerator = function(fn) {
        return function() {
            var gen = fn.apply(this, arguments);
            return new Promise(function(resolve, reject) {
                function step(key, arg) {
                    try {
                        var info = gen[key](arg);
                        var value = info.value;
                    } catch (error) {
                        reject(error);
                        return;
                    }
                    if (info.done) {
                        resolve(value);
                    } else {
                        return Promise.resolve(value).then(function(value) {
                            step("next", value);
                        }, function(err) {
                            step("throw", err);
                        });
                    }
                }
                return step("next");
            });
        };
    };
    var classCallCheck = function(instance, Constructor) {
        if (!(instance instanceof Constructor)) {
            throw new TypeError("Cannot call a class as a function");
        }
    };
    var createClass = function() {
        function defineProperties(target, props) {
            for (var i = 0; i < props.length; i++) {
                var descriptor = props[i];
                descriptor.enumerable = descriptor.enumerable || false;
                descriptor.configurable = true;
                if ("value" in descriptor) descriptor.writable = true;
                Object.defineProperty(target, descriptor.key, descriptor);
            }
        }
        return function(Constructor, protoProps, staticProps) {
            if (protoProps) defineProperties(Constructor.prototype, protoProps);
            if (staticProps) defineProperties(Constructor, staticProps);
            return Constructor;
        };
    }();
    var _extends = Object.assign || function(target) {
        for (var i = 1; i < arguments.length; i++) {
            var source = arguments[i];
            for (var key in source) {
                if (Object.prototype.hasOwnProperty.call(source, key)) {
                    target[key] = source[key];
                }
            }
        }
        return target;
    };
    var inherits = function(subClass, superClass) {
        if (typeof superClass !== "function" && superClass !== null) {
            throw new TypeError("Super expression must either be null or a function, not " + typeof superClass);
        }
        subClass.prototype = Object.create(superClass && superClass.prototype, {
            constructor: {
                value: subClass,
                enumerable: false,
                writable: true,
                configurable: true
            }
        });
        if (superClass) Object.setPrototypeOf ? Object.setPrototypeOf(subClass, superClass) : subClass.__proto__ = superClass;
    };
    var possibleConstructorReturn = function(self, call) {
        if (!self) {
            throw new ReferenceError("this hasn't been initialised - super() hasn't been called");
        }
        return call && (typeof call === "object" || typeof call === "function") ? call : self;
    };
    var toConsumableArray = function(arr) {
        if (Array.isArray(arr)) {
            for (var i = 0, arr2 = Array(arr.length); i < arr.length; i++) arr2[i] = arr[i];
            return arr2;
        } else {
            return Array.from(arr);
        }
    };
/* ============================================================================
   Emittery: event emitter (anyMap/eventsMap, emit/emitSerial)
   ============================================================================ */
    var anyMap = new WeakMap;
    var eventsMap = new WeakMap;
    var resolvedPromise = Promise.resolve();
    function assertEventName(eventName) {
        if (typeof eventName !== "string") {
            throw new TypeError("eventName must be a string");
        }
    }
    function assertListener(listener) {
        if (typeof listener !== "function") {
            throw new TypeError("listener must be a function");
        }
    }
    function getListeners(instance, eventName) {
        var events = eventsMap.get(instance);
        if (!events.has(eventName)) {
            events.set(eventName, new Set);
        }
        return events.get(eventName);
    }
    var Emittery = function() {
        function Emittery() {
            classCallCheck(this, Emittery);
            anyMap.set(this, new Set);
            eventsMap.set(this, new Map);
        }
        createClass(Emittery, [ {
            key: "on",
            value: function on(eventName, listener) {
                assertEventName(eventName);
                assertListener(listener);
                getListeners(this, eventName).add(listener);
                return this.off.bind(this, eventName, listener);
            }
        }, {
            key: "off",
            value: function off(eventName, listener) {
                assertEventName(eventName);
                assertListener(listener);
                getListeners(this, eventName).delete(listener);
            }
        }, {
            key: "once",
            value: function once(eventName) {
                var _this = this;
                return new Promise(function(resolve) {
                    assertEventName(eventName);
                    var off = _this.on(eventName, function(data) {
                        off();
                        resolve(data);
                    });
                });
            }
        }, {
            key: "emit",
            value: function() {
                var _ref = asyncToGenerator(regeneratorRuntime.mark(function _callee3(eventName, eventData) {
                    var _this2 = this;
                    var listeners, anyListeners, staticListeners, staticAnyListeners;
                    return regeneratorRuntime.wrap(function _callee3$(_context3) {
                        while (1) {
                            switch (_context3.prev = _context3.next) {
                              case 0:
                                assertEventName(eventName);
                                listeners = getListeners(this, eventName);
                                anyListeners = anyMap.get(this);
                                staticListeners = [].concat(toConsumableArray(listeners));
                                staticAnyListeners = [].concat(toConsumableArray(anyListeners));
                                _context3.next = 7;
                                return resolvedPromise;

                              case 7:
                                return _context3.abrupt("return", Promise.all([].concat(toConsumableArray(staticListeners.map(function() {
                                    var _ref2 = asyncToGenerator(regeneratorRuntime.mark(function _callee(listener) {
                                        return regeneratorRuntime.wrap(function _callee$(_context) {
                                            while (1) {
                                                switch (_context.prev = _context.next) {
                                                  case 0:
                                                    if (!listeners.has(listener)) {
                                                        _context.next = 2;
                                                        break;
                                                    }
                                                    return _context.abrupt("return", listener(eventData));

                                                  case 2:
                                                  case "end":
                                                    return _context.stop();
                                                }
                                            }
                                        }, _callee, _this2);
                                    }));
                                    return function(_x3) {
                                        return _ref2.apply(this, arguments);
                                    };
                                }())), toConsumableArray(staticAnyListeners.map(function() {
                                    var _ref3 = asyncToGenerator(regeneratorRuntime.mark(function _callee2(listener) {
                                        return regeneratorRuntime.wrap(function _callee2$(_context2) {
                                            while (1) {
                                                switch (_context2.prev = _context2.next) {
                                                  case 0:
                                                    if (!anyListeners.has(listener)) {
                                                        _context2.next = 2;
                                                        break;
                                                    }
                                                    return _context2.abrupt("return", listener(eventName, eventData));

                                                  case 2:
                                                  case "end":
                                                    return _context2.stop();
                                                }
                                            }
                                        }, _callee2, _this2);
                                    }));
                                    return function(_x4) {
                                        return _ref3.apply(this, arguments);
                                    };
                                }())))));

                              case 8:
                              case "end":
                                return _context3.stop();
                            }
                        }
                    }, _callee3, this);
                }));
                function emit(_x, _x2) {
                    return _ref.apply(this, arguments);
                }
                return emit;
            }()
        }, {
            key: "emitSerial",
            value: function() {
                var _ref4 = asyncToGenerator(regeneratorRuntime.mark(function _callee4(eventName, eventData) {
                    var listeners, anyListeners, staticListeners, staticAnyListeners, _iteratorNormalCompletion, _didIteratorError, _iteratorError, _iterator, _step, listener, _iteratorNormalCompletion2, _didIteratorError2, _iteratorError2, _iterator2, _step2, _listener;
                    return regeneratorRuntime.wrap(function _callee4$(_context4) {
                        while (1) {
                            switch (_context4.prev = _context4.next) {
                              case 0:
                                assertEventName(eventName);
                                listeners = getListeners(this, eventName);
                                anyListeners = anyMap.get(this);
                                staticListeners = [].concat(toConsumableArray(listeners));
                                staticAnyListeners = [].concat(toConsumableArray(anyListeners));
                                _context4.next = 7;
                                return resolvedPromise;

                              case 7:
                                _iteratorNormalCompletion = true;
                                _didIteratorError = false;
                                _iteratorError = undefined;
                                _context4.prev = 10;
                                _iterator = staticListeners[Symbol.iterator]();

                              case 12:
                                if (_iteratorNormalCompletion = (_step = _iterator.next()).done) {
                                    _context4.next = 20;
                                    break;
                                }
                                listener = _step.value;
                                if (!listeners.has(listener)) {
                                    _context4.next = 17;
                                    break;
                                }
                                _context4.next = 17;
                                return listener(eventData);

                              case 17:
                                _iteratorNormalCompletion = true;
                                _context4.next = 12;
                                break;

                              case 20:
                                _context4.next = 26;
                                break;

                              case 22:
                                _context4.prev = 22;
                                _context4.t0 = _context4["catch"](10);
                                _didIteratorError = true;
                                _iteratorError = _context4.t0;

                              case 26:
                                _context4.prev = 26;
                                _context4.prev = 27;
                                if (!_iteratorNormalCompletion && _iterator.return) {
                                    _iterator.return();
                                }

                              case 29:
                                _context4.prev = 29;
                                if (!_didIteratorError) {
                                    _context4.next = 32;
                                    break;
                                }
                                throw _iteratorError;

                              case 32:
                                return _context4.finish(29);

                              case 33:
                                return _context4.finish(26);

                              case 34:
                                _iteratorNormalCompletion2 = true;
                                _didIteratorError2 = false;
                                _iteratorError2 = undefined;
                                _context4.prev = 37;
                                _iterator2 = staticAnyListeners[Symbol.iterator]();

                              case 39:
                                if (_iteratorNormalCompletion2 = (_step2 = _iterator2.next()).done) {
                                    _context4.next = 47;
                                    break;
                                }
                                _listener = _step2.value;
                                if (!anyListeners.has(_listener)) {
                                    _context4.next = 44;
                                    break;
                                }
                                _context4.next = 44;
                                return _listener(eventName, eventData);

                              case 44:
                                _iteratorNormalCompletion2 = true;
                                _context4.next = 39;
                                break;

                              case 47:
                                _context4.next = 53;
                                break;

                              case 49:
                                _context4.prev = 49;
                                _context4.t1 = _context4["catch"](37);
                                _didIteratorError2 = true;
                                _iteratorError2 = _context4.t1;

                              case 53:
                                _context4.prev = 53;
                                _context4.prev = 54;
                                if (!_iteratorNormalCompletion2 && _iterator2.return) {
                                    _iterator2.return();
                                }

                              case 56:
                                _context4.prev = 56;
                                if (!_didIteratorError2) {
                                    _context4.next = 59;
                                    break;
                                }
                                throw _iteratorError2;

                              case 59:
                                return _context4.finish(56);

                              case 60:
                                return _context4.finish(53);

                              case 61:
                              case "end":
                                return _context4.stop();
                            }
                        }
                    }, _callee4, this, [ [ 10, 22, 26, 34 ], [ 27, , 29, 33 ], [ 37, 49, 53, 61 ], [ 54, , 56, 60 ] ]);
                }));
                function emitSerial(_x5, _x6) {
                    return _ref4.apply(this, arguments);
                }
                return emitSerial;
            }()
        }, {
            key: "onAny",
            value: function onAny(listener) {
                assertListener(listener);
                anyMap.get(this).add(listener);
                return this.offAny.bind(this, listener);
            }
        }, {
            key: "offAny",
            value: function offAny(listener) {
                assertListener(listener);
                anyMap.get(this).delete(listener);
            }
        }, {
            key: "clearListeners",
            value: function clearListeners(eventName) {
                if (typeof eventName === "string") {
                    getListeners(this, eventName).clear();
                } else {
                    anyMap.get(this).clear();
                    var _iteratorNormalCompletion3 = true;
                    var _didIteratorError3 = false;
                    var _iteratorError3 = undefined;
                    try {
                        for (var _iterator3 = eventsMap.get(this).values()[Symbol.iterator](), _step3; !(_iteratorNormalCompletion3 = (_step3 = _iterator3.next()).done); _iteratorNormalCompletion3 = true) {
                            var listeners = _step3.value;
                            listeners.clear();
                        }
                    } catch (err) {
                        _didIteratorError3 = true;
                        _iteratorError3 = err;
                    } finally {
                        try {
                            if (!_iteratorNormalCompletion3 && _iterator3.return) {
                                _iterator3.return();
                            }
                        } finally {
                            if (_didIteratorError3) {
                                throw _iteratorError3;
                            }
                        }
                    }
                }
            }
        }, {
            key: "listenerCount",
            value: function listenerCount(eventName) {
                if (typeof eventName === "string") {
                    return anyMap.get(this).size + getListeners(this, eventName).size;
                }
                if (typeof eventName !== "undefined") {
                    assertEventName(eventName);
                }
                var count = anyMap.get(this).size;
                var _iteratorNormalCompletion4 = true;
                var _didIteratorError4 = false;
                var _iteratorError4 = undefined;
                try {
                    for (var _iterator4 = eventsMap.get(this).values()[Symbol.iterator](), _step4; !(_iteratorNormalCompletion4 = (_step4 = _iterator4.next()).done); _iteratorNormalCompletion4 = true) {
                        var value = _step4.value;
                        count += value.size;
                    }
                } catch (err) {
                    _didIteratorError4 = true;
                    _iteratorError4 = err;
                } finally {
                    try {
                        if (!_iteratorNormalCompletion4 && _iterator4.return) {
                            _iterator4.return();
                        }
                    } finally {
                        if (_didIteratorError4) {
                            throw _iteratorError4;
                        }
                    }
                }
                return count;
            }
        } ]);
        return Emittery;
    }();
    Emittery.Typed = function(_Emittery) {
        inherits(_class, _Emittery);
        function _class() {
            classCallCheck(this, _class);
            return possibleConstructorReturn(this, (_class.__proto__ || Object.getPrototypeOf(_class)).apply(this, arguments));
        }
        return _class;
    }(Emittery);
    Object.defineProperty(Emittery.Typed, "Typed", {
        enumerable: false,
        value: undefined
    });
    var emittery = Emittery;
/* ============================================================================
   querystring: strictUriEncode / stringify (URL query encoding)
   ============================================================================ */
    var strictUriEncode = function strictUriEncode(str) {
        return encodeURIComponent(str).replace(/[!'()*]/g, function(x) {
            return "%" + x.charCodeAt(0).toString(16).toUpperCase();
        });
    };
    function encoderForArrayFormat(options) {
        switch (options.arrayFormat) {
          case "index":
            return function(key, value, index) {
                return value === null ? [ encode(key, options), "[", index, "]" ].join("") : [ encode(key, options), "[", encode(index, options), "]=", encode(value, options) ].join("");
            };

          case "bracket":
            return function(key, value) {
                return value === null ? encode(key, options) : [ encode(key, options), "[]=", encode(value, options) ].join("");
            };

          default:
            return function(key, value) {
                return value === null ? encode(key, options) : [ encode(key, options), "=", encode(value, options) ].join("");
            };
        }
    }
    function encode(value, options) {
        if (options.encode) {
            return options.strict ? strictUriEncode(value) : encodeURIComponent(value);
        }
        return value;
    }
    var stringify = function stringify(obj, options) {
        var defaults$$1 = {
            encode: true,
            strict: true,
            arrayFormat: "none"
        };
        options = _extends(defaults$$1, options);
        if (options.sort === false) {
            options.sort = function() {};
        }
        var formatter = encoderForArrayFormat(options);
        return obj ? Object.keys(obj).sort(options.sort).map(function(key) {
            var value = obj[key];
            if (value === undefined) {
                return "";
            }
            if (value === null) {
                return encode(key, options);
            }
            if (Array.isArray(value)) {
                var result = [];
                var _iteratorNormalCompletion2 = true;
                var _didIteratorError2 = false;
                var _iteratorError2 = undefined;
                try {
                    for (var _iterator2 = value.slice()[Symbol.iterator](), _step2; !(_iteratorNormalCompletion2 = (_step2 = _iterator2.next()).done); _iteratorNormalCompletion2 = true) {
                        var value2 = _step2.value;
                        if (value2 === undefined) {
                            continue;
                        }
                        result.push(formatter(key, value2, result.length));
                    }
                } catch (err) {
                    _didIteratorError2 = true;
                    _iteratorError2 = err;
                } finally {
                    try {
                        if (!_iteratorNormalCompletion2 && _iterator2.return) {
                            _iterator2.return();
                        }
                    } finally {
                        if (_didIteratorError2) {
                            throw _iteratorError2;
                        }
                    }
                }
                return result.join("&");
            }
            return encode(key, options) + "=" + encode(value, options);
        }).filter(function(x) {
            return x.length > 0;
        }).join("&") : "";
    };
    var commonjsGlobal = typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : typeof self !== "undefined" ? self : {};
/* ============================================================================
   createCommonjsModule helper + wsp_browser: packet shapes
   (OPEN/JOIN/LEAVE/JOIN_ACK/EVENT/PING/PONG)
   ============================================================================ */
    function createCommonjsModule(fn, module) {
        return module = {
            exports: {}
        }, fn(module, module.exports), module.exports;
    }
    var wsp_browser = createCommonjsModule(function(module, exports) {
        !function(t, e) {
            module.exports = e();
        }(commonjsGlobal, function() {
            var t = "function" == typeof Symbol && "symbol" == _typeof(Symbol.iterator) ? function(t) {
                return typeof t === "undefined" ? "undefined" : _typeof(t);
            } : function(t) {
                return t && "function" == typeof Symbol && t.constructor === Symbol && t !== Symbol.prototype ? "symbol" : typeof t === "undefined" ? "undefined" : _typeof(t);
            }, e = {
                OPEN: 0,
                JOIN: 1,
                LEAVE: 2,
                JOIN_ACK: 3,
                JOIN_ERROR: 4,
                LEAVE_ACK: 5,
                LEAVE_ERROR: 6,
                EVENT: 7,
                PING: 8,
                PONG: 9
            };
            function o(t, e, o) {
                return o.forEach(function(t) {
                    !function(t, e) {
                        if (!t || "string" != typeof t) throw new Error(e);
                    }(e[t], "expected " + t + " to be a valid string");
                }), {
                    t: t,
                    d: e
                };
            }
            var n = {};
            return Object.keys(e).forEach(function(o) {
                var i = o.toLowerCase().replace(/^\w|_(\w)/g, function(t, e) {
                    return e ? e.toUpperCase() : t.toUpperCase();
                });
                n["is" + i + "Packet"] = function(n) {
                    return !(!n || "object" !== (void 0 === n ? "undefined" : t(n)) || n.t !== e[o]);
                };
            }), n.hasTopic = function(t) {
                return !!(t && t.d && t.d.topic);
            }, n.isValidJoinPacket = n.hasTopic, n.isValidLeavePacket = n.hasTopic, n.isValidEventPacket = n.hasTopic, 
            n.joinPacket = function(t) {
                return o(e.JOIN, {
                    topic: t
                }, [ "topic" ]);
            }, n.leavePacket = function(t) {
                return o(e.LEAVE, {
                    topic: t
                }, [ "topic" ]);
            }, n.joinAckPacket = function(t) {
                return o(e.JOIN_ACK, {
                    topic: t
                }, [ "topic" ]);
            }, n.joinErrorPacket = function(t, n) {
                return o(e.JOIN_ERROR, {
                    topic: t,
                    message: n
                }, [ "topic", "message" ]);
            }, n.leaveAckPacket = function(t) {
                return o(e.LEAVE_ACK, {
                    topic: t
                }, [ "topic" ]);
            }, n.leaveErrorPacket = function(t, n) {
                return o(e.LEAVE_ERROR, {
                    topic: t,
                    message: n
                }, [ "topic", "message" ]);
            }, n.eventPacket = function(t, n, i) {
                return o(e.EVENT, {
                    topic: t,
                    event: n,
                    data: i = i || ""
                }, [ "topic", "event" ]);
            }, n.pingPacket = function() {
                return {
                    t: e.PING
                };
            }, n.pongPacket = function() {
                return {
                    t: e.PONG
                };
            }, _extends({
                codes: e
            }, n);
        });
    });
/* ============================================================================
   ms: duration parse / humanize ("1d" <-> "1 day")
   ============================================================================ */
    var s = 1e3;
    var m = s * 60;
    var h = m * 60;
    var d = h * 24;
    var y = d * 365.25;
    var ms = function ms(val, options) {
        options = options || {};
        var type = typeof val === "undefined" ? "undefined" : _typeof(val);
        if (type === "string" && val.length > 0) {
            return parse$1(val);
        } else if (type === "number" && isNaN(val) === false) {
            return options.long ? fmtLong(val) : fmtShort(val);
        }
        throw new Error("val is not a non-empty string or a valid number. val=" + JSON.stringify(val));
    };
    function parse$1(str) {
        str = String(str);
        if (str.length > 100) {
            return;
        }
        var match = /^((?:\d+)?\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|years?|yrs?|y)?$/i.exec(str);
        if (!match) {
            return;
        }
        var n = parseFloat(match[1]);
        var type = (match[2] || "ms").toLowerCase();
        switch (type) {
          case "years":
          case "year":
          case "yrs":
          case "yr":
          case "y":
            return n * y;

          case "days":
          case "day":
          case "d":
            return n * d;

          case "hours":
          case "hour":
          case "hrs":
          case "hr":
          case "h":
            return n * h;

          case "minutes":
          case "minute":
          case "mins":
          case "min":
          case "m":
            return n * m;

          case "seconds":
          case "second":
          case "secs":
          case "sec":
          case "s":
            return n * s;

          case "milliseconds":
          case "millisecond":
          case "msecs":
          case "msec":
          case "ms":
            return n;

          default:
            return undefined;
        }
    }
    function fmtShort(ms) {
        if (ms >= d) {
            return Math.round(ms / d) + "d";
        }
        if (ms >= h) {
            return Math.round(ms / h) + "h";
        }
        if (ms >= m) {
            return Math.round(ms / m) + "m";
        }
        if (ms >= s) {
            return Math.round(ms / s) + "s";
        }
        return ms + "ms";
    }
    function fmtLong(ms) {
        return plural(ms, d, "day") || plural(ms, h, "hour") || plural(ms, m, "minute") || plural(ms, s, "second") || ms + " ms";
    }
    function plural(ms, n, name) {
        if (ms < n) {
            return;
        }
        if (ms < n * 1.5) {
            return Math.floor(ms / n) + " " + name;
        }
        return Math.ceil(ms / n) + " " + name + "s";
    }
/* ============================================================================
   debug (debugjs): namespaced debug logger
   ============================================================================ */
    var debug = createCommonjsModule(function(module, exports) {
        exports = module.exports = createDebug.debug = createDebug["default"] = createDebug;
        exports.coerce = coerce;
        exports.disable = disable;
        exports.enable = enable;
        exports.enabled = enabled;
        exports.humanize = ms;
        exports.names = [];
        exports.skips = [];
        exports.formatters = {};
        var prevTime;
        function selectColor(namespace) {
            var hash = 0, i;
            for (i in namespace) {
                hash = (hash << 5) - hash + namespace.charCodeAt(i);
                hash |= 0;
            }
            return exports.colors[Math.abs(hash) % exports.colors.length];
        }
        function createDebug(namespace) {
            function debug() {
                if (!debug.enabled) return;
                var self = debug;
                var curr = +new Date;
                var ms$$1 = curr - (prevTime || curr);
                self.diff = ms$$1;
                self.prev = prevTime;
                self.curr = curr;
                prevTime = curr;
                var args = new Array(arguments.length);
                for (var i = 0; i < args.length; i++) {
                    args[i] = arguments[i];
                }
                args[0] = exports.coerce(args[0]);
                if ("string" !== typeof args[0]) {
                    args.unshift("%O");
                }
                var index = 0;
                args[0] = args[0].replace(/%([a-zA-Z%])/g, function(match, format) {
                    if (match === "%%") return match;
                    index++;
                    var formatter = exports.formatters[format];
                    if ("function" === typeof formatter) {
                        var val = args[index];
                        match = formatter.call(self, val);
                        args.splice(index, 1);
                        index--;
                    }
                    return match;
                });
                exports.formatArgs.call(self, args);
                var logFn = debug.log || exports.log || console.log.bind(console);
                logFn.apply(self, args);
            }
            debug.namespace = namespace;
            debug.enabled = exports.enabled(namespace);
            debug.useColors = exports.useColors();
            debug.color = selectColor(namespace);
            if ("function" === typeof exports.init) {
                exports.init(debug);
            }
            return debug;
        }
        function enable(namespaces) {
            exports.save(namespaces);
            exports.names = [];
            exports.skips = [];
            var split = (typeof namespaces === "string" ? namespaces : "").split(/[\s,]+/);
            var len = split.length;
            for (var i = 0; i < len; i++) {
                if (!split[i]) continue;
                namespaces = split[i].replace(/\*/g, ".*?");
                if (namespaces[0] === "-") {
                    exports.skips.push(new RegExp("^" + namespaces.substr(1) + "$"));
                } else {
                    exports.names.push(new RegExp("^" + namespaces + "$"));
                }
            }
        }
        function disable() {
            exports.enable("");
        }
        function enabled(name) {
            var i, len;
            for (i = 0, len = exports.skips.length; i < len; i++) {
                if (exports.skips[i].test(name)) {
                    return false;
                }
            }
            for (i = 0, len = exports.names.length; i < len; i++) {
                if (exports.names[i].test(name)) {
                    return true;
                }
            }
            return false;
        }
        function coerce(val) {
            if (val instanceof Error) return val.stack || val.message;
            return val;
        }
    });
    var debug_1 = debug.coerce;
    var debug_2 = debug.disable;
    var debug_3 = debug.enable;
    var debug_4 = debug.enabled;
    var debug_5 = debug.humanize;
    var debug_6 = debug.names;
    var debug_7 = debug.skips;
    var debug_8 = debug.formatters;
/* ============================================================================
   debug browser adapter (localStorage, colours, log/formatArgs)
   ============================================================================ */
    var browser = createCommonjsModule(function(module, exports) {
        exports = module.exports = debug;
        exports.log = log;
        exports.formatArgs = formatArgs;
        exports.save = save;
        exports.load = load;
        exports.useColors = useColors;
        exports.storage = "undefined" != typeof chrome && "undefined" != typeof chrome.storage ? chrome.storage.local : localstorage();
        exports.colors = [ "lightseagreen", "forestgreen", "goldenrod", "dodgerblue", "darkorchid", "crimson" ];
        function useColors() {
            if (typeof window !== "undefined" && window.process && window.process.type === "renderer") {
                return true;
            }
            return typeof document !== "undefined" && document.documentElement && document.documentElement.style && document.documentElement.style.WebkitAppearance || typeof window !== "undefined" && window.console && (window.console.firebug || window.console.exception && window.console.table) || typeof navigator !== "undefined" && navigator.userAgent && navigator.userAgent.toLowerCase().match(/firefox\/(\d+)/) && parseInt(RegExp.$1, 10) >= 31 || typeof navigator !== "undefined" && navigator.userAgent && navigator.userAgent.toLowerCase().match(/applewebkit\/(\d+)/);
        }
        exports.formatters.j = function(v) {
            try {
                return JSON.stringify(v);
            } catch (err) {
                return "[UnexpectedJSONParseError]: " + err.message;
            }
        };
        function formatArgs(args) {
            var useColors = this.useColors;
            args[0] = (useColors ? "%c" : "") + this.namespace + (useColors ? " %c" : " ") + args[0] + (useColors ? "%c " : " ") + "+" + exports.humanize(this.diff);
            if (!useColors) return;
            var c = "color: " + this.color;
            args.splice(1, 0, c, "color: inherit");
            var index = 0;
            var lastC = 0;
            args[0].replace(/%[a-zA-Z%]/g, function(match) {
                if ("%%" === match) return;
                index++;
                if ("%c" === match) {
                    lastC = index;
                }
            });
            args.splice(lastC, 0, c);
        }
        function log() {
            return "object" === (typeof console === "undefined" ? "undefined" : _typeof(console)) && console.log && Function.prototype.apply.call(console.log, console, arguments);
        }
        function save(namespaces) {
            try {
                if (null == namespaces) {
                    exports.storage.removeItem("debug");
                } else {
                    exports.storage.debug = namespaces;
                }
            } catch (e) {}
        }
        function load() {
            var r;
            try {
                r = exports.storage.debug;
            } catch (e) {}
            if (!r && typeof process !== "undefined" && "env" in process) {
                r = process.env.DEBUG;
            }
            return r;
        }
        exports.enable(load());
        function localstorage() {
            try {
                return window.localStorage;
            } catch (e) {}
        }
    });
    var browser_1 = browser.log;
    var browser_2 = browser.formatArgs;
    var browser_3 = browser.save;
    var browser_4 = browser.load;
    var browser_5 = browser.useColors;
    var browser_6 = browser.storage;
    var browser_7 = browser.colors;
/* ============================================================================
   Debug: adonis:websocket logger (debugjs browser adapter)
   ============================================================================ */
    var Debug = createCommonjsModule(function(module) {
        {
            var _Debug = browser;
            _Debug.enable("adonis:*");
            module.exports = _Debug("adonis:websocket");
        }
    });
/* ============================================================================
   Socket: one subscription (topic) on a Connection
   ============================================================================ */
    var Socket = function() {
        function Socket(topic, connection) {
            classCallCheck(this, Socket);
            this.topic = topic;
            this.connection = connection;
            this.emitter = new emittery;
            this._state = "pending";
            this._emitBuffer = [];
        }
        createClass(Socket, [ {
            key: "joinAck",
            value: function joinAck() {
                var _this = this;
                this.state = "open";
                this.emitter.emit("ready", this);
                {
                    Debug("clearing emit buffer for %s topic after subscription ack", this.topic);
                }
                this._emitBuffer.forEach(function(buf) {
                    return _this.emit(buf.event, buf.data);
                });
                this._emitBuffer = [];
            }
        }, {
            key: "joinError",
            value: function joinError(packet) {
                this.state = "error";
                this.emitter.emit("error", packet);
                this.serverClose();
            }
        }, {
            key: "leaveAck",
            value: function leaveAck() {
                this.state = "closed";
                this.serverClose();
            }
        }, {
            key: "leaveError",
            value: function leaveError(packet) {
                this.emitter.emit("leaveError", packet);
            }
        }, {
            key: "on",
            value: function on() {
                var _emitter;
                (_emitter = this.emitter).on.apply(_emitter, arguments);
            }
        }, {
            key: "once",
            value: function once() {
                var _emitter2;
                (_emitter2 = this.emitter).once.apply(_emitter2, arguments);
            }
        }, {
            key: "off",
            value: function off() {
                var _emitter3;
                (_emitter3 = this.emitter).off.apply(_emitter3, arguments);
            }
        }, {
            key: "emit",
            value: function emit(event, data) {
                if (this.state === "pending") {
                    this._emitBuffer.push({
                        event: event,
                        data: data
                    });
                    return;
                }
                this.connection.sendEvent(this.topic, event, data);
            }
        }, {
            key: "serverClose",
            value: function serverClose() {
                var _this2 = this;
                return this.emitter.emit("close", this).then(function() {
                    _this2._emitBuffer = [];
                    _this2.emitter.clearListeners();
                }).catch(function() {
                    _this2._emitBuffer = [];
                    _this2.emitter.clearListeners();
                });
            }
        }, {
            key: "serverEvent",
            value: function serverEvent(_ref) {
                var event = _ref.event, data = _ref.data;
                this.emitter.emit(event, data);
            }
        }, {
            key: "serverError",
            value: function serverError() {
                this.state = "error";
            }
        }, {
            key: "close",
            value: function close() {
                this.state = "closing";
                {
                    Debug("closing subscription for %s topic with server", this.topic);
                }
                this.connection.sendPacket(wsp_browser.leavePacket(this.topic));
            }
        }, {
            key: "terminate",
            value: function terminate() {
                this.leaveAck();
            }
        }, {
            key: "state",
            get: function get$$1() {
                return this._state;
            },
            set: function set$$1(state) {
                if (!this.constructor.states.indexOf(state) === -1) {
                    throw new Error(state + " is not a valid socket state");
                }
                this._state = state;
            }
        } ], [ {
            key: "states",
            get: function get$$1() {
                return [ "pending", "open", "closed", "closing", "error" ];
            }
        } ]);
        return Socket;
    }();
/* ============================================================================
   JsonEncoder: JSON encode/decode for event payloads
   ============================================================================ */
    var JsonEncoder = {
        name: "json",
        encode: function encode(payload, callback) {
            var encoded = null;
            try {
                encoded = JSON.stringify(payload);
            } catch (error) {
                return callback(error);
            }
            callback(null, encoded);
        },
        decode: function decode(payload, callback) {
            var decoded = null;
            try {
                decoded = JSON.parse(payload);
            } catch (error) {
                return callback(error);
            }
            callback(null, decoded);
        }
    };
/* ============================================================================
   wsProtocol + Connection: the adonis-websocket client
   (join/leave/event/ping packets, reconnection, heartbeat)
   ============================================================================ */
    var wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";
    var Connection = function(_Emitter) {
        inherits(Connection, _Emitter);
        function Connection(url, options) {
            classCallCheck(this, Connection);
            var _this = possibleConstructorReturn(this, (Connection.__proto__ || Object.getPrototypeOf(Connection)).call(this));
            url = url || wsProtocol + "://" + window.location.host;
            _this.options = _extends({
                path: "adonis-ws",
                reconnection: true,
                reconnectionAttempts: 10,
                reconnectionDelay: 1e3,
                query: null,
                encoder: JsonEncoder
            }, options);
            {
                Debug("connection options %o", _this.options);
            }
            _this._connectionState = "idle";
            _this._reconnectionAttempts = 0;
            _this._packetsQueue = [];
            _this._processingQueue = false;
            _this._pingTimer = null;
            _this._extendedQuery = {};
            _this._url = url.replace(/\/$/, "") + "/" + _this.options.path;
            _this.subscriptions = {};
            _this.removeSubscription = function(_ref) {
                var topic = _ref.topic;
                delete _this.subscriptions[topic];
            };
            return _this;
        }
        createClass(Connection, [ {
            key: "_cleanup",
            value: function _cleanup() {
                clearInterval(this._pingTimer);
                this.ws = null;
                this._pingTimer = null;
            }
        }, {
            key: "_subscriptionsIterator",
            value: function _subscriptionsIterator(callback) {
                var _this2 = this;
                Object.keys(this.subscriptions).forEach(function(sub) {
                    return callback(_this2.subscriptions[sub], sub);
                });
            }
        }, {
            key: "_ensureSubscription",
            value: function _ensureSubscription(packet, cb) {
                var socket = this.getSubscription(packet.d.topic);
                if (!socket) {
                    {
                        Debug("cannot consume packet since %s topic has no active subscription %j", packet.d.topic, packet);
                    }
                    return;
                }
                cb(socket, packet);
            }
        }, {
            key: "_processQueue",
            value: function _processQueue() {
                var _this3 = this;
                if (this._processingQueue || !this._packetsQueue.length) {
                    return;
                }
                this._processingQueue = true;
                this.options.encoder.encode(this._packetsQueue.shift(), function(error, payload) {
                    if (error) {
                        {
                            Debug("encode error %j", error);
                        }
                        return;
                    }
                    _this3.write(payload);
                    _this3._processingQueue = false;
                    _this3._processQueue();
                });
            }
        }, {
            key: "_onOpen",
            value: function _onOpen() {
                {
                    Debug("opened");
                }
            }
        }, {
            key: "_onError",
            value: function _onError(event) {
                {
                    Debug("error %O", event);
                }
                this._subscriptionsIterator(function(subscription) {
                    return subscription.serverError();
                });
                this.emit("error", event);
            }
        }, {
            key: "_reconnect",
            value: function _reconnect() {
                var _this4 = this;
                this._reconnectionAttempts++;
                this.emit("reconnect", this._reconnectionAttempts);
                setTimeout(function() {
                    _this4._connectionState = "reconnect";
                    _this4.connect();
                }, this.options.reconnectionDelay * this._reconnectionAttempts);
            }
        }, {
            key: "_onClose",
            value: function _onClose(event) {
                var _this5 = this;
                {
                    Debug("closing from %s state", this._connectionState);
                }
                this._cleanup();
                this._subscriptionsIterator(function(subscription) {
                    return subscription.terminate();
                });
                this.emit("close", this).then(function() {
                    _this5.shouldReconnect ? _this5._reconnect() : _this5.clearListeners();
                }).catch(function() {
                    _this5.shouldReconnect ? _this5._reconnect() : _this5.clearListeners();
                });
            }
        }, {
            key: "_onMessage",
            value: function _onMessage(event) {
                var _this6 = this;
                this.options.encoder.decode(event.data, function(decodeError, packet) {
                    if (decodeError) {
                        {
                            Debug("packet dropped, decode error %o", decodeError);
                        }
                        return;
                    }
                    _this6._handleMessage(packet);
                });
            }
        }, {
            key: "_handleMessage",
            value: function _handleMessage(packet) {
                if (wsp_browser.isOpenPacket(packet)) {
                    {
                        Debug("open packet");
                    }
                    this._handleOpen(packet);
                    return;
                }
                if (wsp_browser.isJoinAckPacket(packet)) {
                    {
                        Debug("join ack packet");
                    }
                    this._handleJoinAck(packet);
                    return;
                }
                if (wsp_browser.isJoinErrorPacket(packet)) {
                    {
                        Debug("join error packet");
                    }
                    this._handleJoinError(packet);
                    return;
                }
                if (wsp_browser.isLeaveAckPacket(packet)) {
                    {
                        Debug("leave ack packet");
                    }
                    this._handleLeaveAck(packet);
                    return;
                }
                if (wsp_browser.isLeaveErrorPacket(packet)) {
                    {
                        Debug("leave error packet");
                    }
                    this._handleLeaveError(packet);
                    return;
                }
                if (wsp_browser.isLeavePacket(packet)) {
                    {
                        Debug("leave packet");
                    }
                    this._handleServerLeave(packet);
                    return;
                }
                if (wsp_browser.isEventPacket(packet)) {
                    {
                        Debug("event packet");
                    }
                    this._handleEvent(packet);
                    return;
                }
                if (wsp_browser.isPongPacket(packet)) {
                    {
                        Debug("pong packet");
                    }
                    return;
                }
                {
                    Debug("invalid packet type %d", packet.t);
                }
            }
        }, {
            key: "_handleOpen",
            value: function _handleOpen(packet) {
                var _this7 = this;
                this._connectionState = "open";
                this.emit("open", packet.d);
                this._pingTimer = setInterval(function() {
                    _this7.sendPacket(wsp_browser.pingPacket());
                }, packet.d.clientInterval);
                {
                    Debug("processing pre connection subscriptions %o", Object.keys(this.subscriptions));
                }
                this._subscriptionsIterator(function(subscription) {
                    _this7._sendSubscriptionPacket(subscription.topic);
                });
            }
        }, {
            key: "_handleJoinAck",
            value: function _handleJoinAck(packet) {
                this._ensureSubscription(packet, function(socket) {
                    return socket.joinAck();
                });
            }
        }, {
            key: "_handleJoinError",
            value: function _handleJoinError(packet) {
                this._ensureSubscription(packet, function(socket, packet) {
                    return socket.joinError(packet.d);
                });
            }
        }, {
            key: "_handleLeaveAck",
            value: function _handleLeaveAck(packet) {
                this._ensureSubscription(packet, function(socket) {
                    return socket.leaveAck();
                });
            }
        }, {
            key: "_handleLeaveError",
            value: function _handleLeaveError(packet) {
                this._ensureSubscription(packet, function(socket, packet) {
                    return socket.leaveError(packet.d);
                });
            }
        }, {
            key: "_handleServerLeave",
            value: function _handleServerLeave(packet) {
                this._ensureSubscription(packet, function(socket, packet) {
                    return socket.leaveAck();
                });
            }
        }, {
            key: "_handleEvent",
            value: function _handleEvent(packet) {
                this._ensureSubscription(packet, function(socket, packet) {
                    return socket.serverEvent(packet.d);
                });
            }
        }, {
            key: "_sendSubscriptionPacket",
            value: function _sendSubscriptionPacket(topic) {
                {
                    Debug("initiating subscription for %s topic with server", topic);
                }
                this.sendPacket(wsp_browser.joinPacket(topic));
            }
        }, {
            key: "connect",
            value: function connect() {
                var _this8 = this;
                var query = stringify(_extends({}, this.options.query, this._extendedQuery));
                var url = query ? this._url + "?" + query : this._url;
                {
                    Debug("creating socket connection on %s url", url);
                }
                this.ws = new window.WebSocket(url);
                this.ws.onclose = function(event) {
                    return _this8._onClose(event);
                };
                this.ws.onerror = function(event) {
                    return _this8._onError(event);
                };
                this.ws.onopen = function(event) {
                    return _this8._onOpen(event);
                };
                this.ws.onmessage = function(event) {
                    return _this8._onMessage(event);
                };
                return this;
            }
        }, {
            key: "write",
            value: function write(payload) {
                if (this.ws.readyState !== window.WebSocket.OPEN) {
                    {
                        Debug("connection is not in open state, current state %s", this.ws.readyState);
                    }
                    return;
                }
                this.ws.send(payload);
            }
        }, {
            key: "sendPacket",
            value: function sendPacket(packet) {
                this._packetsQueue.push(packet);
                this._processQueue();
            }
        }, {
            key: "getSubscription",
            value: function getSubscription(topic) {
                return this.subscriptions[topic];
            }
        }, {
            key: "hasSubcription",
            value: function hasSubcription(topic) {
                return !!this.getSubscription(topic);
            }
        }, {
            key: "subscribe",
            value: function subscribe(topic) {
                if (!topic || typeof topic !== "string") {
                    throw new Error("subscribe method expects topic to be a valid string");
                }
                if (this.subscriptions[topic]) {
                    throw new Error("Cannot subscribe to same topic twice. Instead use getSubscription");
                }
                var socket = new Socket(topic, this);
                socket.on("close", this.removeSubscription);
                this.subscriptions[topic] = socket;
                if (this._connectionState === "open") {
                    this._sendSubscriptionPacket(topic);
                }
                return socket;
            }
        }, {
            key: "sendEvent",
            value: function sendEvent(topic, event, data) {
                if (!topic || !event) {
                    throw new Error("topic and event name is required to call sendEvent method");
                }
                var subscription = this.getSubscription(topic);
                if (!subscription) {
                    throw new Error("There is no active subscription for " + topic + " topic");
                }
                if (subscription.state !== "open") {
                    throw new Error("Cannot emit since subscription socket is in " + this.state + " state");
                }
                {
                    Debug("sending event on %s topic", topic);
                }
                this.sendPacket(wsp_browser.eventPacket(topic, event, data));
            }
        }, {
            key: "withJwtToken",
            value: function withJwtToken(token) {
                this._extendedQuery.token = token;
                return this;
            }
        }, {
            key: "withBasicAuth",
            value: function withBasicAuth(username, password) {
                this._extendedQuery.basic = window.btoa(username + ":" + password);
                return this;
            }
        }, {
            key: "withApiToken",
            value: function withApiToken(token) {
                this._extendedQuery.token = token;
                return this;
            }
        }, {
            key: "close",
            value: function close() {
                this._connectionState = "terminated";
                this.ws.close();
            }
        }, {
            key: "shouldReconnect",
            get: function get$$1() {
                return this._connectionState !== "terminated" && this.options.reconnection && this.options.reconnectionAttempts > this._reconnectionAttempts;
            }
        } ]);
        return Connection;
    }(emittery);
/* ============================================================================
   Export: index(url, options) -> new Connection
   ============================================================================ */
    function index(url, options) {
        return new Connection(url, options);
    }
    return index;
});