/**
 * The dashboard is one tyo-mq consumer with one wildcard subscription:
 * every order status change in every region arrives through `orders/#`.
 */

'use strict';

(function () {
    var STAGES = ['placed', 'packed', 'shipped', 'delivered'];
    var STAGE_COLOR = {
        placed: 'var(--stage-placed)',
        packed: 'var(--stage-packed)',
        shipped: 'var(--stage-shipped)',
        delivered: 'var(--stage-delivered)'
    };

    var counts = { placed: 0, packed: 0, shipped: 0, delivered: 0 };
    var orders = {};  // orderId -> { region, items, status, at }

    // ── build the static skeleton ────────────────────────────────────────────
    var tilesEl = document.getElementById('tiles');
    var boardEl = document.getElementById('board');
    var feedEl = document.getElementById('feed');
    var statusEl = document.getElementById('status');

    var tileValueEls = {};
    ['in flight'].concat(STAGES).forEach(function (name) {
        var tile = el('div', 'tile');
        var label = el('div', 'label');
        if (STAGE_COLOR[name]) {
            var dot = el('span', 'dot');
            dot.style.background = STAGE_COLOR[name];
            label.appendChild(dot);
        }
        label.appendChild(document.createTextNode(STAGE_COLOR[name] ? name + ' · today' : name));
        var value = el('div', 'value');
        value.textContent = '0';
        tile.appendChild(label);
        tile.appendChild(value);
        tilesEl.appendChild(tile);
        tileValueEls[name] = value;
    });

    var colEls = {}, colCountEls = {};
    STAGES.forEach(function (stage) {
        var col = el('div', 'col');
        var h = el('h2', '');
        var dot = el('span', 'dot');
        dot.style.background = STAGE_COLOR[stage];
        var count = el('span', 'count');
        count.textContent = '0';
        h.appendChild(dot);
        h.appendChild(document.createTextNode(stage));
        h.appendChild(count);
        col.appendChild(h);
        boardEl.appendChild(col);
        colEls[stage] = col;
        colCountEls[stage] = count;
    });

    // ── the messaging part ───────────────────────────────────────────────────
    var factory = new mq.Factory({
        host: location.hostname,
        port: window.MQ_PORT,
        protocol: 'http'
    });

    factory.createConsumer('ops-dashboard-' + Math.random().toString(36).slice(2, 8))
        .then(function (consumer) {
            consumer.subscribe('orders/#', onOrderEvent, { mode: 'topic' });
            statusEl.textContent = 'live';
            statusEl.classList.add('online');
        });

    function onOrderEvent(evt, from, ack, raw) {
        counts[evt.status]++;
        moveCard(evt);
        addFeedItem(evt, raw.event);
        renderCounts();
    }

    // ── rendering ────────────────────────────────────────────────────────────
    function renderCounts() {
        STAGES.forEach(function (stage) {
            tileValueEls[stage].textContent = counts[stage];
        });
        var inFlight = Object.keys(orders).filter(function (id) {
            return orders[id].status !== 'delivered';
        }).length;
        tileValueEls['in flight'].textContent = inFlight;
    }

    function moveCard(evt) {
        var existing = document.getElementById('card-' + evt.orderId);
        if (existing)
            existing.remove();

        orders[evt.orderId] = evt;
        var card = el('div', 'card');
        card.id = 'card-' + evt.orderId;
        card.style.setProperty('--stage-c', STAGE_COLOR[evt.status]);
        var id = el('div', 'id');
        id.textContent = evt.orderId;
        var meta = el('div', 'meta');
        meta.textContent = evt.region.toUpperCase() + ' · ' + evt.items + ' item' + (evt.items === 1 ? '' : 's');
        card.appendChild(id);
        card.appendChild(meta);
        colEls[evt.status].appendChild(card);
        renderColumnCounts();

        if (evt.status === 'delivered') {
            setTimeout(function () { card.classList.add('leaving'); }, 4000);
            setTimeout(function () {
                card.remove();
                delete orders[evt.orderId];
                renderColumnCounts();
                renderCounts();
            }, 4700);
        }
    }

    function renderColumnCounts() {
        STAGES.forEach(function (stage) {
            colCountEls[stage].textContent = colEls[stage].querySelectorAll('.card').length;
        });
    }

    function addFeedItem(evt, topic) {
        var li = el('li', '');
        var dot = el('span', 'dot');
        dot.style.background = STAGE_COLOR[evt.status];
        var text = el('span', 'topic');
        text.textContent = topic + ' → ' + evt.status;
        li.appendChild(dot);
        li.appendChild(text);
        feedEl.insertBefore(li, feedEl.firstChild);
        while (feedEl.children.length > 9)
            feedEl.removeChild(feedEl.lastChild);
    }

    function el(tag, className) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        return node;
    }
})();
