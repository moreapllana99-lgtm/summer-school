/**
 * BuildAI — Landing Page JavaScript
 * Navbar scroll, mobile menu, Intersection Observer reveal,
 * smooth anchor scrolling, FAQ accordion animations.
 */
(function () {
  'use strict';

  /* ── DOM Refs ──────────────────────────────────── */
  const navbar      = document.querySelector('.navbar');
  const mobileBtn   = document.querySelector('.mobile-toggle');
  const navLinks    = document.querySelector('.nav-links');

  /* ── Navbar scroll glass effect ────────────────── */
  function onScroll() {
    navbar.classList.toggle('scrolled', window.scrollY > 10);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ── Mobile menu toggle ────────────────────────── */
  if (mobileBtn && navLinks) {
    mobileBtn.addEventListener('click', () => {
      const open = navLinks.classList.toggle('active');
      mobileBtn.setAttribute('aria-expanded', String(open));
    });

    /* Close on link click */
    navLinks.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        navLinks.classList.remove('active');
        mobileBtn.setAttribute('aria-expanded', 'false');
      });
    });

    /* Close on outside click */
    document.addEventListener('click', (e) => {
      if (!navLinks.classList.contains('active')) return;
      if (!navLinks.contains(e.target) && !mobileBtn.contains(e.target)) {
        navLinks.classList.remove('active');
        mobileBtn.setAttribute('aria-expanded', 'false');
      }
    });

    /* Close on Escape */
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navLinks.classList.contains('active')) {
        navLinks.classList.remove('active');
        mobileBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ── Smooth scroll with offset ─────────────────── */
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
      const id = this.getAttribute('href');
      if (id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const offset = navbar ? navbar.offsetHeight + 24 : 80;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });

  /* ── Intersection Observer: scroll reveal ──────── */
  const revealTargets = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window && revealTargets.length) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target);
        }
      });
    }, { root: null, rootMargin: '0px 0px -48px 0px', threshold: 0.1 });

    revealTargets.forEach(el => observer.observe(el));
  } else {
    /* No IntersectionObserver — show all immediately */
    revealTargets.forEach(el => el.classList.add('visible'));
  }

  /* ── Staggered reveal delays for grids ─────────── */
  [
    '.features-grid .feature-card',
    '.showcase-grid .showcase-card',
    '.testimonial-grid .testimonial-card',
    '.pricing-grid .pricing-card',
    '.faq-list .faq-item',
    '.steps .step',
  ].forEach(selector => {
    document.querySelectorAll(selector).forEach((el, i) => {
      el.style.transitionDelay = (i * 80) + 'ms';
    });
  });

  /* ── FAQ: smooth open/close animation ──────────── */
  document.querySelectorAll('.faq-item').forEach(item => {
    item.addEventListener('toggle', () => {
      if (item.open) {
        /* Close siblings for accordion feel */
        const parent = item.parentElement;
        parent.querySelectorAll('.faq-item').forEach(sibling => {
          if (sibling !== item && sibling.open) sibling.open = false;
        });
      }
    });
  });

})();

