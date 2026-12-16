/* GesDoc 4.16: read-only offline view. Decrypts the copy kept on this computer
   with the user's offline code. Nothing is sent anywhere. */
(function () {
    'use strict';
    var KEY = 'gesdoc.offline.snapshot';
    var $ = function (id) {
        return document.getElementById(id);
    };
    var fromB64 = function (s) {
        return Uint8Array.from(atob(s), function (c) {
            return c.charCodeAt(0);
        });
    };
    var tries = 0;

    function el(tag, text, cls) {
        var e = document.createElement(tag);
        if (text !== undefined && text !== null) {
            e.textContent = String(text);
        }
        if (cls) {
            e.className = cls;
        }
        return e;
    }

    function fmtTime(iso, tz) {
        try {
            return new Intl.DateTimeFormat('fr-MA', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: tz,
            }).format(new Date(iso));
        } catch (e) {
            return iso;
        }
    }
    function fmtDay(iso, tz) {
        try {
            return new Intl.DateTimeFormat('fr-MA', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: tz,
            }).format(new Date(iso));
        } catch (e) {
            return iso.slice(0, 10);
        }
    }

    async function decrypt(pin) {
        var raw = localStorage.getItem(KEY);
        if (!raw) {
            throw new Error('none');
        }
        var snap = JSON.parse(raw);
        var base = await crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode(pin),
            'PBKDF2',
            false,
            ['deriveKey'],
        );
        var key = await crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: fromB64(snap.salt),
                iterations: 210000,
                hash: 'SHA-256',
            },
            base,
            { name: 'AES-GCM', length: 256 },
            false,
            ['decrypt'],
        );
        var plain = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: fromB64(snap.iv) },
            key,
            fromB64(snap.data),
        );
        return {
            data: JSON.parse(new TextDecoder().decode(plain)),
            savedAt: snap.savedAt,
        };
    }

    function render(result) {
        var d = result.data;
        var tz = (d.cabinet && d.cabinet.timezone) || 'Africa/Casablanca';
        var patients = {};
        (d.patients || []).forEach(function (p) {
            patients[p.id] = p;
        });
        var root = $('content');
        root.textContent = '';
        root.appendChild(el('h2', d.cabinet ? d.cabinet.name : 'GesDoc'));
        root.appendChild(
            el(
                'p',
                'Copie enregistrée le ' +
                    new Date(result.savedAt).toLocaleString('fr-MA') +
                    ' pour ' +
                    (d.user ? d.user.name : '') +
                    '.',
                'muted',
            ),
        );

        var byDay = {};
        (d.appointments || []).forEach(function (a) {
            var day = fmtDay(a.starts_at, tz);
            (byDay[day] = byDay[day] || []).push(a);
        });
        Object.keys(byDay).forEach(function (day) {
            var card = el('div', null, 'card');
            card.appendChild(el('h3', day));
            var table = el('table');
            var head = el('tr');
            [
                'Heure',
                'Patient',
                'Téléphone',
                'Médecin',
                'Type',
                'Statut',
            ].forEach(function (h) {
                head.appendChild(el('th', h));
            });
            table.appendChild(head);
            byDay[day].forEach(function (a) {
                var p = patients[a.patient_id] || {};
                var tr = el('tr');
                tr.appendChild(el('td', fmtTime(a.starts_at, tz)));
                var name = el('td');
                var b = el('a', p.full_name || '—');
                b.href = '#p' + p.id;
                name.appendChild(b);
                name.appendChild(el('div', p.file_number || '', 'muted'));
                tr.appendChild(name);
                tr.appendChild(el('td', p.phone || '—'));
                tr.appendChild(el('td', a.doctor || ''));
                tr.appendChild(el('td', a.type || ''));
                tr.appendChild(el('td', a.status));
                table.appendChild(tr);
            });
            card.appendChild(table);
            root.appendChild(card);
        });

        (d.patients || []).forEach(function (p) {
            var card = el('div', null, 'card');
            card.id = 'p' + p.id;
            card.appendChild(
                el('h3', p.full_name + ' (' + p.file_number + ')'),
            );
            card.appendChild(
                el(
                    'p',
                    [
                        p.age !== null && p.age !== undefined
                            ? p.age + ' ans'
                            : '',
                        p.phone || '',
                    ]
                        .filter(Boolean)
                        .join(' · '),
                    'muted',
                ),
            );
            if (p.allergies && p.allergies.length) {
                card.appendChild(
                    el('p', 'Allergies : ' + p.allergies.join(', '), 'allergy'),
                );
            }
            if (p.treatments && p.treatments.length) {
                card.appendChild(
                    el(
                        'p',
                        'Traitements en cours : ' + p.treatments.join(', '),
                    ),
                );
            }
            if (p.last_consultation) {
                var c = p.last_consultation;
                card.appendChild(
                    el(
                        'p',
                        'Dernière consultation (' +
                            fmtDay(c.date, tz) +
                            ') : ' +
                            [c.reason, c.diagnosis, c.plan]
                                .filter(Boolean)
                                .join(' · '),
                    ),
                );
            }
            root.appendChild(card);
        });
        $('unlock').hidden = true;
        root.hidden = false;
    }

    async function open() {
        var pin = $('pin').value.trim();
        $('msg').textContent = 'Déchiffrement…';
        try {
            render(await decrypt(pin));
            $('pin').value = '';
        } catch (e) {
            tries++;
            if (e && e.message === 'none') {
                $('msg').textContent =
                    'Aucune copie hors ligne sur ce poste. Activez le mode hors ligne depuis GesDoc quand la connexion revient.';
            } else if (tries >= 5) {
                localStorage.removeItem(KEY);
                $('msg').textContent =
                    "Trop d'essais : la copie a été effacée de ce poste par sécurité.";
            } else {
                $('msg').textContent = 'Code incorrect (' + tries + '/5).';
            }
        }
    }

    $('open').addEventListener('click', open);
    $('pin').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            open();
        }
    });
    window.addEventListener('online', function () {
        $('msg').textContent =
            'La connexion est revenue : vous pouvez retourner sur GesDoc.';
    });
})();
