/*
 * Video Downloader Story Player — a GoStory-style article video widget.
 *
 *   <div class="vf-story" data-story="/path/to/story.json" data-ad-tag="https://..."
 *        style="aspect-ratio:16/9;background:#0b1220;border-radius:12px"></div>
 *   <script src="story-player.js" defer></script>
 *
 *   The inline style reserves the player's space (no layout shift). The Google IMA SDK is
 *   loaded on demand when an ad tag is set (including it on the page yourself also works).
 *
 * Behaviour
 *   - Autoplays muted when at least half of it is on screen, pauses when it leaves
 *     (unless it is floating).
 *   - Once playing, scrolling past it docks a mini player in the bottom corner.
 *   - Requests a VAST/VMAP ad tag through the Google IMA SDK before each loop.
 *     If there is no ad (no fill, blocked, error) the article video just plays.
 *
 * Data attributes
 *   data-story      URL of story.json produced by generate.js (required)
 *   data-ad-tag     VAST/VMAP tag URL (optional; no ads if empty)
 *   data-lazy       "false" to load immediately (default: load when within 600px of the viewport)
 *   data-loop       "false" to stop after one play (default loops, new ad each loop)
 *   data-float      "false" to disable the floating mini player
 *   data-placement  IAB plcmt value sent to Google Ad Manager tags (default 2 =
 *                   accompanying content, the honest value for a muted autoplay
 *                   player next to an article; use 1 only for click-to-play with sound)
 *
 * Events (bubbling from the .vf-story element): vfstory:ready, start, adrequest, ad,
 * aderror, adbreakstart, adbreakend, open, nav, float, dock, complete, close.
 * el.vfStory.adPlaying and el.vfStory.adRemaining() report the current ad state.
 */
/* ============================================================================
   story-player.js — single IIFE exporting window.VFStory.
   Rewrite note: section banners only; every line of code is
   unchanged (this file was already hand-written/readable, so no
   machine beautify was applied). Orphaned: not referenced by
   index.html; do not wire it back up.
   ============================================================================ */
