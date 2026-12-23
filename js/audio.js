// AudioManager。録音の素材（割れる・金属・水・祭りの遠い音）に加えて、擦る音は動きの速さと汚れで毎フレーム変える。
// ガリガリ・ザリザリのような「擦る連続音」は速さ・汚れ・道具で質が変わるので、ノイズを濾して粒（グレイン）で作る。固定の録音を繰り返さない。
export const Aud = {
  ctx: null, muted: false, vol: 0.8, away: false, paused: false, bufs: {}, last: {}, played: {}, grainCount: 0, grainLive: 0, sampleLive: 0, nextWater: 0, nextFleck: 0,
  init() {
    if (this.ctx) { if (this.away) this.wake(); else if (this.ctx.state === 'suspended') this.ctx.resume(); return }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return
    try {
      const c = this.ctx = new AC()
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.vol
      // 2026-12-20 本人「音量がかなり小さい」: 全体を約2.6倍に持ち上げ、重なって割れないよう出口でコンプレッサーをかける
      this.boost = c.createGain(); this.boost.gain.value = 2.6
      this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.knee.value = 8; this.comp.ratio.value = 6; this.comp.attack.value = 0.004; this.comp.release.value = 0.2
      this.master.connect(this.boost); this.boost.connect(this.comp); this.comp.connect(c.destination)
      this.sfx = c.createGain(); this.sfx.gain.value = 1; this.sfx.connect(this.master)
      this.amb = c.createGain(); this.amb.gain.value = 0.0001; this.amb.connect(this.master)
      // ノイズの素（2秒）。白色に近いものと、少し低めに寄せたもの
      const n = c.sampleRate * 2, nb = c.createBuffer(1, n, c.sampleRate), d = nb.getChannelData(0); let b0 = 0
      for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; d[i] = w * 0.7 + b0 * 4 * 0.3 }
      this.noise = nb
      // 連続音の声（ノイズを帯域フィルタ→音量）
      this.v = {}
      for (const [name, type] of [['fric', 'bandpass'], ['pour', 'bandpass'], ['steam', 'highpass'], ['rub', 'bandpass']]) {
        const s = c.createBufferSource(); s.buffer = nb; s.loop = true
        const f = c.createBiquadFilter(); f.type = type; f.frequency.value = 2000; f.Q.value = 1
        const g = c.createGain(); g.gain.value = 0
        s.connect(f); f.connect(g); g.connect(this.sfx); s.start(0, Math.random())
        this.v[name] = { f, g, target: 0, cur: 0 }
      }
      // 部屋の響き（短い）
      this.load(['crack1', 'crack2', 'crack3', 'clang1', 'clang2', 'splash1', 'splash2', 'bin1', 'fall1', 'crowd', 'wind'])
    } catch (e) { this.ctx = null }
  },
  async load(names) {
    await Promise.all(names.map(async n => {
      if (this.bufs[n]) return; this.bufs[n] = 'loading'
      try { const ab = await (await fetch('snd/' + n + '.mp3')).arrayBuffer(); this.bufs[n] = await new Promise((ok, ng) => this.ctx.decodeAudioData(ab, ok, ng)) } catch (e) { delete this.bufs[n] }
    }))
    this.startAmbient()
  },
  startAmbient() {
    const c = this.ctx; if (!c || this.ambOn || !this.bufs.crowd || this.bufs.crowd === 'loading') return
    this.ambOn = true
    const mk = (name, f0, vol) => {
      const s = c.createBufferSource(); s.buffer = this.bufs[name]; s.loop = true
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = f0
      const g = c.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(this.amb); s.start(0, Math.random() * 5)
    }
    mk('crowd', 700, 0.35); if (this.bufs.wind && this.bufs.wind !== 'loading') mk('wind', 1400, 0.22)
    this.amb.gain.cancelScheduledValues(c.currentTime); this.amb.gain.setValueAtTime(0.0001, c.currentTime); this.amb.gain.linearRampToValueAtTime(0.5, c.currentTime + 2.5)
  },
  setMute(m) { this.muted = m; this.applyMaster() },
  setVol(v) { this.vol = v; this.applyMaster() },
  applyMaster() { if (this.master) this.master.gain.value = this.muted || this.away ? 0 : this.vol },
  setPaused(p) { this.paused = p; if (p) for (const k in this.v) { this.v[k].target = -1 } },
  sleep() { if (this.away) return; this.away = true; if (this.ctx) { this.applyMaster(); try { this.ctx.suspend() } catch (e) {} } },
  wake() { if (!this.away) return; this.away = false; if (this.ctx) { try { this.ctx.resume() } catch (e) {} this.applyMaster() } },
  pick(name) { const a = this.arr[name] || [name]; let n; do { n = a[(Math.random() * a.length) | 0] } while (a.length > 1 && n === this.last[name]); this.last[name] = n; return n },
  arr: { crack: ['crack1', 'crack2', 'crack3'], clang: ['clang1', 'clang2'], splash: ['splash1', 'splash2'] },
  // 録音を鳴らす（ピッチを少し揺らす）
  play(name, o = {}) {
    this.played[name] = (this.played[name] || 0) + 1
    if (!this.ctx || this.away || this.paused || this.sampleLive >= 22) return
    const key = this.pick(name), buf = this.bufs[key]; if (!buf || buf === 'loading') return
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain()
    s.buffer = buf; s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - 0.5) * (o.jitter ?? 0.12)); g.gain.value = o.vol ?? 0.6
    let node = g
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); node = f }
    s.connect(g); node.connect(this.sfx); s.start(c.currentTime + (o.delay || 0), o.offset || 0)
    if (o.dur) {
      const t=c.currentTime+(o.delay||0), level=g.gain.value
      g.gain.setValueAtTime(0,t)
      g.gain.linearRampToValueAtTime(level,t+(o.attack||.003))
      g.gain.exponentialRampToValueAtTime(.0001,t+o.dur)
      s.stop(t+o.dur+.01)
    }
    this.sampleLive++
    s.onended=()=>{this.sampleLive--}
  },
  // 粒（グレイン）。ノイズの短い切れ端を帯域フィルタに通す。ガリッ・ザリッ・パチッ
  grain(freq, q, gain, dur, o = {}) {
    this.played.grain = (this.played.grain || 0) + 1
    if (!this.ctx || this.away || this.paused || this.grainLive > 28) return
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; f.type = o.type || 'bandpass'; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + (o.att ?? 0.002)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02)
    this.grainLive++; s.onended = () => { this.grainLive-- }
  },
  voice(name,gain,freq,q,tc=.04) {
    const x=this.v[name], t=this.ctx.currentTime
    if (this.muted) gain=0
    if (x.target!==gain) { x.g.gain.setTargetAtTime(gain,t,tc); x.target=gain }
    if (gain && x.freq!==freq) { x.f.frequency.setTargetAtTime(freq,t,.03); x.freq=freq }
    if (gain && x.q!==q) { x.f.Q.setTargetAtTime(q,t,.03); x.q=q }
  },
  // 毎フレーム。st: {tool, speed (m/s), contact, dirt (0..1: 下の汚れ), carbon (0..1), pour, steam}
  update(dt, st) {
    if (!this.ctx || this.away) return
    const c = this.ctx
    const sp = Math.min(1, st.speed / 1.6), on = st.contact && !this.paused && st.speed > 0.03
    let fricG = 0, fricF = 2000, fricQ = 1, rubG = 0, rubF = 3000, rubQ = 1
    this._ph = (this._ph || 0) + dt * (5 + sp * 14)
    const tool = st.tool
    if (on) {
      if (tool === 'scraper') {
        // 汚れた所はガリガリ（粒が荒く低い）、きれいな所はシャーッと高く滑らか
        const dirty = Math.max(st.dirt, st.carbon)
        const rate = (14 + 70 * sp) * (0.35 + 0.65 * dirty)
        this._acc = (this._acc || 0) + rate * dt
        while (this._acc >= 1) { this._acc -= 1; this.grain(900 + Math.random() * 1500 + (1 - dirty) * 1800, 1.4 + Math.random() * 2, (0.05 + 0.2 * sp) * (0.5 + 0.7 * dirty) * (0.6 + Math.random() * 0.8) * (0.6 + 0.8 * st.carbon), 0.012 + Math.random() * 0.03) }
        fricG = sp * (0.035 + 0.05 * dirty); fricF = 1500 + (1 - dirty) * 2800 + sp * 800; fricQ = 0.9
        rubG = sp * (1 - dirty) * 0.05; rubF = 5200; rubQ = 3
      } else if (tool === 'spatula') {
        const rate = 8 + 36 * sp; this._acc = (this._acc || 0) + rate * dt
        while (this._acc >= 1) { this._acc -= 1; this.grain(2200 + Math.random() * 2500, 1, (0.03 + 0.1 * sp) * (0.5 + Math.random()), 0.02 + Math.random() * 0.02) }
        fricG = sp * 0.06; fricF = 3000 + sp * 1500; fricQ = 0.7
        if (st.pushing) { this._acc2 = (this._acc2 || 0) + (6 + 20 * sp) * dt; while (this._acc2 >= 1) { this._acc2 -= 1; this.grain(500 + Math.random() * 500, 0.8, 0.12 * Math.min(1, st.pushing / 4 + 0.3), 0.04 + Math.random() * 0.05, { att: 0.006 }) } }
      } else if (tool === 'stone') {
        const rate = 40 + 90 * sp; this._acc = (this._acc || 0) + rate * dt
        const amt = 0.35 + 0.65 * Math.max(st.dirt, 0.2)
        while (this._acc >= 1) { this._acc -= 1; this.grain(2800 + Math.random() * 2400, 2.5, (0.025 + 0.06 * sp) * amt * (0.4 + Math.random()), 0.006 + Math.random() * 0.012) }
        fricG = sp * 0.05 * amt; fricF = 3600; fricQ = 1.5
      } else if (tool === 'pad') {
        const mod = 0.55 + 0.45 * Math.abs(Math.sin(this._ph))
        rubG = sp * (0.07 + 0.08 * st.wet) * mod; rubF = 6000 + st.wet * 1500; rubQ = 0.6
        fricG = sp * 0.05 * mod; fricF = 2500; fricQ = 0.7
      } else if (tool === 'cloth') {
        const wet = Math.min(1, st.wet)
        // 濡れていると布はキュッキュッ、乾いているとシュッシュッ
        const mod = 0.4 + 0.6 * Math.abs(Math.sin(this._ph * 0.55))
        fricG = sp * (0.05 + 0.08 * wet) * mod; fricF = 900 + wet * 600; fricQ = 8 * wet + 0.7
        rubG = sp * 0.03 * (1 - wet) * mod; rubF = 3600; rubQ = 0.8
      } else if (tool === 'squeegee') {
        const mod = 0.55 + 0.45 * Math.abs(Math.sin(this._ph * 0.7))
        fricG = sp * (0.04 + 0.06 * Math.min(1, st.wet)) * mod; fricF = 1100 + 500 * Math.sin(this._ph); fricQ = 1.6
        rubG = sp * 0.03 * Math.min(1, st.wet); rubF = 2600; rubQ = 1
        if (st.pile > 0.2 && Math.random() < dt * 9) this.play('splash', { vol: 0.12 + 0.1 * Math.min(1, st.pile), rate: 1.3 + Math.random() * 0.5, dur: 0.3, lp: 3000 })
      } else if (tool === 'ice') {
        fricG = sp * 0.035; fricF = 1800; fricQ = 1
      }
    }
    // 連続音は低く敷き、実録音の異なる区間を短く重ねて刃の引っ掛かりと水音を出す
    if(on && (tool==='scraper'||tool==='spatula') && c.currentTime>=this.nextFleck) {
      const load=Math.max(st.carbon,Math.min(1,st.pushing*.12))
      this.nextFleck=c.currentTime+(.058+.11*Math.random())/(.25+sp)
      this.play(load>.28 ? 'crack':'clang',{vol:sp*(.075+.13*load),offset:.014+.12*Math.random(),
        rate:.74+.37*sp+.16*Math.random(),lp:4600-st.wet*2500,dur:.085+.09*Math.random(),attack:.009})
    }
    const flow=st.pour>0 && !this.paused, water=flow && tool==='water'
    const hot=water ? st.heat*(1-.64*st.wet) : 0
    if(water && c.currentTime>=this.nextWater) {
      this.nextWater=c.currentTime+.12+Math.random()*.13
      this.play('splash',{vol:.22,rate:.91+.34*Math.random(),offset:Math.random()*.095,lp:3600,dur:.29,attack:.019})
    }
    if(hot>0 && Math.random()<dt*18*hot) this.grain(2900+Math.random()*3900,.8,.055*hot,.038)
    const steamG=this.paused ? 0 : Math.min(.14,.073*st.steam+.096*hot)
    this.voice('fric',fricG,fricF,fricQ)
    this.voice('rub',rubG,rubF,rubQ)
    this.voice('pour',flow ? .094 : 0,water ? 1620+sp*450 : 1160,.56,.06)
    this.voice('steam',steamG,3700+1300*hot,.68,hot>.4 ? .023 : .17)
    // 氷が溶ける・ジュワー
    if (st.melt > 0 && !this.paused) { this._acc3 = (this._acc3 || 0) + (6 + st.melt * 60) * dt; while (this._acc3 >= 1) { this._acc3 -= 1; this.grain(5000 + Math.random() * 3000, 1.2, 0.03 + Math.random() * 0.08 * Math.min(1, st.melt), 0.01 + Math.random() * 0.03, { type: 'highpass' }) } }
  },
}
;(() => {
  const hide = () => Aud.sleep()
  addEventListener('pagehide', hide)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hide() })
  document.addEventListener('freeze', hide)
  const touch = () => { if (Aud.away && document.visibilityState === 'visible') Aud.wake() }
  for (const n of ['pointerdown', 'touchend', 'keydown']) addEventListener(n, touch, true)
})()
window.Aud = Aud
