/*
 * custom-select.js
 *
 * Красиві випадаючі списки замість стандартних <select> і підказок <datalist>.
 * Підключення на будь-якій сторінці (один рядок у <head>):
 *     <script src="../static/js/custom-select.js" defer></script>
 *
 * Що робить:
 *  - кожен <select> отримує власний вигляд; справжній <select> лишається в
 *    формі (схований), тому form.engine_type.value, required, reset() і
 *    події change/input працюють як раніше;
 *  - кожен <input list="..."> отримує власні підказки замість браузерних;
 *  - якщо код сторінки змінює список (innerHTML, appendChild, disabled),
 *    вигляд оновлюється сам.
 *
 * Не чіпати конкретний елемент: додайте йому атрибут data-native.
 * Колір і форму можна змінити змінними --cs-accent, --cs-border,
 * --cs-radius, --cs-height на :root у style.css.
 */
(function () {
    'use strict';

    var CSS = `
.cs-wrap { position: relative; width: 100%; }

/* справжній select лишається в DOM, але невидимий */
.cs-wrap select.cs-native {
    position: absolute !important; inset: 0 !important;
    width: 100% !important; height: 100% !important; margin: 0 !important;
    opacity: 0 !important; pointer-events: none !important;
}

.cs-btn {
    width: 100%; min-height: var(--cs-height, 46px);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 11px 14px; margin: 0;
    font: inherit; color: var(--cs-text, #1f2937); text-align: left;
    background: #fff;
    border: 1px solid var(--cs-border, #d9dee6);
    border-radius: var(--cs-radius, 12px);
    cursor: pointer;
    transition: border-color .15s, box-shadow .15s, background .15s;
}
.cs-btn:hover:not(:disabled) { border-color: #b7c0cc; }
.cs-btn:focus-visible, .cs-open .cs-btn {
    outline: none;
    border-color: var(--cs-accent, #2563eb);
    box-shadow: 0 0 0 3px rgba(37, 99, 235, .18);
}
.cs-btn:disabled { background: #f3f4f6; color: #9ca3af; cursor: not-allowed; }
.cs-btn.cs-placeholder .cs-label { color: #8a94a3; }
.cs-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cs-arrow { flex: none; width: 16px; height: 16px; color: #6b7280; transition: transform .15s; }
.cs-open .cs-arrow { transform: rotate(180deg); }

.cs-list {
    position: absolute; left: 0; right: 0; top: calc(100% + 6px); z-index: 1000;
    margin: 0; padding: 6px; list-style: none;
    max-height: 280px; overflow-y: auto;
    background: #fff;
    border: 1px solid var(--cs-border, #d9dee6);
    border-radius: var(--cs-radius, 12px);
    box-shadow: 0 12px 32px rgba(15, 23, 42, .14);
    animation: cs-pop .12s ease-out;
}
.cs-list[hidden] { display: none; }
.cs-up .cs-list { top: auto; bottom: calc(100% + 6px); }
@keyframes cs-pop { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }

.cs-opt {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 10px 12px; border-radius: 8px;
    color: var(--cs-text, #1f2937); cursor: pointer; user-select: none;
}
.cs-opt.cs-active { background: #eff6ff; }
.cs-opt.cs-selected { font-weight: 600; color: var(--cs-accent, #2563eb); }
.cs-opt.cs-selected::after { content: "✓"; font-size: 14px; }
.cs-opt.cs-empty { color: #8a94a3; font-weight: 400; }
.cs-opt.cs-off { opacity: .45; cursor: default; }
`;

    var ARROW = '<svg class="cs-arrow" viewBox="0 0 20 20" aria-hidden="true">' +
                '<path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" ' +
                'stroke-linecap="round" stroke-linejoin="round"/></svg>';

    var openInstance = null;   // який список зараз відкритий (одразу відкритий лише один)

    function injectStyle() {
        if (document.getElementById('cs-style')) return;
        var st = document.createElement('style');
        st.id = 'cs-style';
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    // Відкрити список вгору, якщо внизу не вистачає місця
    function placeList(wrap, anchor, list) {
        var r = anchor.getBoundingClientRect();
        var need = Math.min(list.scrollHeight, 280) + 12;
        var below = window.innerHeight - r.bottom;
        wrap.classList.toggle('cs-up', below < need && r.top > below);
    }

    // Прокрутити сам список (не сторінку), щоб активний пункт було видно
    function scrollToItem(list, item) {
        if (!item) return;
        var top = item.offsetTop;
        var bottom = top + item.offsetHeight;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    }

    document.addEventListener('mousedown', function (e) {
        if (openInstance && !openInstance.wrap.contains(e.target)) openInstance.close();
    });
    window.addEventListener('resize', function () { if (openInstance) openInstance.close(); });

    /* ================= <select> ================= */

    function enhanceSelect(select) {
        if (select.dataset.csReady || select.multiple || select.size > 1 ||
            select.hasAttribute('data-native')) return;
        select.dataset.csReady = '1';

        var wrap = document.createElement('div');
        wrap.className = 'cs-wrap';
        select.parentNode.insertBefore(wrap, select);
        wrap.appendChild(select);
        select.classList.add('cs-native');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cs-btn';
        btn.setAttribute('aria-haspopup', 'listbox');
        btn.setAttribute('aria-expanded', 'false');
        var label = document.createElement('span');
        label.className = 'cs-label';
        btn.appendChild(label);
        btn.insertAdjacentHTML('beforeend', ARROW);

        var list = document.createElement('ul');
        list.className = 'cs-list';
        list.setAttribute('role', 'listbox');
        list.hidden = true;

        wrap.appendChild(btn);
        wrap.appendChild(list);

        var active = -1;       // який пункт підсвічений
        var typed = '';        // літери, які користувач набирає на клавіатурі
        var typedTimer = null;
        var api = { wrap: wrap, close: close };

        // Перебудувати пункти зі справжніх <option>
        function build() {
            list.innerHTML = '';
            Array.prototype.forEach.call(select.options, function (opt, i) {
                var li = document.createElement('li');
                li.className = 'cs-opt' + (opt.value === '' ? ' cs-empty' : '') + (opt.disabled ? ' cs-off' : '');
                li.setAttribute('role', 'option');
                li.dataset.index = i;
                li.textContent = opt.textContent;
                list.appendChild(li);
            });
            active = -1;
            sync();
            if (!list.hidden) setActive(select.selectedIndex);
        }

        // Показати поточне значення і стан disabled
        function sync() {
            var opt = select.options[select.selectedIndex];
            label.textContent = opt ? opt.textContent : '';
            btn.classList.toggle('cs-placeholder', !opt || opt.value === '');
            btn.disabled = select.disabled;
            wrap.classList.toggle('cs-disabled', select.disabled);
            Array.prototype.forEach.call(list.children, function (li, i) {
                var on = i === select.selectedIndex;
                li.classList.toggle('cs-selected', on);
                li.setAttribute('aria-selected', on ? 'true' : 'false');
            });
            if (select.disabled && !list.hidden) close();
        }

        function setActive(i) {
            var items = list.children;
            if (active >= 0 && items[active]) items[active].classList.remove('cs-active');
            active = i;
            if (i >= 0 && items[i]) {
                items[i].classList.add('cs-active');
                scrollToItem(list, items[i]);
            }
        }

        function open() {
            if (select.disabled || !list.hidden) return;
            if (openInstance && openInstance !== api) openInstance.close();
            list.hidden = false;
            wrap.classList.add('cs-open');
            btn.setAttribute('aria-expanded', 'true');
            placeList(wrap, btn, list);
            setActive(select.selectedIndex >= 0 ? select.selectedIndex : 0);
            openInstance = api;
        }

        function close() {
            if (list.hidden) return;
            list.hidden = true;
            wrap.classList.remove('cs-open', 'cs-up');
            btn.setAttribute('aria-expanded', 'false');
            setActive(-1);
            if (openInstance === api) openInstance = null;
        }

        function choose(i) {
            var opt = select.options[i];
            if (!opt || opt.disabled) return;
            var changed = select.selectedIndex !== i;
            select.selectedIndex = i;
            sync();
            close();
            btn.focus();
            if (changed) {   // код сторінки слухає ці події на справжньому select
                select.dispatchEvent(new Event('input', { bubbles: true }));
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        function move(dir) {
            var i = active;
            var n = select.options.length;
            for (var step = 0; step < n; step++) {
                i += dir;
                if (i < 0 || i >= n) return;
                if (!select.options[i].disabled) { setActive(i); return; }
            }
        }

        function typeahead(ch) {
            typed += ch.toLowerCase();
            clearTimeout(typedTimer);
            typedTimer = setTimeout(function () { typed = ''; }, 700);
            for (var k = 0; k < select.options.length; k++) {
                var o = select.options[k];
                if (!o.disabled && o.value !== '' &&
                    o.textContent.trim().toLowerCase().indexOf(typed) === 0) {
                    open();
                    setActive(k);
                    return;
                }
            }
        }

        btn.addEventListener('click', function () { if (list.hidden) open(); else close(); });
        list.addEventListener('mousedown', function (e) { e.preventDefault(); });   // не втрачати фокус кнопки
        list.addEventListener('click', function (e) {
            var li = e.target.closest('.cs-opt');
            if (li) choose(Number(li.dataset.index));
        });
        list.addEventListener('mousemove', function (e) {
            var li = e.target.closest('.cs-opt');
            if (li && !li.classList.contains('cs-off')) {
                var i = Number(li.dataset.index);
                if (i !== active) setActive(i);
            }
        });

        btn.addEventListener('keydown', function (e) {
            var k = e.key;
            if (k === 'ArrowDown' || k === 'ArrowUp') {
                e.preventDefault();
                if (list.hidden) open(); else move(k === 'ArrowDown' ? 1 : -1);
            } else if (k === 'Home' || k === 'End') {
                if (!list.hidden) { e.preventDefault(); setActive(k === 'Home' ? 0 : select.options.length - 1); }
            } else if (k === 'Enter' || (k === ' ' && !typed)) {
                e.preventDefault();
                if (list.hidden) open();
                else if (active >= 0) choose(active);
                else close();
            } else if (k === 'Escape') {
                if (!list.hidden) { e.preventDefault(); close(); }
            } else if (k === 'Tab') {
                close();
            } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                typeahead(k);
            }
        });

        // Якщо код сторінки міняє option або disabled, оновлюємо вигляд
        new MutationObserver(function (muts) {
            var structural = muts.some(function (m) { return m.type !== 'attributes'; });
            if (structural) build(); else sync();
        }).observe(select, { childList: true, subtree: true, characterData: true,
                             attributes: true, attributeFilter: ['disabled'] });

        // select.value = ... у коді сторінки не створює подій, тому перехоплюємо
        var valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
        Object.defineProperty(select, 'value', {
            configurable: true,
            get: function () { return valueDesc.get.call(select); },
            set: function (v) { valueDesc.set.call(select, v); sync(); }
        });

        // form.reset() теж не створює подій
        if (select.form) {
            select.form.addEventListener('reset', function () { setTimeout(sync, 0); });
        }

        build();
    }

    /* ============ <input list="..."> + <datalist> ============ */

    function enhanceInput(input) {
        if (input.dataset.csReady || input.hasAttribute('data-native')) return;
        var listId = input.getAttribute('list');
        var dl = listId && document.getElementById(listId);
        if (!dl) return;
        input.dataset.csReady = '1';
        input.removeAttribute('list');            // вимикаємо вбудоване меню браузера
        input.setAttribute('autocomplete', 'off');

        var wrap = document.createElement('div');
        wrap.className = 'cs-wrap';
        input.parentNode.insertBefore(wrap, input);
        wrap.appendChild(input);

        var list = document.createElement('ul');
        list.className = 'cs-list';
        list.setAttribute('role', 'listbox');
        list.hidden = true;
        wrap.appendChild(list);

        var active = -1;
        var filterText = '';
        var choosing = false;     // щоб власна подія input не відкрила список знову
        var api = { wrap: wrap, close: close };

        // Пункти беремо з datalist у момент відкриття (його можуть наповнювати пізніше)
        function render() {
            var q = filterText.trim().toLowerCase();
            var current = input.value.trim().toLowerCase();
            list.innerHTML = '';
            var count = 0;
            Array.prototype.forEach.call(dl.options, function (o) {
                var v = o.value || o.textContent;
                if (q && v.toLowerCase().indexOf(q) === -1) return;
                var li = document.createElement('li');
                li.className = 'cs-opt' + (v.toLowerCase() === current ? ' cs-selected' : '');
                li.setAttribute('role', 'option');
                li.dataset.index = count;
                li.textContent = v;
                list.appendChild(li);
                count++;
            });
            active = -1;
            return count;
        }

        function setActive(i) {
            var items = list.children;
            if (active >= 0 && items[active]) items[active].classList.remove('cs-active');
            active = i;
            if (i >= 0 && items[i]) {
                items[i].classList.add('cs-active');
                scrollToItem(list, items[i]);
            }
        }

        function open() {
            if (render() === 0) { close(); return; }
            if (openInstance && openInstance !== api) openInstance.close();
            list.hidden = false;
            wrap.classList.add('cs-open');
            placeList(wrap, input, list);
            openInstance = api;
        }

        function close() {
            if (list.hidden) return;
            list.hidden = true;
            wrap.classList.remove('cs-open', 'cs-up');
            active = -1;
            if (openInstance === api) openInstance = null;
        }

        function choose(i) {
            var li = list.children[i];
            if (!li) return;
            choosing = true;
            input.value = li.textContent;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            choosing = false;
            close();
        }

        input.addEventListener('focus', function () { filterText = ''; open(); });
        input.addEventListener('click', function () { if (list.hidden) { filterText = ''; open(); } });
        input.addEventListener('input', function () {
            if (choosing) return;
            filterText = input.value;
            open();
        });
        input.addEventListener('blur', close);

        list.addEventListener('mousedown', function (e) { e.preventDefault(); });   // не втрачати фокус поля
        list.addEventListener('click', function (e) {
            var li = e.target.closest('.cs-opt');
            if (li) choose(Number(li.dataset.index));
        });
        list.addEventListener('mousemove', function (e) {
            var li = e.target.closest('.cs-opt');
            if (li) {
                var i = Number(li.dataset.index);
                if (i !== active) setActive(i);
            }
        });

        input.addEventListener('keydown', function (e) {
            var k = e.key;
            if (k === 'ArrowDown' || k === 'ArrowUp') {
                e.preventDefault();
                if (list.hidden) { filterText = ''; open(); return; }
                var n = list.children.length;
                var next = active + (k === 'ArrowDown' ? 1 : -1);
                if (next >= 0 && next < n) setActive(next);
            } else if (k === 'Enter') {
                if (!list.hidden && active >= 0) { e.preventDefault(); choose(active); }
            } else if (k === 'Escape') {
                if (!list.hidden) { e.preventDefault(); close(); }
            } else if (k === 'Tab') {
                close();
            }
        });
    }

    /* ================= запуск ================= */

    function enhanceAll(root) {
        Array.prototype.forEach.call(root.querySelectorAll('select'), enhanceSelect);
        Array.prototype.forEach.call(root.querySelectorAll('input[list]'), enhanceInput);
    }

    function start() {
        injectStyle();
        enhanceAll(document);
        // Елементи, які сторінка додасть пізніше (динамічні форми)
        new MutationObserver(function (muts) {
            muts.forEach(function (m) {
                Array.prototype.forEach.call(m.addedNodes, function (node) {
                    if (node.nodeType !== 1) return;
                    if (node.matches('select')) enhanceSelect(node);
                    else if (node.matches('input[list]')) enhanceInput(node);
                    else if (node.querySelectorAll) enhanceAll(node);
                });
            });
        }).observe(document.body, { childList: true, subtree: true });
    }

    window.enhanceSelects = enhanceAll;   // можна викликати вручну: enhanceSelects(контейнер)

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