(function () {
  'use strict'

/* ============================================================================
   CSS: embedded player stylesheet (CSS template, injected by injectCss)
   ============================================================================ */
  const CSS = `
.vf-story{position:relative;margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.vf-story .vfs-slot{position:relative;width:100%;aspect-ratio:16/9;background:#0b1220;border-radius:12px}
.vf-story .vfs-box{position:absolute;inset:0;border-radius:12px;overflow:hidden;background:#0b1220;box-shadow:0 8px 30px rgba(2,6,23,.18)}
.vf-story video{position:absolute;inset:0;width:100%;height:100%;background:#0b1220;object-fit:contain}
.vf-story .vfs-ad{position:absolute;inset:0;z-index:3;display:none}
.vf-story.vfs-ad-playing .vfs-ad{display:block}
.vf-story .vfs-click{position:absolute;inset:0;z-index:2}
.vf-story .vfs-hot{position:absolute;z-index:4;cursor:pointer;border-radius:8px;transition:box-shadow .15s}
.vf-story .vfs-hot-cta{border-radius:999px}
.vf-story .vfs-hot-cta:hover,.vf-story .vfs-hot:focus-visible{box-shadow:0 0 0 3px rgba(255,255,255,.75)}
.vf-story .vfs-flash{position:absolute;left:50%;top:50%;z-index:4;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;background:rgba(2,6,23,.6);display:grid;place-items:center;opacity:0;pointer-events:none}
.vf-story .vfs-flash.on{animation:vfs-flash .6s ease-out}
.vf-story .vfs-flash::before{content:"";width:16px;height:20px;border-left:5px solid #fff;border-right:5px solid #fff;box-sizing:border-box}
.vf-story .vfs-flash.play::before{width:0;height:0;border-style:solid;border-width:12px 0 12px 20px;border-color:transparent transparent transparent #fff;margin-left:6px}
@keyframes vfs-flash{0%{opacity:1;transform:scale(.8)}100%{opacity:0;transform:scale(1.3)}}
.vf-story.vfs-ad-playing .vfs-hot,.vf-story.vfs-hot-off .vfs-hot{display:none}
.vf-story .vfs-ctl{position:absolute;right:10px;bottom:10px;z-index:5;display:flex;gap:6px}
.vf-story .vfs-ctl button{width:32px;height:32px;border:0;border-radius:50%;background:rgba(2,6,23,.6);color:#fff;cursor:pointer;display:grid;place-items:center;padding:0}
.vf-story .vfs-ctl button:hover{background:rgba(2,6,23,.85)}
.vf-story .vfs-pp::before{content:"";width:10px;height:12px;border-left:3px solid #fff;border-right:3px solid #fff;box-sizing:border-box}
.vf-story.vfs-paused .vfs-pp::before{width:0;height:0;border-style:solid;border-width:7px 0 7px 12px;border-color:transparent transparent transparent #fff;margin-left:3px}
.vf-story .vfs-mute::before{content:"🔇";font-size:14px}
.vf-story.vfs-sound .vfs-mute::before{content:"🔊"}
.vf-story .vfs-nav{position:absolute;top:36%;z-index:5;width:44px;height:44px;margin-top:-22px;border:0;border-radius:50%;background:rgba(2,6,23,.55);cursor:pointer;opacity:0;transition:opacity .2s,background .2s;display:grid;place-items:center;padding:0}
.vf-story .vfs-nav::before{content:"";width:11px;height:11px;border:solid #fff;border-width:0 3px 3px 0;transform:rotate(135deg);margin-left:5px}
.vf-story .vfs-next::before{transform:rotate(-45deg);margin-left:-5px}
.vf-story .vfs-prev{left:10px}.vf-story .vfs-next{right:10px}
.vf-story .vfs-box:hover .vfs-nav,.vf-story .vfs-nav:focus-visible{opacity:1}
.vf-story .vfs-nav:hover{background:rgba(2,6,23,.85)}
@media (hover:none){.vf-story .vfs-nav{opacity:.85}}
.vf-story.vfs-floating .vfs-nav{width:34px;height:34px;margin-top:-17px}
.vf-story.vfs-floating .vfs-nav::before{width:9px;height:9px}
.vf-story.vfs-ad-playing .vfs-ctl,.vf-story.vfs-ad-playing .vfs-click,.vf-story.vfs-ad-playing .vfs-nav{display:none}
.vf-story .vfs-unmute{position:absolute;right:10px;top:10px;z-index:5;border:0;cursor:pointer;background:rgba(255,255,255,.94);color:#0b1220;font:700 13px/1 inherit;padding:8px 12px;border-radius:999px;display:flex;gap:6px;align-items:center;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.vf-story.vfs-sound .vfs-unmute{display:none}
.vf-story .vfs-close{position:absolute;right:-10px;top:-10px;z-index:6;width:28px;height:28px;border-radius:50%;border:0;background:#0b1220;color:#fff;font:700 16px/28px inherit;cursor:pointer;display:none;box-shadow:0 2px 8px rgba(0,0,0,.35)}
.vf-story.vfs-floating .vfs-box{position:fixed;inset:auto;right:16px;bottom:16px;width:min(400px,calc(100vw - 32px));aspect-ratio:16/9;z-index:2147483000;overflow:visible;box-shadow:0 18px 50px rgba(2,6,23,.45);animation:vfs-in .25s ease-out}
.vf-story.vfs-floating .vfs-box>video,.vf-story.vfs-floating .vfs-ad{border-radius:12px;overflow:hidden}
.vf-story.vfs-floating .vfs-close{display:block}
.vf-story .vfs-title{margin-top:8px;font-size:14px;color:#475569}
@keyframes vfs-in{from{transform:translateY(20px);opacity:0}to{transform:none;opacity:1}}
`

/* ============================================================================
   Helpers: injectCss, resolve, prepareTag (ad-tag parameters)
   ============================================================================ */
  function injectCss () {
    if (document.getElementById('vfs-css')) return
    const s = document.createElement('style'); s.id = 'vfs-css'; s.textContent = CSS; document.head.appendChild(s)
  }

  function resolve (url, base) { return new URL(url, base).href }

  // Fill in Google Ad Manager video tag parameters from the player's real state.
  function prepareTag (tag, state) {
    if (!tag) return ''
    let u
    try { u = new URL(tag) } catch (e) { return tag }
    const p = u.searchParams
    p.set('correlator', String(Date.now()) + Math.floor(Math.random() * 1e6))
    if (new RegExp(atob("ZG91YmxlY2xpY2submV0") + "|" + atob("Z29vZ2xlc3luZGljYXRpb24uY29t")).test(u.host)) {
      if (!p.has('description_url')) p.set('description_url', state.pageUrl)
      if (!p.has('url')) p.set('url', state.pageUrl)
      p.set('vpa', state.clickToPlay ? 'click' : 'auto')
      p.set('vpmute', state.muted ? '1' : '0')
      if (!p.has('plcmt')) p.set('plcmt', String(state.placement))
    }
    return u.toString()
  }

/* ============================================================================
   StoryPlayer class: init, visibility/float, slides, playback, ads
   ============================================================================ */
  class StoryPlayer {
    constructor (root) {
      this.root = root
      this.loop = root.dataset.loop !== 'false'
      this.float = root.dataset.float !== 'false'
      this.placement = parseInt(root.dataset.placement || '2', 10)
      this.adTag = root.dataset.adTag || ''
      this.closed = false
      this.started = false
      this.adPlaying = false
      this.listeners = []
    }

    emit (type, detail) {
      this.root.dispatchEvent(new CustomEvent('vfstory:' + type, { detail, bubbles: true }))
    }

    async init () {
      const storyUrl = resolve(this.root.dataset.story, location.href)
      const story = await fetch(storyUrl).then(r => r.json())
      this.story = story
      const asset = f => resolve(f, storyUrl)

      this.root.innerHTML = `
        <div class="vfs-slot"><div class="vfs-box">
          <video playsinline muted preload="metadata" poster="${asset(story.poster)}">
            <source src="${asset(story.video)}" type="video/mp4">
            <track kind="captions" srclang="en" label="English" src="${asset(story.captions)}">
          </video>
          <div class="vfs-click" aria-hidden="true"></div>
          <a class="vfs-hot vfs-hot-title" target="_blank" rel="noopener" data-region="title"></a>
          <a class="vfs-hot vfs-hot-cta" target="_blank" rel="noopener" data-region="cta"></a>
          <div class="vfs-flash" aria-hidden="true"></div>
          <button class="vfs-nav vfs-prev" type="button" aria-label="Previous article"></button>
          <button class="vfs-nav vfs-next" type="button" aria-label="Next article"></button>
          <div class="vfs-ad"></div>
          <button class="vfs-unmute" type="button" aria-label="Unmute">🔇 Tap to unmute</button>
          <div class="vfs-ctl">
            <button class="vfs-pp" type="button" aria-label="Pause"></button>
            <button class="vfs-mute" type="button" aria-label="Unmute"></button>
          </div>
          <button class="vfs-close" type="button" aria-label="Close video">×</button>
        </div></div>`
      // The embed reserves 16:9 space with inline placeholder styles (no layout shift before
      // the player loads); the real player box takes over from here.
      this.root.style.removeProperty('aspect-ratio')
      this.root.style.removeProperty('background')
      this.root.style.removeProperty('border-radius')
      this.slot = this.root.querySelector('.vfs-slot')
      this.box = this.root.querySelector('.vfs-box')
      this.video = this.root.querySelector('video')
      this.adEl = this.root.querySelector('.vfs-ad')
      this.video.muted = true

      this.root.querySelector('.vfs-unmute').onclick = () => this.setMuted(false)
      this.root.querySelector('.vfs-mute').onclick = () => this.setMuted(!this.video.muted)
      this.root.querySelector('.vfs-close').onclick = () => this.close()
      this.root.querySelector('.vfs-pp').onclick = () => this.togglePause()
      // Clicking the video itself pauses/resumes, like any video player.
      this.root.querySelector('.vfs-click').onclick = () => this.togglePause(true)
      const syncPP = () => this.root.classList.toggle('vfs-paused', this.video.paused && !this.adPlaying)
      this.video.addEventListener('play', syncPP)
      this.video.addEventListener('pause', syncPP)
      syncPP()

      this.root.querySelector('.vfs-prev').onclick = () => this.go(-1)
      this.root.querySelector('.vfs-next').onclick = () => this.go(1)

      // Click-through: only the title and the "Read article" button drawn in the video open
      // the article. They follow whichever slide is on screen.
      this.hot = [...this.root.querySelectorAll('.vfs-hot')]
      this.video.addEventListener('timeupdate', () => this.syncLink())
      this.video.addEventListener('seeked', () => this.syncLink())
      this.hot.forEach(a => a.addEventListener('click', () => {
        const s = this.currentSlide()
        this.emit('open', { index: s.index, title: s.title, url: s.url, region: a.dataset.region, time: this.video.currentTime })
      }))
      this.syncLink()
      this.video.addEventListener('volumechange', () => this.root.classList.toggle('vfs-sound', !this.video.muted))
      this.video.addEventListener('ended', () => this.onContentEnded())
      this.video.addEventListener('play', () => { if (!this.started) this.start() })

      this.observe()
      window.addEventListener('resize', () => this.resizeAds())
      this.emit('ready', story)
    }

    observe () {
      // Autoplay / pause by visibility of the inline slot.
      const io = new IntersectionObserver(entries => {
        for (const e of entries) {
          this.inView = e.intersectionRatio >= 0.5
          this.slotGone = !e.isIntersecting && e.boundingClientRect.top < 0
          this.updateFloat()
          if (this.closed) continue
          if (this.inView && !this.userPaused) this.play()
          else if (!this.isFloating()) this.pause()
        }
      }, { threshold: [0, 0.5, 1] })
      io.observe(this.slot)

      // If the player is hidden (e.g. its tab is switched away) while floating, dock and pause.
      // IntersectionObserver doesn't report this case because the slot was already off screen.
      if (window.ResizeObserver) {
        new ResizeObserver(() => {
          if (this.slot.offsetParent !== null || !this.started) return
          this.inView = false
          this.slotGone = false
          this.updateFloat()
          this.pause()
        }).observe(this.slot)
      }
    }

    isFloating () { return this.root.classList.contains('vfs-floating') }

    currentSlide () {
      const slides = this.story.slides || []
      const t = this.video.currentTime
      return slides.find(s => t >= s.clickStart && t < s.clickEnd) || slides[0] || { index: 0, title: this.story.title || '', url: this.story.link || '#' }
    }

    // Jump to the previous/next article (wraps around). Lands just after the slide's
    // entrance animation so its title and button are already fully on screen.
    go (delta) {
      const slides = this.story.slides || []
      if (!slides.length || this.adPlaying) return
      const cur = this.currentSlide().index
      const target = slides[(cur + delta + slides.length) % slides.length]
      this.video.currentTime = Math.min(target.start + 1.3, (target.clickEnd || target.start + 1.3) - 0.1)
      this.syncLink()
      this.emit('nav', { direction: delta < 0 ? 'prev' : 'next', index: target.index, title: target.title, url: target.url })
      if (!this.started) this.start()
    }

    togglePause (flash) {
      if (this.adPlaying) return
      const pausing = !this.video.paused
      this.userPaused = pausing
      if (pausing) this.pause(); else this.play()
      if (flash) {
        const f = this.root.querySelector('.vfs-flash')
        f.classList.toggle('play', !pausing)
        f.classList.remove('on'); void f.offsetWidth; f.classList.add('on')
      }
    }

    syncLink () {
      const s = this.currentSlide()
      // Links are live only while the slide's title/button are actually drawn: not during
      // its first second (still animating in) and not while slide 1 slides back in at the end.
      const t = this.video.currentTime
      const T = 0.7
      const hidden = t < s.start + 1.1 || (this.story.loopStart && t >= this.story.loopStart + T / 2)
      this.root.classList.toggle('vfs-hot-off', !!hidden)
      if (this.linkedSlide === s) return
      this.linkedSlide = s
      // Fallback regions for manifests generated before link positions were recorded.
      const links = s.links || { title: { x: 5.6, y: 55, w: 80, h: 25 }, cta: { x: 5.6, y: 84, w: 18, h: 8 } }
      this.hot.forEach(a => {
        const r = links[a.dataset.region]
        const pad = a.dataset.region === 'cta' ? 0.2 : 0.8
        a.href = s.url
        a.title = s.title
        a.setAttribute('aria-label', 'Read article: ' + s.title)
        a.style.display = r ? '' : 'none'
        if (!r) return
        a.style.left = (r.x - pad) + '%'
        a.style.top = (r.y - pad) + '%'
        a.style.width = (r.w + pad * 2) + '%'
        a.style.height = (r.h + pad * 2) + '%'
      })
    }

    updateFloat () {
      const want = this.float && !this.closed && this.started && this.slotGone
      if (want !== this.isFloating()) {
        this.root.classList.toggle('vfs-floating', want)
        this.resizeAds()
        this.emit(want ? 'float' : 'dock')
      }
    }

    play () {
      if (!this.started) return this.start()
      if (this.adPlaying && this.adsManager) this.adsManager.resume()
      else this.video.play().catch(() => {})
    }

    pause () {
      if (this.adPlaying && this.adsManager) this.adsManager.pause()
      else this.video.pause()
    }

    setMuted (muted) {
      this.video.muted = muted
      if (this.adsManager) this.adsManager.setVolume(muted ? 0 : 1)
      this.root.classList.toggle('vfs-sound', !muted)
    }

    close () {
      this.closed = true
      this.root.classList.remove('vfs-floating')
      this.pause()
      this.emit('close')
    }

/* ============================================================================
   Playback + ads: start / requestAds / onAdsManager / onAdError
   ============================================================================ */
    // ----- playback + ads -----

    start () {
      if (this.started) return
      this.started = true
      this.emit('start')
      this.requestAds()
    }

    // Seconds left in the current ad, or null when unknown / no ad is playing.
    adRemaining () {
      if (!this.adPlaying || !this.adsManager) return null
      const s = this.adsManager.getRemainingTime()
      return s > 0 ? Math.ceil(s) : null
    }

    playContent () {
      const wasAd = this.adPlaying
      this.adPlaying = false
      this.root.classList.remove('vfs-ad-playing')
      if (wasAd) this.emit('adbreakend')
      if (!this.closed && (this.inView || this.isFloating())) this.video.play().catch(() => {})
    }

    async requestAds () {
      if (!this.adTag) return this.playContent()
      let ima
      try {
        ima = await StoryPlayer.loadIma()
      } catch (err) {
        this.emit('aderror', { message: err.message })
        return this.playContent()
      }
      if (!this.adDisplay) {
        this.adDisplay = new ima.AdDisplayContainer(this.adEl, this.video)
        this.adDisplay.initialize()
        this.adsLoader = new ima.AdsLoader(this.adDisplay)
        this.adsLoader.addEventListener(ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED, e => this.onAdsManager(e), false)
        this.adsLoader.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, e => this.onAdError(e), false)
      }
      const req = new ima.AdsRequest()
      req.adTagUrl = prepareTag(this.adTag, {
        pageUrl: location.href.split('#')[0],
        muted: this.video.muted,
        clickToPlay: false,
        placement: this.placement
      })
      const w = this.box.clientWidth; const h = this.box.clientHeight
      req.linearAdSlotWidth = w; req.linearAdSlotHeight = h
      req.nonLinearAdSlotWidth = w; req.nonLinearAdSlotHeight = Math.round(h / 3)
      req.setAdWillAutoPlay(true)
      req.setAdWillPlayMuted(this.video.muted)
      this.emit('adrequest', { tag: req.adTagUrl })
      this.adsLoader.requestAds(req)
    }

    onAdsManager (e) {
      const ima = window.google.ima
      const settings = new ima.AdsRenderingSettings()
      settings.restoreCustomPlaybackStateOnAdBreakComplete = true
      settings.enablePreloading = true
      if (this.adsManager) this.adsManager.destroy()
      const am = this.adsManager = e.getAdsManager(this.video, settings)
      const T = ima.AdEvent.Type
      am.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, ev => this.onAdError(ev))
      am.addEventListener(T.CONTENT_PAUSE_REQUESTED, () => {
        this.adPlaying = true
        this.root.classList.add('vfs-ad-playing')
        this.video.pause()
        this.emit('adbreakstart')
      })
      am.addEventListener(T.CONTENT_RESUME_REQUESTED, () => this.playContent())
      ;[T.LOADED, T.STARTED, T.FIRST_QUARTILE, T.MIDPOINT, T.THIRD_QUARTILE, T.COMPLETE, T.SKIPPED, T.CLICK, T.ALL_ADS_COMPLETED]
        .forEach(t => am.addEventListener(t, ev => {
          const ad = ev.getAd && ev.getAd()
          this.emit('ad', { type: t, adId: ad && ad.getAdId(), duration: ad && ad.getDuration(), linear: ad && ad.isLinear() })
        }))
      try {
        am.init(this.box.clientWidth, this.box.clientHeight, ima.ViewMode.NORMAL)
        am.setVolume(this.video.muted ? 0 : 1)
        am.start()
      } catch (err) {
        this.emit('aderror', { message: err.message })
        this.playContent()
      }
    }

    onAdError (e) {
      const err = e.getError ? e.getError() : e
      this.emit('aderror', { message: err && err.getMessage ? err.getMessage() : String(err), code: err && err.getErrorCode && err.getErrorCode() })
      if (this.adsManager) { this.adsManager.destroy(); this.adsManager = null }
      this.playContent()
    }

    onContentEnded () {
      if (this.adsLoader) this.adsLoader.contentComplete()
      this.emit('complete')
      if (!this.loop || this.closed) return
      // Post-rolls from a VMAP tag play via the existing manager; give them a moment.
      setTimeout(() => {
        if (this.adPlaying) return
        this.video.currentTime = 0
        this.requestAds()
      }, 1200)
    }

    resizeAds () {
      if (this.adsManager && window.google) {
        this.adsManager.resize(this.box.clientWidth, this.box.clientHeight, window.google.ima.ViewMode.NORMAL)
      }
    }
  }

