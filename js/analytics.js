(() => {
  const { plausibleDomain, ga4Id } = window.campaignConfig.analytics;
  const dataLayer = window.dataLayer = window.dataLayer || [];

  function script(src) {
    const element = document.createElement('script');
    element.async = true;
    element.src = src;
    return element;
  }

  if (plausibleDomain) {
    window.plausible = window.plausible || function () {
      (window.plausible.q = window.plausible.q || []).push(arguments);
    };
    const element = script('https://plausible.io/js/script.js');
    element.dataset.domain = plausibleDomain;
    document.head.append(element);
  }

  if (ga4Id) {
    window.gtag = window.gtag || function () { dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ga4Id);
    document.head.append(script('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4Id)));
  }

  window.track = (name, props = {}) => {
    dataLayer.push({ ...props, event: name });
    // GA4's loader also listens to dataLayer, so the named event is passed once via gtag.
    if (ga4Id) window.gtag('event', name, props);
    if (plausibleDomain) window.plausible(name, { props });
  };
})();
