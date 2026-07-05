/**
 * Chat client.
 *
 * The browserified tyo-mq bundle (served at /tyo-mq-client.js) exposes
 * `window.mq` with the same Factory API used on the server side.
 *
 * Every browser window is its own producer; everyone consumes the `chat`
 * event from ANY producer via a topic-mode subscription. The server is a
 * plain tyo-mq server — there is no chat-specific code on the backend.
 */

'use strict';

(function () {
    var user = '';
    while (!user)
        user = (prompt('Pick a nickname') || '').trim().slice(0, 24);

    var messagesEl = document.getElementById('messages');
    var statusEl = document.getElementById('status');
    var inputEl = document.getElementById('input');
    var sendEl = document.getElementById('send');
    var clientId = user + '-' + Math.random().toString(36).slice(2, 8);

    var factory = new mq.Factory({
        host: location.hostname,
        port: window.MQ_PORT,
        protocol: 'http'
    });

    var producer = null;

    factory.createProducer('chatter-' + clientId).then(function (p) {
        producer = p;
        producer.produce('chat', { type: 'join', user: user });
        setOnline(true);
    });

    factory.createConsumer('chat-view-' + clientId).then(function (consumer) {
        // `chat` here is a topic pattern (no wildcards): it matches the
        // `chat` event from every producer in the realm.
        consumer.subscribe('chat', function (msg) {
            if (msg.type === 'join')
                addSystem(msg.user + ' joined');
            else if (msg.type === 'msg')
                addMessage(msg.user, msg.text, msg.user === user && msg.clientId === clientId);
        }, { mode: 'topic' });
    });

    document.getElementById('composer').addEventListener('submit', function (e) {
        e.preventDefault();
        var text = inputEl.value.trim();
        if (!text || !producer)
            return;
        producer.produce('chat', { type: 'msg', user: user, clientId: clientId, text: text });
        inputEl.value = '';
        inputEl.focus();
    });

    function setOnline(online) {
        statusEl.textContent = online ? 'online as ' + user : 'connecting…';
        statusEl.classList.toggle('online', online);
        inputEl.disabled = sendEl.disabled = !online;
        if (online)
            inputEl.focus();
    }

    function addMessage(who, text, mine) {
        var wrap = el('div', 'msg' + (mine ? ' mine' : ''));
        var meta = el('div', 'meta');
        meta.textContent = who;
        var bubble = el('div', 'bubble');
        bubble.textContent = text;
        wrap.appendChild(meta);
        wrap.appendChild(bubble);
        append(wrap);
    }

    function addSystem(text) {
        var wrap = el('div', 'msg system');
        var bubble = el('div', 'bubble');
        bubble.textContent = text;
        wrap.appendChild(bubble);
        append(wrap);
    }

    function el(tag, className) {
        var node = document.createElement(tag);
        node.className = className;
        return node;
    }

    function append(node) {
        messagesEl.appendChild(node);
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }
})();