/* ============================================================================
   start(el): instantiate StoryPlayer, expose el.vfStory
   ============================================================================ */
  function start (el) {
    const p = new StoryPlayer(el)
    el.vfStory = p
    p.init().catch(err => { console.error('[vf-story]', err); el.remove() })
  }

  // Lazy by default: nothing (story.json, poster, video, IMA) is fetched until the player is
  // within LAZY_MARGIN of the viewport. data-lazy="false" starts it immediately.
  const LAZY_MARGIN = '600px 0px'
  let lazyObserver = null

/* ============================================================================
   boot(): lazy discovery of .vf-story elements (600px margin)
   ============================================================================ */
  function boot () {
    injectCss()
    document.querySelectorAll('.vf-story:not([data-vfs-init])').forEach(el => {
      el.setAttribute('data-vfs-init', '1')
      if (el.dataset.lazy === 'false' || !('IntersectionObserver' in window)) return start(el)
      if (!lazyObserver) {
        lazyObserver = new IntersectionObserver(entries => {
          entries.forEach(e => {
            if (!e.isIntersecting) return
            lazyObserver.unobserve(e.target)
            start(e.target)
          })
        }, { rootMargin: LAZY_MARGIN })
      }
      lazyObserver.observe(el)
    })
  }

/* ============================================================================
   Google IMA SDK loader (loadIma): on-demand, cached promise
   ============================================================================ */
  // Google IMA SDK, loaded on demand the first time an ad is requested (so pages without an
  // ad tag never download it). Reuses a copy already on the page.
  let imaPromise = null
  function loadIma () {
    if (window.google && window.google.ima) return Promise.resolve(window.google.ima)
    if (!imaPromise) {
      imaPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script')
        s.src = atob("aHR0cHM6Ly9pbWFzZGsuZ29vZ2xlYXBpcy5jb20vanMvc2RrbG9hZGVyL2ltYTMuanM=")
        s.async = true
        const timer = setTimeout(() => reject(new Error('IMA SDK timed out')), 8000)
        s.onload = () => { clearTimeout(timer); window.google && window.google.ima ? resolve(window.google.ima) : reject(new Error('IMA SDK unavailable')) }
        s.onerror = () => { clearTimeout(timer); reject(new Error('IMA SDK blocked (ad blocker?)')) }
        document.head.appendChild(s)
      }).catch(err => { imaPromise = null; throw err })
    }
    return imaPromise
  }
  StoryPlayer.loadIma = loadIma

  window.VFStory = { boot, StoryPlayer }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
