/* Native-scroll, accessible wheel picker. Selection is a draft until Done. */
(() => {
  'use strict';
  const ROW = 46,
    clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
    pad = (n) => String(n).padStart(2, '0');
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const toParts = (time, format) =>
    format === '12'
      ? { hour: time.hour % 12 || 12, minute: time.minute, period: time.hour >= 12 ? 'PM' : 'AM' }
      : { hour: time.hour, minute: time.minute, period: 'AM' };
  const fromParts = (parts, format) => ({
    hour: format === '12' ? (parts.hour % 12) + (parts.period === 'PM' ? 12 : 0) : parts.hour,
    minute: parts.minute,
  });
  class TimeWheel {
    constructor(root, { onChange = () => {} } = {}) {
      this.root = root;
      this.onChange = onChange;
      this.format = '24';
      this.opened = false;
      this.parts = { hour: 0, minute: 0, period: 'AM' };
      this.columns = [
        ['hour', root.querySelector('#time-hours')],
        ['minute', root.querySelector('#time-minutes')],
        ['period', root.querySelector('#time-period')],
      ];
      for (const [key, el] of this.columns) {
        el.addEventListener(
          'scroll',
          () => {
            if (!this.opened || el.hidden) return;
            this.readColumn(key, el);
          },
          { passive: true },
        );
        el.addEventListener('click', (e) => {
          const row = e.target.closest('[data-value-index]');
          if (row) {
            this.choose(key, el, Number(row.dataset.valueIndex));
            el.focus({ preventScroll: true });
          }
        });
        el.addEventListener('keydown', (e) => {
          if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) return;
          e.preventDefault();
          const i = this.index(key, el),
            v = this.values(key);
          const next =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? v.length - 1
                : i + ({ ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 }[e.key] || 0);
          this.choose(key, el, next);
        });
      }
    }
    values(key) {
      return key === 'minute'
        ? range(60)
        : key === 'period'
          ? ['AM', 'PM']
          : this.format === '12'
            ? range(12).map((i) => i + 1)
            : range(24);
    }
    index(key, el) {
      return clamp(Math.round(el.scrollTop / ROW), 0, this.values(key).length - 1);
    }
    choose(key, el, i) {
      const v = this.values(key);
      i = clamp(i, 0, v.length - 1);
      el.scrollTop = i * ROW;
      this.parts[key] = v[i];
      this.paintSelection(key, el, i);
      this.onChange(this.value());
    }
    paintSelection(key, el, index) {
      const old = el.querySelector('.wheel-item.selected'),
        next = el.children[index];
      if (old && old !== next) {
        old.classList.remove('selected');
        old.setAttribute('aria-selected', 'false');
      }
      if (next) {
        next.classList.add('selected');
        next.setAttribute('aria-selected', 'true');
        el.setAttribute('aria-activedescendant', next.id);
      }
    }
    readColumn(key, el) {
      const i = this.index(key, el),
        v = this.values(key)[i];
      if (this.parts[key] !== v) {
        this.parts[key] = v;
        this.paintSelection(key, el, i);
        this.onChange(this.value());
      }
    }
    open(time, format = '24') {
      this.opened = false;
      this.format = format === '12' ? '12' : '24';
      this.parts = toParts(time, this.format);
      for (const [key, el] of this.columns) {
        el.hidden = key === 'period' && this.format === '24';
        const values = this.values(key),
          sel = values.indexOf(this.parts[key]);
        el.innerHTML = values
          .map(
            (v, i) =>
              '<div class="wheel-item' +
              (i === sel ? ' selected' : '') +
              '" id="wheel-' +
              key +
              '-' +
              i +
              '" role="option" aria-selected="' +
              (i === sel) +
              '" data-value-index="' +
              i +
              '">' +
              (key === 'period' ? v : key === 'hour' && this.format === '12' ? v : pad(v)) +
              '</div>',
          )
          .join('');
        if (!el.hidden) {
          el.scrollTop = sel * ROW;
          el.setAttribute('aria-activedescendant', 'wheel-' + key + '-' + sel);
        }
      }
      this.opened = true;
    }
    value(read = false) {
      if (read) for (const [key, el] of this.columns) if (!el.hidden) this.readColumn(key, el);
      return fromParts(this.parts, this.format);
    }
    close() {
      this.opened = false;
    }
  }
  window.BlistrTime = Object.freeze({ TimeWheel, ROW, toParts, fromParts });
})();
