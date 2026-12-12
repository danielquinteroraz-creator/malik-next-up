(() => {
  const config = window.campaignConfig;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const { gsap, ScrollTrigger, SplitText, DrawSVGPlugin, Lenis, track } = window;
  const canAnimate = Boolean(gsap && ScrollTrigger && SplitText && DrawSVGPlugin);

  if (canAnimate) gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin);

  function intro() {
    if (!motion.matches || !canAnimate || location.hash) return;
    try {
      if (sessionStorage.getItem('next-up-intro')) return;
      sessionStorage.setItem('next-up-intro', 'seen');
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }

    const tunnel = $('.tunnel');
    const skip = $('.intro-skip');
    let timeline;
    function done() {
      tunnel.hidden = true;
      skip.hidden = true;
      skip.removeEventListener('click', finish);
      document.removeEventListener('keydown', key);
      motion.removeEventListener('change', finish);
    }
    function finish() {
      timeline?.progress(1);
      done();
    }
    function key(event) {
      if (event.key === 'Escape' || event.key === 'Tab') finish();
    }

    tunnel.hidden = false;
    skip.hidden = false;
    skip.addEventListener('click', finish);
    document.addEventListener('keydown', key);
    motion.addEventListener('change', finish);
    timeline = gsap.timeline({ delay: 0.19, onComplete: done })
      .to($('.tunnel i:first-child'), { xPercent: -101, duration: 0.63, ease: 'power3.inOut' })
      .to($('.tunnel i:last-child'), { xPercent: 101, duration: 0.63, ease: 'power3.inOut' }, 0);
    return 0.25;
  }

  const introDelay = intro() || 0;
  $('.skip').addEventListener('click', () => $('#main').focus({ preventScroll: true }));

  const concept = $('.concept');
  const dismiss = $('button', concept);
  dismiss.hidden = false;
  dismiss.addEventListener('click', () => {
    concept.hidden = true;
    $('.header .identity').focus({ preventScroll: true });
    ScrollTrigger?.refresh();
  });

  const board = $('.countdown');
  const digits = $$('.digits', board);
  const boardStatus = $('.countdown-status', board);
  const units = ['day', 'hour', 'minute'];
  const launch = Date.parse(config.launch);
  let lastMinute = '';
  let timer;

  function updateClock() {
    const total = Math.max(0, Math.ceil((launch - Date.now()) / 1000));
    if (!Number.isFinite(total)) {
      $('.board-label', board).textContent = 'Launch time to be announced';
      $('.clock', board).hidden = true;
      clearInterval(timer);
      return;
    }
    if (total === 0) {
      $('.clock', board).hidden = true;
      $('.live-now', board).hidden = false;
      boardStatus.textContent = 'The campaign is live now.';
      clearInterval(timer);
      return;
    }

    const values = [Math.floor(total / 86400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
    digits.forEach((digit, index) => {
      const value = String(values[index]).padStart(2, '0');
      if (digit.textContent === value) return;
      const firstValue = digit.textContent === '--';
      const incoming = document.createElement('span');
      incoming.textContent = value;
      digit.replaceChildren(incoming);
      if (motion.matches && gsap && !firstValue) {
        gsap.from(incoming, { yPercent: 100, duration: .28, ease: 'power2.out' });
      }
    });

    const currentMinute = values.slice(0, 3).join(':');
    if (currentMinute !== lastMinute) {
      lastMinute = currentMinute;
      const time = values.slice(0, 3).flatMap((value, index) =>
        value ? [value + ' ' + units[index] + (value === 1 ? '' : 's')] : []);
      boardStatus.textContent = time.length ? time.join(', ') + ' until campaign launch.' : 'Less than a minute until campaign launch.';
    }
  }
  if (launch > Date.now()) timer = setInterval(updateClock, 250);
  updateClock();

  const viewObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      track('countdown_viewed');
      viewObserver.unobserve(entry.target);
    }
  }, { threshold: 0.4 });
  viewObserver.observe(board);

  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link.dataset.cta) track('cta_click', { cta: link.dataset.cta });
    if (link.hasAttribute('download')) track('download', { file: new URL(link.href).pathname.split('/').pop() });
  });

  const filters = $('.filters');
  const mediaFiles = $$('.downloads li');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    const category = button.dataset.filter;
    $$('button', filters).forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
    let visible = 0;
    for (const file of mediaFiles) {
      file.hidden = category !== 'all' && file.dataset.category !== category;
      if (!file.hidden) visible++;
    }
    $('.filter-status').textContent = visible + (visible === 1 ? ' file shown.' : ' files shown.');
    track('media_filter', { category });
    ScrollTrigger?.refresh();
  });

  for (const play of $$('.play')) {
    play.addEventListener('toggle', () => ScrollTrigger?.refresh());
  }

  const shareOptions = $('.share-options');
  const nativeShare = $('[data-share="native"]');
  const currentPage = new URL(location.href);
  currentPage.hash = '';
  const shareUrl = config.social.shareUrl || currentPage.href;
  const encodedUrl = encodeURIComponent(shareUrl);
  const shareTitle = 'NEXT UP | Malik Mustapha Foundation';
  const shareText = 'From Charlotte to the League — and back. #NextUp';
  const shareLinks = {
    x: 'https://twitter.com/intent/tweet?url=' + encodedUrl + '&text=' + encodeURIComponent(shareText),
    facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + encodedUrl,
    linkedin: 'https://www.linkedin.com/sharing/share-offsite/?url=' + encodedUrl
  };
  for (const [network, href] of Object.entries(shareLinks)) {
    const link = $('[data-share="' + network + '"]');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  shareOptions.hidden = false;
  nativeShare.hidden = typeof navigator.share !== 'function';
  let toastTimer;

  function toast(message) {
    const status = $('.toast');
    clearTimeout(toastTimer);
    status.textContent = message;
    toastTimer = setTimeout(() => { status.textContent = ''; }, 3800);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const input = document.createElement('textarea');
      input.value = shareUrl;
      input.className = 'sr-only';
      input.readOnly = true;
      document.body.append(input);
      input.select();
      const copied = document.execCommand('copy');
      input.remove();
      $('[data-share="copy"]').focus();
      if (!copied) throw new Error('Clipboard unavailable');
    }
  }

  shareOptions.addEventListener('click', async event => {
    const control = event.target.closest('[data-share]');
    if (!control) return;
    const network = control.dataset.share;
    if (network === 'native') {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
      } catch (error) {
        if (error.name !== 'AbortError') toast('Choose a network or copy the link to share.');
        return;
      }
    }
    if (network === 'copy') {
      try {
        await copyLink();
        toast('Copied');
      } catch {
        toast('Copy the campaign URL from your address bar.');
        return;
      }
    }
    track('share', { network });
  });

  const socialProfiles = [
    ['Instagram', config.social.instagramHandle, handle => 'https://www.instagram.com/' + handle + '/embed/'],
    ['TikTok', config.social.tiktokHandle, handle => 'https://www.tiktok.com/embed/@' + handle]
  ];
  for (const [name, rawHandle, profileUrl] of socialProfiles) {
    const handle = rawHandle.trim().replace(/^@/, '');
    if (!/^[\w.]{1,30}$/.test(handle)) continue;
    const frame = document.createElement('iframe');
    frame.loading = 'lazy';
    frame.title = name + ' profile for @' + handle;
    frame.src = profileUrl(encodeURIComponent(handle));
    $('.feed-message').hidden = true;
    $('.feed-embeds').append(frame);
  }

  const form = $('.updates');
  form.hidden = false;
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    // Connect the campaign email provider here, then confirm only after it accepts the signup.
    form.reset();
    $('.form-status', form).textContent = 'Thanks for trying the signup. Your email wasn’t sent.';
    track('form_submit', { form: 'campaign_updates' });
  });
  form.addEventListener('input', () => { $('.form-status', form).textContent = ''; });

  if (!canAnimate) return;
  const responsive = gsap.matchMedia();

  responsive.add('(prefers-reduced-motion: no-preference)', () => {
    const lenis = Lenis ? new Lenis({ anchors: true }) : null;
    const tick = time => lenis?.raf(time * 1000);
    if (lenis) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(tick);
    }

    const splits = [];
    const hero = gsap.timeline({ delay: introDelay });
    for (const [index, word] of $$('.hero-word').entries()) {
      const split = SplitText.create(word, { type: 'chars', mask: 'chars', aria: 'none' });
      splits.push(split);
      hero.from(split.chars, { yPercent: 115, duration: .66, stagger: .028, ease: 'power4.out' }, index * .1);
    }
    hero.from('.capsule', { clipPath: 'inset(0 50% 0 50% round 100vmax)', duration: .76, stagger: .11, ease: 'power3.inOut' }, .12);
    hero.from('.hero-base', { opacity: 0, y: 10, duration: .45, ease: 'power2.out' }, .42);

    for (const heading of $$('.reveal')) {
      const split = SplitText.create(heading, {
        type: 'lines',
        mask: 'lines',
        autoSplit: true,
        onSplit(self) {
          return gsap.from(self.lines, {
            yPercent: 105, duration: .7, stagger: .1, ease: 'power3.out',
            scrollTrigger: { trigger: heading, start: 'top 90%', once: true }
          });
        }
      });
      splits.push(split);
    }

    for (const section of $$('.ruled')) {
      gsap.from(section, {
        '--rule': 0, duration: .65, ease: 'power2.inOut',
        scrollTrigger: { trigger: section, start: 'top 87%', once: true }
      });
    }

    const numberNodes = $$('[data-count]');
    for (const node of numberNodes) {
      if (node.dataset.counted) continue;
      const value = { number: 0 };
      ScrollTrigger.create({
        trigger: node, start: 'top 90%', once: true,
        onEnter() {
          node.dataset.counted = 'true';
          gsap.to(value, {
            number: +node.dataset.count, duration: .75, ease: 'power2.out',
            onUpdate: () => { node.textContent = Math.round(value.number) + node.dataset.suffix; }
          });
        }
      });
    }

    const routeListeners = [];
    for (const play of $$('.play')) {
      const route = $('.route', play);
      const summary = $('summary', play);
      const draw = gsap.fromTo(route, { drawSVG: '0%' }, { drawSVG: '100%', duration: .62, ease: 'power2.out', paused: true });
      const replay = () => draw.restart();
      for (const type of ['pointerenter', 'focus']) {
        summary.addEventListener(type, replay);
        routeListeners.push(() => summary.removeEventListener(type, replay));
      }
      ScrollTrigger.create({ trigger: summary, start: 'top 89%', once: true, onEnter: replay });
    }

    return () => {
      gsap.ticker.remove(tick);
      lenis?.destroy();
      splits.forEach(split => split.revert());
      routeListeners.forEach(remove => remove());
      numberNodes.forEach(node => { node.textContent = node.dataset.count + node.dataset.suffix; });
    };
  });

  const stage = $('.run-stage');
  const field = $('.field-track');
  const route = $('.field-route', field);
  const photos = $$('.run-photo img', field);

  responsive.add('(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)', () => {
    document.documentElement.classList.add('horizontal-run');
    const distance = () => field.scrollWidth - $('.field-window').clientWidth;
    const stops = $$('.stop', field);
    const yardage = $('.yardage', route);
    const stopPositions = [10, 24, 38, 66, 86];
    let currentStop = -1;
    let previousYard = -1;

    function markProgress(progress) {
      // The route starts at 3% and ends at 93%. Each 14% of field width equals ten yards.
      const position = 3 + progress * 90;
      const yard = Math.round(10 + (position - 10) / 1.4);
      if (yard !== previousYard) {
        yardage.textContent = 'YD ' + String(yard).padStart(2, '0');
        previousYard = yard;
      }

      const nearestStop = stopPositions.reduce((nearest, stop, index) =>
        Math.abs(position - stop) < Math.abs(position - stopPositions[nearest]) ? index : nearest, 0);
      if (nearestStop !== currentStop) {
        stops[currentStop]?.classList.remove('is-current');
        stops[nearestStop].classList.add('is-current');
        currentStop = nearestStop;
      }
    }

    markProgress(0);
    const fieldLoader = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      photos.forEach(photo => { photo.loading = 'eager'; });
      fieldLoader.disconnect();
    }, { rootMargin: '350px 0px' });
    fieldLoader.observe(stage);
    const travel = gsap.timeline({
      onUpdate() { markProgress(this.progress()); },
      scrollTrigger: { trigger: stage, start: 'top top', end: () => '+=' + distance(), pin: true, scrub: .45, invalidateOnRefresh: true }
    });
    travel.to(field, { x: () => -distance(), ease: 'none' }, 0)
      .fromTo(route, { '--progress': 0 }, { '--progress': 1, ease: 'none' }, 0);
    return () => {
      fieldLoader.disconnect();
      stops[currentStop]?.classList.remove('is-current');
      document.documentElement.classList.remove('horizontal-run');
    };
  });

  responsive.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference), (max-height: 639px) and (prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(route, { '--progress': 0 }, {
      '--progress': 1, ease: 'none',
      scrollTrigger: { trigger: field, start: 'top 75%', end: 'bottom 55%', scrub: true }
    });
    for (const photo of photos) {
      gsap.fromTo(photo, { yPercent: -3 }, {
        yPercent: 3, ease: 'none',
        scrollTrigger: { trigger: photo.parentElement, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    }
  });

  responsive.add({
    pointer: '(pointer: fine) and (prefers-reduced-motion: no-preference)',
    desktop: '(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
  }, ({ conditions }) => {
    const selector = conditions.desktop ? '.button.primary, .join-grid .button' : '.button.primary';
    const removeListeners = $$(selector).map(button => {
      const x = gsap.quickTo(button, 'x', { duration: .28, ease: 'power2.out' });
      const y = gsap.quickTo(button, 'y', { duration: .28, ease: 'power2.out' });
      const move = event => {
        const bounds = button.getBoundingClientRect();
        x(((event.clientX - bounds.left) / bounds.width - .5) * 12);
        y(((event.clientY - bounds.top) / bounds.height - .5) * 12);
      };
      const reset = () => { x(0); y(0); };
      button.addEventListener('pointermove', move);
      button.addEventListener('pointerleave', reset);
      return () => {
        button.removeEventListener('pointermove', move);
        button.removeEventListener('pointerleave', reset);
      };
    });
    return () => removeListeners.forEach(remove => remove());
  });

  document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
