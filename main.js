/* ============================================
   PRECIFICAPÃO — Landing Page JS
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {

  // --- Navbar scroll effect ---
  const navbar = document.querySelector('.navbar');
  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  });

  // --- Mobile menu toggle ---
  const toggle = document.querySelector('.navbar__toggle');
  const links  = document.querySelector('.navbar__links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      links.style.display = links.style.display === 'flex' ? 'none' : 'flex';
      links.style.flexDirection = 'column';
      links.style.position = 'absolute';
      links.style.top = '60px';
      links.style.left = '0';
      links.style.right = '0';
      links.style.background = 'var(--bg-card)';
      links.style.padding = '1rem';
      links.style.borderBottom = '1px solid var(--border)';
    });
  }

  // --- Smooth scroll para âncoras ---
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', e => {
      e.preventDefault();
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // --- Animação de entrada (Intersection Observer) ---
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.feature-card, .step, .pricing-card, .testimonial-card').forEach(el => {
    el.classList.add('fade-in');
    observer.observe(el);
  });

  // --- Counter animado nos stats ---
  function animateCounter(el) {
    const target = parseFloat(el.dataset.target);
    const prefix = el.dataset.prefix || '';
    const suffix = el.dataset.suffix || '';
    const duration = 1500;
    const start = performance.now();

    function update(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      el.textContent = prefix + (Number.isInteger(target) ? Math.round(current) : current.toFixed(1)) + suffix;
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  const statsObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        statsObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  document.querySelectorAll('[data-target]').forEach(el => statsObserver.observe(el));

  // --- Mockup interativo: atualiza preços ao hover ---
  document.querySelectorAll('.mockup__product').forEach(product => {
    product.addEventListener('mouseenter', () => {
      const margin = product.querySelector('.mockup__product-margin');
      if (margin) {
        margin.style.background = 'rgba(34,197,94,.2)';
      }
    });
    product.addEventListener('mouseleave', () => {
      const margin = product.querySelector('.mockup__product-margin');
      if (margin) {
        margin.style.background = 'rgba(34,197,94,.1)';
      }
    });
  });

});

/* --- CSS para animações de entrada --- */
const style = document.createElement('style');
style.textContent = `
  .fade-in {
    opacity: 0;
    transform: translateY(24px);
    transition: opacity 0.5s ease, transform 0.5s ease;
  }
  .fade-in.is-visible {
    opacity: 1;
    transform: translateY(0);
  }
  .feature-card:nth-child(2) { transition-delay: 0.1s; }
  .feature-card:nth-child(3) { transition-delay: 0.2s; }
  .feature-card:nth-child(4) { transition-delay: 0.1s; }
  .feature-card:nth-child(5) { transition-delay: 0.2s; }
  .feature-card:nth-child(6) { transition-delay: 0.3s; }
  .step:nth-child(2) { transition-delay: 0.1s; }
  .step:nth-child(3) { transition-delay: 0.2s; }
  .step:nth-child(4) { transition-delay: 0.3s; }
`;
document.head.appendChild(style);
