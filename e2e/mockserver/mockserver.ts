// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2018 Runbox Solutions AS (runbox.com).
//
// This file is part of Runbox 7.
//
// Runbox 7 is free software: You can redistribute it and/or modify it
// under the terms of the GNU General Public License as published by the
// Free Software Foundation, either version 3 of the License, or (at your
// option) any later version.
//
// Runbox 7 is distributed in the hope that it will be useful, but
// WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import { createServer, Server } from 'http';
import { createWriteStream } from 'fs';
import { mail_message_obj } from './emailresponse';

const logger = createWriteStream('mockserver.log');
function log(line) {
    logger.write(line + '\n');
}

export class MockServer {

    server: Server;

    loggedIn = true;
    challenge2fa = false;
    port = 15000;

    calendars = [
        { id: 'mock cal', displayname: 'Mock Calendar', syncToken: '' as string },
    ];

    events = [];

    accountTimezone = 'Europe/Oslo';

    folders = [
        {
            'old': 296,
            'name': 'Drafts',
            'priority': '0',
            'id': '5',
            'parent': null,
            'new': 0,
            'total': 296,
            'folder': 'Drafts',
            'msg_new': 0,
            'msg_total': 296,
            'size': '11389678',
            'msg_size': '11389678',
            'subfolders': [],
            'type': 'drafts'
        },
        {
            'old': 296,
            'name': 'Inbox',
            'priority': '0',
            'id': '1',
            'parent': null,
            'new': 0,
            'total': 296,
            'folder': 'Inbox',
            'msg_new': 0,
            'msg_total': 296,
            'size': '11389678',
            'msg_size': '11389678',
            'subfolders': [],
            'type': 'inbox'
        },
        {
            'old': 296,
            'name': 'Spam',
            'priority': '0',
            'id': '2',
            'parent': null,
            'new': 0,
            'total': 296,
            'folder': 'Spam',
            'msg_new': 0,
            'msg_total': 296,
            'size': '11389678',
            'msg_size': '11389678',
            'subfolders': [],
            'type': 'spam'
        },
        {
            'old': 296,
            'name': 'Trash',
            'priority': '0',
            'id': '2',
            'parent': null,
            'new': 0,
            'total': 296,
            'folder': 'Trash',
            'msg_new': 0,
            'msg_total': 296,
            'size': '11389678',
            'msg_size': '11389678',
            'subfolders': [],
            'type': 'trash'
        },
	{
	    'id': '2',
	    'total': 1,
	    'size': '344',
	    'name': 'Templates',
	    'new': 0,
	    'folder': 'Templates',
	    'type': 'templates',
	    'old': 296,
	    'msg_total': 1,
	    'priority': '4',
	    'subfolders': [],
	    'msg_new': 0,
	    'msg_size': '344',
	    'parent': null
	},
    ];

    vtimezone_oslo =
`BEGIN:VCALENDAR
PRODID:-//citadel.org//NONSGML Citadel calendar//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:/citadel.org/20210210_1/Europe/Oslo
LAST-MODIFIED:20210210T123706Z
X-LIC-LOCATION:Europe/Oslo
X-PROLEPTIC-TZNAME:LMT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0043
TZOFFSETTO:+0100
DTSTART:18950101T000000
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:CEST
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19160522T010000
RDATE:19400810T230000
RDATE:19430329T020000
RDATE:19440403T020000
RDATE:19450402T020000
RDATE:19650425T020000
RDATE:19800406T020000
END:DAYLIGHT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19160930T000000
RDATE:19421102T030000
RDATE:19431004T030000
RDATE:19441002T030000
RDATE:19451001T030000
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:CEST
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19590315T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=3SU;UNTIL=19640315T010000Z
END:DAYLIGHT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19590920T030000
RRULE:FREQ=YEARLY;BYMONTH=9;BYDAY=3SU;UNTIL=19650919T010000Z
END:STANDARD
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0100
TZOFFSETTO:+0100
DTSTART:19800101T000000
END:STANDARD
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19800928T030000
RRULE:FREQ=YEARLY;BYMONTH=9;BYDAY=-1SU;UNTIL=19950924T010000Z
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:CEST
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19810329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZNAME:CET
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19961027T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE
END:VCALENDAR
`;

    vtimezone_london =
`BEGIN:VCALENDAR
PRODID:-//citadel.org//NONSGML Citadel calendar//EN
VERSION:2.0
BEGIN:VTIMEZONE
TZID:Europe/London
BEGIN:STANDARD
TZNAME:GMT
TZOFFSETFROM:+0100
TZOFFSETTO:+0000
DTSTART:19701025T020000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
BEGIN:DAYLIGHT
TZNAME:BST
TZOFFSETFROM:+0000
TZOFFSETTO:+0100
DTSTART:19700329T010000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
END:VTIMEZONE
END:VCALENDAR
`;

    public start() {
        log('Starting mock server');
        this.server = createServer((request, response) => {
            const e2eFixture = request.url.match(/\/rest\/e2e\/(\w+)/);
            if (e2eFixture) {
                log(e2eFixture[1]);
                const command = e2eFixture[1];
                if (command === 'logout') {
                    log('ms pre: logout');
                    this.loggedIn = false;
                    log('ms post: logout');
                }
                if (command === 'require2fa') {
                    this.challenge2fa = true;
                }
                if (command === 'disable2fa') {
                    this.challenge2fa = false;
                }
                if (command === 'setTimezone_Europe_Oslo') {
                    this.accountTimezone = 'Europe/Oslo';
                } else if (command === 'setTimezone_Europe_London') {
                    this.accountTimezone = 'Europe/London';
                } else if (command === 'setTimezone_America_New_York') {
                    this.accountTimezone = '/citadel.org/20210210_1/America/New_York';
                } else if (command === 'resetTimezone') {
                    this.accountTimezone = 'Europe/Oslo';
                }
                if (command === 'resetCalendarEvents') {
                    this.events = [];
                }
                response.end();
                return;
            }

            if (!this.loggedIn && request.url !== '/ajax_mfa_authenticate') {
                response.end(JSON.stringify({ 'status': 'error', 'errors': ['Please login to continue'] }));
                return;
            }
            log(request.method + ' ' + request.url);
            let requesturl = request.url;
            if (requesturl.indexOf('/rest/v1/list/deleted_messages') === 0) {
                requesturl = '/rest/v1/list/deleted_messages';
            }
            if (requesturl.indexOf('/mail/download_xapian_index') === 0) {
                if (requesturl.indexOf('folder=Trash') > -1) {
                    requesturl = '/mail/download_xapian_index?trash';
                } else if (requesturl.indexOf('folder=Inbox') > -1) {
                    requesturl = '/mail/download_xapian_index?inbox';
                } else {
                    requesturl = '/mail/download_xapian_index';
                }

            }

            const bulkemailendpiont = requesturl.match(/\/rest\/v1\/email\/download\/([0-9,]+)/);
            if (bulkemailendpiont) {
                const ids = bulkemailendpiont[1].split(',').map(id => parseInt(id, 10));

                const messages = {};
                for (const id of ids) {
                    messages[id] = { json: this.getMessage(id).result };
                }

                response.end(JSON.stringify({
                    'status': 'success',
                    'result': messages,
                }));
                return;
            }

            if (requesturl === '/ajax/upload_attachment') {
                this.handleUploadAttachment(request, response);
                return;
            }
            if (requesturl.indexOf('/rest/v1/files/') === 0) {
                this.handleFilesEndpoint(request, response, requesturl);
                return;
            }
            const attachmentendpoint = requesturl.match(/\/rest\/v1\/email\/([0-9]+)\/attachment\/([0-9]+)/);
            if (attachmentendpoint) {
                response.setHeader('Content-Type', 'text/plain');
                response.end(this.attachmentContents());
                return;
            }
            const emailendpoint = requesturl.match(/\/rest\/v1\/email\/([0-9]+)/);
            if (emailendpoint) {
                const mailid = parseInt(emailendpoint[1], 10);
                const message_obj = this.getMessage(mailid);

                if (requesturl.endsWith('/html')) {
                    response.end(message_obj.result.text.html);
                } else {
                    response.end(JSON.stringify(message_obj));
                }
                return;
            }
            if (requesturl.startsWith('/rest/v1/account_product/receipt')) {
                // not strictly necessary, was failing with just the regex
                const receiptendpoint = requesturl.match(/receipt\/([0-9]+)/);
                if (receiptendpoint) {
                    response.setHeader('Content-Type', 'application/json');
                    response.end(JSON.stringify(this.receipt()));
                    return;
                }
            }
            if (requesturl.startsWith('/rest/v1/contacts/sync')) {
                response.end(JSON.stringify(
                    {
                        status: 'success',
                        result: {
                            newToken: `e2e-${new Date()}`,
                            added: this.contacts(),
                            removed: [],
                            to_migrate: 0,
                        }
                    }
                ));
                return;
            }
            switch (requesturl) {
                case '/ajax_mfa_authenticate':
                    setTimeout(() => {
                        if (this.challenge2fa) {
                            log('2fa challenge');
                            response.end(JSON.stringify(this.auth_challenge_2fa()));
                            this.challenge2fa = false;
                            return;
                        } else {
                            this.loggedIn = true;
                            log('authenticate');
                            response.end(JSON.stringify(
                                    {
                                        'message': 'Success',
                                        'code': 200
                                    }
                            ));
                            return;
                        }
                        }, 1000);
                    break;
                case '/rest/v1/aliases/limits':
                    response.end(JSON.stringify({ 'total': 10, 'current': 4}));
                    break;
                case '/rest/v1/profiles':
                    response.end(JSON.stringify(this.profiles_verified()));
                    break;
                case '/rest/v1/profiles/verified':
                    response.end(JSON.stringify(this.profiles_verified()));
                    break;
                case '/rest/v1/account_product/available':
                    response.end(JSON.stringify(this.availableProducts()));
                    break;
                case '/rest/v1/account_product/upgrades':
                    response.end(JSON.stringify(this.upgradeProducts()));
                    break;
                case '/rest/v1/account_product/active':
                    response.end(JSON.stringify(this.activeProducts()));
                    break;
                case '/rest/v1/account_product/product_domain/1234':
                    response.end(JSON.stringify(this.productDomain1234()));
                    break;
                case '/rest/v1/account_product/cart':
                    response.end(JSON.stringify(this.availableProducts()));
                    break;
                case '/rest/v1/account_product/order':
                    response.end(JSON.stringify(this.order()));
                    break;
                case '/rest/v1/account_product/stripe/pubkey':
                    response.end(JSON.stringify({'status':'success', 'result': { 'key': 'thestripekey' } }));
                    break;
                case '/rest/v1/account_product/payment_methods':
                    response.end(JSON.stringify(this.payment_methods()));
                    break;
                case '/rest/v1/account_product/payment_methods':
                    response.end(JSON.stringify({
                        status: 'success',
                        result: {
                            client_secret: 'seti_test_secret_e2e'
                        }
                    }));
                    break;
                case '/ajax/ajax_mfa_list_sessions':
                    response.end(JSON.stringify({
                        status: 'success',
                        sessions: [
                            {
                                id: 'session1',
                                ip_address: '192.168.1.1',
                                user_agent: 'Chrome',
                                created_at: '2024-01-15T10:00:00',
                                last_seen: '2024-01-15T12:00:00',
                                is_current: true
                            }
                        ]
                    }));
                    break;
                case '/rest/v1/account/usage':
                    response.end(JSON.stringify(this.usageDetails()));
                    break;
                case '/rest/v1/calendar/calendars':
                    response.end(JSON.stringify(this.getCalendars()));
                    break;
                case '/rest/v1/calendar/events':
                case '/rest/v1/calendar/events_raw':
                    this.handleEvents(request, response);
                    break;
                case '/rest/v1/email_folder/create':
                    this.createFolder(request, response);
                    break;
                case '/rest/v1/email_folder/list':
                    response.end(JSON.stringify(this.emailFoldersListResponse()));
                    break;
                case '/mail/download_xapian_index':
                    response.end(this.templatescontents());
                    break;
                case '/mail/download_xapian_index?inbox':
                    response.end(this.inboxcontents());
                    break;
                case '/mail/download_xapian_index?trash':
                    response.end(this.trashcontents());
                    break;
                case '/rest/v1/me':
                    response.end(JSON.stringify(this.me()));
                    break;
                case '/rest/v1/list/deleted_messages':
                    response.end(JSON.stringify({ 'message_ids': [], 'status': 'success' }));
                    break;
                case '/rest/v1/webpush/vapidkeys':
                    response.end(JSON.stringify(
                        {
                            'x': 'ywE13fvDmsUTdm-S7jhXLriUTUgcoq9dPBDgYPK4Nr4',
                            'crv': 'P-256', 'kty': 'EC',
                            'd': 'tLCE5wPUvfJuoDdii82wqcV0tW9xUSoKhi2zGl105cw', 'y': 'n42TE5ayD8JT-Opy9R-JEqiY-10MnPUEwf9uokGTFcs'
                        }
                    ));
                    break;
                case '/rest/v1/webmail/preferences':
                    response.end(JSON.stringify({
                        'Global': {'version': 1, 'entries': {} },
                        'Desktop': {'version': 1, 'entries': {} },
                        'Mobile': {'version': 1, 'entries': {} }
                    }));
                    break;
                case '/rest/v1/webmail/saved_searches':
                    response.end(JSON.stringify({
                        'version': 1, 'entries': []
                    }));
                    break;
                case '/rest/v1/account_product/stripe/setup':
                    if (request.method === 'POST') {
                        response.end(JSON.stringify({
                            'status': 'success',
                            'client_secret': 'seti_test_secret_e2e'
                        }));
                    }
                    break;
                case '/rest/v1/account_product/stripe/customer_session':
                    if (request.method === 'POST') {
                        response.end(JSON.stringify({
                            'status': 'success',
                            'customer_session_client_secret': 'css_test_secret_e2e'
                        }));
                    }
                    break;
                case '/rest/v1/account/details':
                    if (request.method === 'GET') {
                        response.end(JSON.stringify({
                            'status': 'success',
                            'result': {
                                'first_name': 'Test',
                                'last_name': 'User',
                                'email_alternative': 'test@example.com',
                                'country': 'NO',
                                'timezone': this.accountTimezone,
                                'phone_number': '',
                                'company': '',
                                'email_alternative_status': 0
                            }
                        }));
                    }
                    break;
                case '/rest/v1/account/sessions':
                    const now = Math.floor(Date.now() / 1000);
                    response.end(JSON.stringify({
                        'status': 'success',
                        'result': {
                            'sessions': [
                                {
                                    'id': 'e2e_session_1',
                                    'ip': '192.168.1.1',
                                    'user_agent': 'Cypress Test',
                                    'last_active': now,
                                    'created': now - 3600
                                }
                            ]
                        }
                    }));
                    break;
                case '/_ics/Europe/Oslo.ics':
                    response.end(this.vtimezone_oslo);
                    break;
                case '/_ics/Europe/London.ics':
                    response.end(this.vtimezone_london);
                    break;
                default: {
                    // ICS import: PUT /rest/v1/calendar/ics/{calendar_id}
                    const icsMatch = request.url.match(/\/rest\/v1\/calendar\/ics\/(.+)/);
                    if (request.method === 'PUT' && icsMatch) {
                        let body = '';
                        request.on('readable', () => {
                            body += request.read() || '';
                        });
                        request.on('end', () => {
                            this.events.push({
                                id: 'mock cal/ics-' + Date.now(),
                                ical: body,
                                calendar: icsMatch[1],
                            });
                            this.bumpSyncToken();
                            response.end(JSON.stringify({ 'status': 'success' }));
                        });
                    } else if (request.url.indexOf('/rest') === 0) {
                        response.end(JSON.stringify({ status: 'success' }));
                    } else {
                        response.end('');
                    }
                    break;
                }
            }
        });
        this.server.listen(this.port);
    }

    trashcontents() {
        const trashlines = [];
        for (let msg_id = 1; msg_id < 100; msg_id++) {
            trashlines.push(`${msg_id}	1548071422	1547830043	Trash	1	0	0	"Test" <test@runbox.com>	` +
                'Test2<test2@lalala.no>	Re: nonsense	709	n	 ');
        }
        return trashlines.join('\n');
    }

    templatescontents() {
        const lines = [];
        for (let msg_id = 1000; msg_id < 10000; msg_id++) {
            lines.push(`${msg_id}	1548071429	1547830043	Templates	1	0	0	"Template" <template@runbox.com>	` +
                'Template2<template@example.org>	TEMPLATE	709	n	 ');
        }
        return lines.join('\n');
    }

    inboxcontents() {
        const inboxlines = [];
        for (let msg_id = 1; msg_id < 10; msg_id++) {
            inboxlines.push(`${msg_id}	1548071422	1547830043	Inbox	1	0	0	"Test" <test@runbox.com>	` +
                'Test2<test2@lalala.no>	Re: hello	709	n	 ');
        }
        // id=11: email with no "To"
        inboxlines.push('11	1548071422	1547830043	Inbox	1	0	0	"Test" <test@runbox.com>	' +
                'Test2<test2@lalala.no>	No \'To\', just \'CC\'	709	n	 ');

        // id=12: email with capitalized "To" email
        inboxlines.push('12	1548071423	1547830044	Inbox	1	0	0	"Test" <test@runbox.com>	' +
                'Test2<test2@lalala.no>	Default from fix test	709	n	 ');

        // id=13: email with no "To" or Subject
        inboxlines.push('13	1548071424	1547830045	Inbox	1	0	0	"Test" <test@runbox.com>	' +
                'Test2<test2@lalala.no>		709	n	 ');

        // id=14: broken email
        inboxlines.push('14	1548071425	1547830046	Inbox	1	0	0	"Test" <test@runbox.com>	' +
                'Test2<test2@lalala.no>	Default from fix test	709	n	 ');

        // id=15: email with a mock attachment (save-to-Files e2e)
        inboxlines.push('15	1548071426	1547830047	Inbox	1	0	0	"Test" <test@runbox.com>	' +
                'Test2<test2@lalala.no>	Attachment test	709	n	 ');

        return inboxlines.join('\n');
    }

    me() {
        return {
            'status': 'success',
            'result':
            {
                'user_address': 'test@runbox.com',
                'email_alternative': 'test@example.com',
                'last_name': 'Lastname',
                'first_name': 'Firstname',
                'username': 'test',
                'subscription': 1006,
                'quotas': {
                    'disk_used': 527572608, 'quota_file_size': 10, 'quota': 104857600,
                    'quota_mail_size': null
                },
                'company': null, 'is_overwrite_subaccount_ip_rules': 0,
                'currency': 'EUR',
                'user_created': null, 'timezone': this.accountTimezone, 'uid': 221,
                'sub_accounts': ['test%subaccount.com'], 'password_strength': 5,
                'gender': null, 'has_sub_accounts': 1, 'need2pay': 'n',
                'paid': 'n', 'country': null
            }
        };
    }

    activeProducts() {
        return {
            'status': 'success',
            'result': [
                {
                    'apid':         1234,
                    'subtype':      'domain',
                    'type':         'addon',
                    'active_from':  '2019-11-11T10:31:26',
                    'active_until': '2029-11-11T10:31:26',
                    'name':         'register .INC 10 year(s)',
                    'pid':          3456,
                    'active':       true,
                    'quantity':     1,
                    'quotas': {
                        'VirtualDomain': {
                            'type': 'upgrade',
                            'quota': 1
                        }
                    }
                }
            ],
        };
    }

    productDomain1234() {
        return {
            'status': 'success',
            'result': 'monsters.inc',
        };
    }

    availableProducts() {
        return {
            'status': 'success',
            'result': {
                'products': [
                    {
                        'name':        'Runbox Test',
                        'type':        'subscription',
                        'subtype':     'test',
                        'price':       '13.37',
                        'currency':    'EUR',
                        'pid':         '1006',
                        'description': 'Test subscription including some stuff',
                        'quotas': {
                            'Alias': {
                                'quota': 100,
                                'type': 'fixed'
                            },
                            'File': {
                                'type': 'fixed',
                                'quota': 2147483648
                            },
                            'Traffic': {
                                'quota': 10737418240,
                                'type': 'fixed'
                            },
                            'VirtualDomain': {
                                'quota': 10,
                                'type': 'fixed'
                            },
                            'Disk': {
                                'type': 'fixed',
                                'quota': 26843545600
                            },
                            'Msg': {
                                'quota': 5000,
                                'type': 'fixed'
                            },
                            'Sent': {
                                'type': 'fixed',
                                'quota': 500
                            }
                        },
                    },
                    {
                        'name':        'Runbox Test 3-year',
                        'type':        'subscription',
                        'subtype':     'test',
                        'price':       '13.37',
                        'currency':    'EUR',
                        'pid':         '10006',
                        'description': 'Test subscription including some stuff',
                        'quotas': {
                            'Alias': {
                                'quota': 100,
                                'type': 'fixed'
                            },
                            'File': {
                                'type': 'fixed',
                                'quota': 2147483648
                            },
                            'Traffic': {
                                'quota': 10737418240,
                                'type': 'fixed'
                            },
                            'VirtualDomain': {
                                'quota': 10,
                                'type': 'fixed'
                            },
                            'Disk': {
                                'type': 'fixed',
                                'quota': 26843545600
                            },
                            'Msg': {
                                'quota': 5000,
                                'type': 'fixed'
                            },
                            'Sent': {
                                'type': 'fixed',
                                'quota': 500
                            }
                        },
                    },
                    {
                        'name':        'Runbox Addon',
                        'type':        'addon',
                        'subtype':     'emailaddon',
                        'price':       '5.55',
                        'currency':    'EUR',
                        'pid':         '9002',
                        'description': 'More cool stuff for your account',
                        'quotas': {
                            'VirtualDomain': {
                                'type': 'upgrade',
                                'quota': 1
                            }
                        },
                    }
                ]
            }
        };
    }

    upgradeProducts() {
        return {
            'status': 'success',
            'result': {
                'products': [
                    {
                        'allow_multiple': false,
                        'over_quota':  [],
                        'addons_needed': [],
                        'addons_usage': [],
                        'price_with_addons': 13.37,
                        'name':        'Runbox Test',
                        'type':        'subscription',
                        'subtype':     'test',
                        'price':       13.37,
                        'currency':    'EUR',
                        'pid':         1006,
                        'description': 'Test subscription including some stuff',
                        'quotas': {
                            'Alias': {
                                'quota': 100,
                                'type': 'fixed'
                            },
                            'File': {
                                'type': 'fixed',
                                'quota': 2147483648
                            },
                            'Traffic': {
                                'quota': 10737418240,
                                'type': 'fixed'
                            },
                            'VirtualDomain': {
                                'quota': 10,
                                'type': 'fixed'
                            },
                            'Disk': {
                                'type': 'fixed',
                                'quota': 26843545600
                            },
                            'Msg': {
                                'quota': 5000,
                                'type': 'fixed'
                            },
                            'Sent': {
                                'type': 'fixed',
                                'quota': 500
                            }
                        },
                    },
                    {
                        'allow_multiple': false,
                        'over_quota':  [],
                        'addons_needed': [],
                        'addons_usage': [],
                        'price_with_addons': 13.37,
                        'name':        'Runbox Test 3-year',
                        'type':        'subscription',
                        'subtype':     'test',
                        'price':        13.37,
                        'currency':    'EUR',
                        'pid':          10006,
                        'description': 'Test subscription including some stuff',
                        'quotas': {
                            'Alias': {
                                'quota': 100,
                                'type': 'fixed'
                            },
                            'File': {
                                'type': 'fixed',
                                'quota': 2147483648
                            },
                            'Traffic': {
                                'quota': 10737418240,
                                'type': 'fixed'
                            },
                            'VirtualDomain': {
                                'quota': 10,
                                'type': 'fixed'
                            },
                            'Disk': {
                                'type': 'fixed',
                                'quota': 26843545600
                            },
                            'Msg': {
                                'quota': 5000,
                                'type': 'fixed'
                            },
                            'Sent': {
                                'type': 'fixed',
                                'quota': 500
                            }
                        },
                    },
                    {
                        'allow_multiple': true,
                        'over_quota':  [],
                        'addons_needed': [],
                        'addons_usage': [],
                        'price_with_addons': 5.55,
                        'name':        'Runbox Addon',
                        'type':        'addon',
                        'subtype':     'emailaddon',
                        'price':        5.55,
                        'currency':    'EUR',
                        'pid':          9002,
                        'description': 'More cool stuff for your account',
                        'quotas': {
                            'VirtualDomain': {
                                'type': 'upgrade',
                                'quota': 1
                            }
                        },
                    }
                ]
            }
        };
    }

    usageDetails() {
        return {
            'status': 'success',
            'result': {
                'File': {
                    'name': 'File Storage',
                    'usage': 3020561,
                    'percentage_used': 0.140655832365155,
                    'quota': 2147483648,
                    'type': 'bytes'
                },
                'Subaccount': {
                    'usage': 12,
                    'name': 'Medium Subaccounts',
                    'type': 'absolute',
                    'percentage_used': 9.67741935483871,
                    'quota': 124
                },
                'Disk': {
                    'percentage_used': 3.30549178716655,
                    'quota': 27917287424,
                    'type': 'bytes',
                    'usage': 922803643,
                    'name': 'Mail Storage'
                },
                'MicroSubaccount': {
                    'quota': 0,
                    'percentage_used': 0,
                    'type': 'absolute',
                    'usage': 0,
                    'name': 'Micro Subaccounts'
                },
                'MaxSubaccount': {
                    'type': 'absolute',
                    'quota': 0,
                    'percentage_used': 0,
                    'usage': 0,
                    'name': 'Max Subaccounts'
                },
                'MiniSubaccount': {
                    'percentage_used': 11.0,
                    'quota': 100,
                    'type': 'absolute',
                    'name': 'Mini Subaccounts',
                    'usage': 11
                },
                'HostedDomain': {
                    'quota': 0,
                    'percentage_used': 0,
                    'type': 'absolute',
                    'name': 'Hosted Domains',
                    'usage': 0
                },
                'Sent': {
                    'name': 'Sent Email',
                    'usage': 0,
                    'quota': 500,
                    'percentage_used': 0,
                    'type': 'absolute'
                },
                'VirtualDomain': {
                    'usage': 5,
                    'name': 'Domain Names',
                    'type': 'absolute',
                    'percentage_used': 41.6666666666667,
                    'quota': 12
                },
                'Max250Subaccount': {
                    'quota': 0,
                    'percentage_used': 0,
                    'type': 'absolute',
                    'usage': 0,
                    'name': 'Max250 Subaccounts'
                },
                'Max100Subaccount': {
                    'percentage_used': 0,
                    'quota': 0,
                    'type': 'absolute',
                    'name': 'Max100 Subaccounts',
                    'usage': 0
                },
                'Msg': {
                    'name': 'Received Email',
                    'usage': 3,
                    'percentage_used': 0.06,
                    'quota': 5000,
                    'type': 'absolute'
                },
                'Alias': {
                    'type': 'absolute',
                    'quota': 100,
                    'percentage_used': 13.0,
                    'name': 'Aliases',
                    'usage': 13
                }
            },
        };
    }

    createFolder(request, response) {
        let body = '';
        request.on('readable', () => {
            body += request.read() || '';
        });
        request.on('end', () => {
            const params = JSON.parse(body);
            this.folders.push({
                'name': params.new_folder,
                'priority': '999',
                'id': '999',
                'old': 999,
                'parent': null,
                'new': 0,
                'total': 0,
                'folder': params.new_folder,
                'msg_new': 0,
                'msg_total': 0,
                'size': '0',
                'msg_size': '0',
                'subfolders': [],
                'type': 'user'
            });
            response.end(JSON.stringify({ 'status': 'success' }));
        });
    }

    // ------ Files backend: stateful in-memory tree for the Runbox 7 Files app ------
    // Mirrors the proposed /rest/v1/files/* REST contract (see
    // docs/files-rest-api.openapi.yaml). The production backend is Runbox FTP-backed;
    // this mock keeps the exact same wire format so the app code is backend-ready.
    filesTree: { [path: string]: { type: string, mtime: number, size: number, data: any } } = null;

    attachmentContents(): Buffer {
        return Buffer.from('Mock attachment file contents for Runbox 7 e2e\n');
    }

    initFilesTree(): void {
        const now = Math.floor(Date.now() / 1000);
        const t: { [path: string]: { type: string, mtime: number, size: number, data: any } } = {};
        const dir = (path: string) => t[path] = { type: 'directory', mtime: now - 3600, size: 0, data: null };
        const file = (path: string, content: any) => {
            const buf = Buffer.isBuffer(content) ? content : Buffer.from(String(content));
            t[path] = { type: 'file', mtime: now - 7200, size: buf.length, data: buf };
        };
        dir('/');
        dir('/Documents');
        dir('/Photos');
        dir('/empty');
        dir('/many');
        file('/welcome.txt', 'Welcome to Runbox Files!\n');
        file('/Documents/notes.txt', 'Hello from the Runbox mock server.\nSecond line.\n');
        file('/Documents/report.pdf', '%PDF-1.4\nmock report for e2e\n%%EOF\n');
        file('/Documents/todo.md', '# todo\n- upload more files\n');
        file('/Photos/vacation.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
        file('/Photos/pic.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]));
        for (let i = 1; i <= 60; i++) {
            file('/many/file' + (i < 10 ? '0' + i : i) + '.txt', 'file number ' + i + '\n');
        }
        this.filesTree = t;
    }

    filesSubtree(prefix: string): string[] {
        return Object.keys(this.filesTree).filter(
            (path) => path === prefix || path.indexOf(prefix + '/') === 0);
    }

    filesParentOf(path: string): string {
        const idx = path.lastIndexOf('/');
        return idx <= 0 ? '/' : path.substring(0, idx);
    }

    filesBaseName(path: string): string {
        const idx = path.lastIndexOf('/');
        return idx < 0 ? path : path.substring(idx + 1);
    }

    static readonly FILES_QUOTA_BYTES = 10 * 1024 * 1024;

    filesUsedBytes(): number {
        return Object.keys(this.filesTree)
            .filter((p) => this.filesTree[p].type === 'file')
            .reduce((sum, p) => sum + this.filesTree[p].size, 0);
    }

    filesSendError(response: any, status: number, msg: string): void {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ status: 'error', msg }));
    }

    filesSendJSON(response: any, obj: any): void {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(obj));
    }

    filesValidName(name: string): boolean {
        // Control characters are refused at write time: they end up inside
        // response headers (Content-Disposition) and Node rejects them with
        // ERR_INVALID_CHAR -- an uncaught crash for the whole mock server.
        return !!name && name.indexOf('/') < 0 && name !== '.' && name !== '..'
            && name.length < 200 && !/[\x00-\x1f\x7f]/.test(name);
    }

    // RFC 6266 header value: an ASCII-safe quoted fallback for old clients
    // plus the exact (possibly unicode) name percent-encoded as filename*.
    // Filtering the fallback is defense in depth -- names stored before this
    // fix could otherwise still break the header.
    filesDownloadDisposition(name: string): string {
        const fallback = name.replace(/["\\\x00-\x1f\x7f\u0080-\uffff]/g, '');
        return 'attachment; filename="' + fallback + "\"; filename*=UTF-8''" + encodeURIComponent(name);
    }

    filesJoin(dir: string, name: string): string {
        return dir.replace(/\/+$/, '') + '/' + name;
    }

    readFilesJsonBody(request: any, callback: (body: any) => void, response: any): void {
        let body = '';
        request.on('readable', () => body += request.read() || '');
        request.on('end', () => {
            try {
                callback(JSON.parse(body || '{}'));
            } catch (e) {
                this.filesSendError(response, 400, 'Invalid JSON body');
            }
        });
    }

    handleFilesEndpoint(request: any, response: any, requesturl: string): void {
        if (!this.filesTree) {
            this.initFilesTree();
        }
        const u = new URL(requesturl, 'http://localhost:15000');
        const action = u.pathname.substring('/rest/v1/files/'.length);
        const method = request.method;

        if (action === 'list' && method === 'GET') {
            const path = u.searchParams.get('path') || '/';
            const node = this.filesTree[path];
            if (!node || node.type !== 'directory') {
                return this.filesSendError(response, 404, 'No such folder: ' + path);
            }
            const search = (u.searchParams.get('search') || '').toLowerCase();
            let children = Object.keys(this.filesTree).filter(
                (p) => p !== path && this.filesParentOf(p) === path);
            if (search) {
                children = children.filter((p) => this.filesBaseName(p).toLowerCase().indexOf(search) >= 0);
            }
            const sort = u.searchParams.get('sort') || 'name';
            const order = u.searchParams.get('order') === 'desc' ? -1 : 1;
            children.sort((a, b) => {
                const na = this.filesTree[a], nb = this.filesTree[b];
                // folders first, then by the requested field
                if (na.type !== nb.type) {
                    return na.type === 'directory' ? -1 : 1;
                }
                if (sort === 'size') {
                    return order * (na.size - nb.size);
                }
                if (sort === 'mtime') {
                    return order * (na.mtime - nb.mtime);
                }
                return order * this.filesBaseName(a).toLowerCase().localeCompare(this.filesBaseName(b).toLowerCase());
            });
            const offset = parseInt(u.searchParams.get('offset') || '0', 10);
            const limit = Math.min(1000, parseInt(u.searchParams.get('limit') || '25', 10));
            const total = children.length;
            const entries = children.slice(offset, offset + limit).map((p) => ({
                name: this.filesBaseName(p),
                path: p,
                type: this.filesTree[p].type,
                size: this.filesTree[p].size,
                mtime: this.filesTree[p].mtime,
                has_children: this.filesTree[p].type === 'directory'
                    && Object.keys(this.filesTree).some((q) => q.indexOf(p + '/') === 0),
            }));
            return this.filesSendJSON(response, {
                status: 'success',
                result: { path, entries, total, offset, limit },
            });
        }

        if (action === 'quota' && method === 'GET') {
            return this.filesSendJSON(response, {
                status: 'success',
                result: { used: this.filesUsedBytes(), quota: MockServer.FILES_QUOTA_BYTES },
            });
        }

        if (action === 'view' || action === 'download') {
            const path = u.searchParams.get('path') || '';
            const node = this.filesTree[path];
            if (!node || node.type !== 'file') {
                return this.filesSendError(response, 404, 'No such file: ' + path);
            }
            const mimes: { [ext: string]: string } = {
                txt: 'text/plain', md: 'text/plain', log: 'text/plain', json: 'application/json',
                csv: 'text/csv', xml: 'text/xml', pdf: 'application/pdf', png: 'image/png',
                jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
                svg: 'image/svg+xml', ics: 'text/calendar', vcf: 'text/vcard',
            };
            const ext = (path.lastIndexOf('.') >= 0 ? path.substring(path.lastIndexOf('.') + 1) : '').toLowerCase();
            response.setHeader('Content-Type', mimes[ext] || 'application/octet-stream');
            if (action === 'download') {
                response.setHeader('Content-Disposition',
                                   this.filesDownloadDisposition(this.filesBaseName(path)));
            }
            let data = node.data;
            const range = request.headers['range'];
            if (action === 'view' && typeof range === 'string') {
                const m = /^bytes=(\d+)-(\d*)$/.exec(range);
                if (m) {
                    const buf = Buffer.isBuffer(node.data) ? node.data : Buffer.from(node.data || '');
                    const start = parseInt(m[1], 10);
                    const end = m[2] === '' ? buf.length - 1
                        : Math.min(parseInt(m[2], 10), buf.length - 1);
                    if (start <= end && start < buf.length) {
                        response.statusCode = 206;
                        response.setHeader('Content-Range',
                                           'bytes ' + start + '-' + end + '/' + buf.length);
                        data = buf.slice(start, end + 1);
                    }
                }
            }
            response.end(data);
            return;
        }

        if (action === 'mkdir' && method === 'POST') {
            return this.readFilesJsonBody(request, (params) => {
                const path = params.path || '';
                const name = this.filesBaseName(path);
                if (!this.filesValidName(name)) {
                    return this.filesSendError(response, 400, 'Invalid folder name');
                }
                const parent = this.filesTree[this.filesParentOf(path)];
                if (!parent || parent.type !== 'directory') {
                    return this.filesSendError(response, 404, 'Parent folder does not exist');
                }
                if (this.filesTree[path]) {
                    return this.filesSendError(response, 409, 'A file with that name already exists');
                }
                this.filesTree[path] = { type: 'directory', mtime: Math.floor(Date.now() / 1000), size: 0, data: null };
                this.filesSendJSON(response, { status: 'success' });
            }, response);
        }

        if (action === 'rename' && method === 'POST') {
            return this.readFilesJsonBody(request, (params) => {
                const path = params.path || '';
                const newName = params.newName || '';
                if (!this.filesTree[path]) {
                    return this.filesSendError(response, 404, 'No such file or folder: ' + path);
                }
                if (path === '/') {
                    return this.filesSendError(response, 400, 'Cannot rename the root folder');
                }
                if (!this.filesValidName(newName)) {
                    return this.filesSendError(response, 400, 'Invalid name');
                }
                const target = this.filesJoin(this.filesParentOf(path), newName);
                if (this.filesTree[target]) {
                    return this.filesSendError(response, 409, 'A file with that name already exists');
                }
                this.moveSubtree(path, target);
                this.filesSendJSON(response, { status: 'success', result: { path: target } });
            }, response);
        }

        if ((action === 'move' || action === 'copy') && method === 'POST') {
            return this.readFilesJsonBody(request, (params) => {
                const paths: string[] = params.paths || [];
                const destination = params.destination || '';
                const dest = this.filesTree[destination];
                if (!dest || dest.type !== 'directory') {
                    return this.filesSendError(response, 404, 'Destination folder does not exist');
                }
                // Validate the WHOLE batch before mutating anything, so an
                // invalid or overlapping selection can never leave a
                // half-applied result (atomic).
                const claimedTargets = new Set<string>();
                for (const path of paths) {
                    if (!this.filesTree[path]) {
                        return this.filesSendError(response, 404, 'No such file or folder: ' + path);
                    }
                    if (path === '/' || path === destination || destination.indexOf(path + '/') === 0) {
                        return this.filesSendError(response, 400, 'Cannot move or copy a folder into itself');
                    }
                    if (action === 'move') {
                        for (const other of paths) {
                            if (other !== path && other.indexOf(path + '/') === 0) {
                                return this.filesSendError(response, 400,
                                    'Cannot move a folder and one of its subfolders in the same batch');
                            }
                        }
                    }
                    const target = this.filesJoin(destination, this.filesBaseName(path));
                    if (this.filesTree[target]) {
                        return this.filesSendError(response, 409, 'A file with that name already exists');
                    }
                    if (claimedTargets.has(target)) {
                        return this.filesSendError(response, 409,
                            'Two selected items would use the same name in the destination');
                    }
                    claimedTargets.add(target);
                }
                // Audit round 4 (F1): a copy allocates NEW bytes and must
                // respect the quota the /quota endpoint advertises, exactly
                // like upload does: charge the WHOLE batch -- nested
                // folders included -- before touching the tree, so an
                // over-quota copy changes nothing at all. A move allocates
                // no new bytes (they are already counted).
                if (action === 'copy') {
                    let additional = 0;
                    for (const path of paths) {
                        for (const sub of this.filesSubtree(path)) {
                            const node = this.filesTree[sub];
                            if (node && node.type === 'file') {
                                additional += Number(node.size) || 0;
                            }
                        }
                    }
                    if (this.filesUsedBytes() + additional > MockServer.FILES_QUOTA_BYTES) {
                        return this.filesSendError(response, 413,
                            'Not enough disk space (quota exceeded)');
                    }
                }
                for (const path of paths) {
                    const target = this.filesJoin(destination, this.filesBaseName(path));
                    if (action === 'move') {
                        this.moveSubtree(path, target);
                    } else {
                        this.copySubtree(path, target);
                    }
                }
                this.filesSendJSON(response, { status: 'success' });
            }, response);
        }

        if (action === 'delete' && method === 'POST') {
            return this.readFilesJsonBody(request, (params) => {
                const paths: string[] = params.paths || [];
                for (const path of paths) {
                    if (!this.filesTree[path]) {
                        return this.filesSendError(response, 404, 'No such file or folder: ' + path);
                    }
                    if (path === '/') {
                        return this.filesSendError(response, 400, 'Cannot delete the root folder');
                    }
                }
                for (const path of paths) {
                    for (const sub of this.filesSubtree(path)) {
                        delete this.filesTree[sub];
                    }
                }
                this.filesSendJSON(response, { status: 'success' });
            }, response);
        }

        if (action === 'upload' && method === 'POST') {
            const chunks: Buffer[] = [];
            request.on('readable', () => {
                let chunk;
                while ((chunk = request.read()) !== null) {
                    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                }
            });
            let aborted = false;
            request.on('aborted', () => { aborted = true; });
            request.on('end', () => {
                // An interrupted client must never leave a partial file in
                // the tree: 'end' still fires with whatever bytes arrived,
                // and a fragment may well fit the quota -- refuse instead.
                if (aborted) {
                    response.destroy();
                    return;
                }
                const raw = Buffer.concat(chunks);
                const path = u.searchParams.get('path') || '/';
                const parent = this.filesTree[path];
                if (!parent || parent.type !== 'directory') {
                    return this.filesSendError(response, 404, 'Target folder does not exist');
                }
                const contentType = String(request.headers['content-type'] || '');
                let filename = u.searchParams.get('filename') || 'upload.bin';
                let data = raw;
                if (contentType.indexOf('multipart/form-data') >= 0) {
                    const parsed = this.parseMultipartFile(raw, contentType);
                    if (!parsed) {
                        return this.filesSendError(response, 400, 'Malformed multipart upload');
                    }
                    filename = parsed.filename;
                    data = parsed.data;
                }
                if (!this.filesValidName(filename)) {
                    return this.filesSendError(response, 400, 'Invalid filename');
                }
                if (data.length > 25 * 1024 * 1024) {
                    return this.filesSendError(response, 413, 'File too large');
                }
                // Enforce the quota this mock *advertises* from /quota: the
                // stored total (existing tree + the new file) must fit inside
                // it. Previously a single 25 MiB upload sailed past the 10 MiB
                // quota and nothing accumulated, so the quota footer lied.
                if (this.filesUsedBytes() + data.length > MockServer.FILES_QUOTA_BYTES) {
                    return this.filesSendError(response, 413, 'Not enough disk space (quota exceeded)');
                }
                const target = this.filesJoin(path, filename);
                if (this.filesTree[target]) {
                    return this.filesSendError(response, 409, 'A file with that name already exists');
                }
                this.filesTree[target] = { type: 'file', mtime: Math.floor(Date.now() / 1000), size: data.length, data };
                this.filesSendJSON(response, { status: 'success', result: { files: [filename] } });
            });
            return;
        }

        this.filesSendError(response, 404, 'Unknown files endpoint: ' + action);
    }

    // The composer's pre-existing attachment pipeline (not part of the
    // Files API): stores nothing server-side, just acknowledges the
    // upload so the draft card can render the attachment.
    handleUploadAttachment(request: any, response: any): void {
        const chunks = [];
        request.on('readable', () => {
            let chunk;
            while ((chunk = request.read()) !== null) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
        });
        request.on('end', () => {
            // A single upload request may carry SEVERAL `attachment` parts
            // (the composer batches a multi-file selection into one POST), so
            // every part must be echoed back, in order. The old single-part
            // parser silently dropped all but the first.
            const parts = this.parseMultipartFileParts(
                Buffer.concat(chunks), String(request.headers['content-type'] || ''), 'attachment');
            const attachments = parts
                .filter((parsed) => !!parsed.filename)
                .map((parsed) => ({
                    filename: parsed.filename,
                    size: parsed.data.length,
                    contentType: 'application/octet-stream',
                }));
            this.filesSendJSON(response, { status: 'success', result: { attachments } });
        });
    }

    parseMultipartFile(raw: Buffer, contentType: string, fieldName = 'file'): { filename: string, data: Buffer } {
        const parts = this.parseMultipartFileParts(raw, contentType, fieldName);
        return parts.length > 0 ? parts[0] : null;
    }

    // Parses EVERY part of a multipart/form-data body whose field name is
    // fieldName. Boundary handling follows RFC 2046: the boundary line is
    // CRLF-delimited, a trailing "--" closes the body, and part content never
    // includes the CRLF that precedes the next boundary.
    parseMultipartFileParts(raw: Buffer, contentType: string, fieldName = 'file'): { filename: string, data: Buffer }[] {
        const boundaryMatch = contentType.match(/(?:^|;)\s*boundary=([^;]+)/i);
        if (!boundaryMatch) {
            return [];
        }
        const delim = Buffer.from('--' + boundaryMatch[1].trim().replace(/^"|"$/g, ''));
        const out: { filename: string, data: Buffer }[] = [];
        let start = raw.indexOf(delim);
        while (start >= 0) {
            const partStart = start + delim.length;
            if (raw[partStart] === 0x2d && raw[partStart + 1] === 0x2d) {
                break; // closing "--"
            }
            const next = raw.indexOf(delim, partStart);
            let partEnd = next >= 0 ? next : raw.length;
            if (partEnd >= 2 && raw[partEnd - 2] === 0x0d && raw[partEnd - 1] === 0x0a) {
                partEnd -= 2;
            }
            const part = raw.subarray(partStart, partEnd);
            const headerEnd = part.indexOf('\r\n\r\n');
            if (headerEnd >= 0) {
                const headers = part.subarray(0, headerEnd).toString();
                const nameMatch = headers.match(/name="([^"]*)"/);
                if (nameMatch && nameMatch[1] === fieldName) {
                    const fileMatch = headers.match(/filename="([^"]*)"/);
                    const data = part.subarray(headerEnd + 4);
                    out.push({ filename: fileMatch ? fileMatch[1] : 'upload.bin', data });
                }
            }
            start = next;
        }
        return out;
    }

    moveSubtree(from: string, to: string): void {
        for (const sub of this.filesSubtree(from)) {
            const target = to + sub.substring(from.length);
            this.filesTree[target] = this.filesTree[sub];
            delete this.filesTree[sub];
        }
    }

    copySubtree(from: string, to: string): void {
        const now = Math.floor(Date.now() / 1000);
        for (const sub of this.filesSubtree(from)) {
            const node = this.filesTree[sub];
            const target = to + sub.substring(from.length);
            this.filesTree[target] = {
                type: node.type, mtime: now, size: node.size,
                data: Buffer.isBuffer(node.data) ? Buffer.from(node.data) : node.data,
            };
        }
    }

    receipt() {
        return {
            'status': 'success',
            'result': {
                'tid': 31337,
                'time': '2024-01-15T10:30:00',
                'method': 'stripe',
                'status': 0,
                'total': '13.37',
                'amount': '13.37',
                'currency': 'EUR',
                'products': [['Runbox Test', 1]],
                'items': [
                    { 'name': 'Runbox Test', 'quantity': 1, 'price': '13.37' }
                ]
            }
        };
    }

    order() {
        return {
            'status': 'success',
            'result': {
                'total': '13.37',
                'tid':   '31337',
            }
        };
    }

    payment_methods() {
        return {
            'status': 'success',
            'result': {
                'default': null,
                'payment_methods': [
                    {
                        'id': 'e2e_pm_1',
                        'created': 1569212345,
                        'card': {
                            'exp_month': 12,
                            'exp_year': 2020,
                            'brand': 'visa',
                            'last4': 1234,
                            'wallet': null,
                        },
                    },
                    {
                        'id': 'e2e_pm_2',
                        'created': 1569212345,
                        'card': {
                            'exp_month': 12,
                            'exp_year': 2020,
                            'brand': 'mastercard',
                            'last4': 4321,
                            'wallet': { 'type': 'apple_pay' },
                        },
                    }
                ],
            }
        };
    }

    getCalendars() {
        return {
            'status': 'success',
            'result': {
                'calendars': this.calendars,
            }
        };
    }

    handleEvents(request: any, response: any) {
        if (request.method === 'PUT') {
            let body = '';
            request.on('readable', () => {
                body += request.read() || '';
            });
            request.on('end', () => {
                const event = JSON.parse(body);
                if (!event['id']) {
                    event['id'] = 'mock cal/mock-event-' + (this.events.length + 1);
                }
                this.events.push(event);
                response.end(JSON.stringify({
                    'status': 'success',
                    'result': {
                        'id': event['id']
                    },
                }));
            });
        }

        if (request.method === 'GET') {
            response.end(JSON.stringify({
                'status': 'success',
                'result': {
                    'events': this.events,
                },
            }));
        }
    }

    bumpSyncToken() {
        for (const cal of this.calendars) {
            cal.syncToken = cal.syncToken ? cal.syncToken + '1' : 'sync1';
        }
    }

    from_address() {
        return {
            'from_addresses': [
                {
                    'folder': 'Spam', 'email': 'test@example.com',
                    'reply_to': 'test@example.com',
                    'id': 22334, 'name': 'Test user'
                }],
            'status': 'success'
        };
    }

    emailFoldersListResponse() {
        return {
            'status': 'success',
            'result': { 'folders': this.folders }
        };
    }

    auth_challenge_2fa() {
        return {
            'user_status': '0', 'is_2fa_enabled': '1',
            'status': 'error', 'code': 401,
            'message': 'Unauthorized', 'js_action': 'show_options_screen'
        };
    }

    stop() {
        this.server.close();
    }

    profiles_verified() {
        return {
                'results':
                    [{
                        'smtp_username': null,
                        'email': 'a2@example.com',
                        'reference_type': 'aliases',
                        'id': 16455,
                        'smtp_port': null,
                        'smtp_address': null,
                        'is_smtp_enabled': 0,
                        'signature': null,
                        'reference': {},
                        'reply_to': 'a2@example.com',
                        'name': 'a2@example.com',
                        'smtp_password': null,
                        'from_name': 'Hallucinogen',
                        'type': 'main'
                    },
                    {
                        'id': 16456,
                        'email': 'aa1@example.com',
                        'reference_type': 'aliases',
                        'smtp_username': null,
                        'from_name': 'Astrix',
                        'smtp_password': null,
                        'type': 'aliases',
                        'reference': {
                            'domainid': null,
                            'id': 278,
                            'localpart': 'aa1',
                            'virtual_domainid': 16,
                            'virtual_domain': {
                                'catch_all': '',
                                'status': 6,
                                'id': 16,
                                'name': 'example.com'
                            },
                        },
                    },
                     {
                        'smtp_username': null,
                        'email': 'testmail@testmail.com',
                        'reference_type': 'aliases',
                        'id': 16457,
                        'smtp_port': null,
                        'smtp_address': null,
                        'is_smtp_enabled': 0,
                        'signature': null,
                        'reference': {},
                        'name': 'John Doe',
                        'smtp_password': null,
                        'from_name': 'John Doe',
                        'type': 'aliases'
                    },
                     {
                      'smtp_password': null,
                      'from_name': 'Electric Universe',
                      'type': 'external_email',
                      'name': 'Electric Universe',
                      'reference': {
                          'save_sent': 'n',
                          'signature': 'xxx',
                          'use_sig_for_reply': 'NO',
                          'reply_to': 'admin@runbox.com',
                          'name': 'Electric Universe',
                          'default_bcc': '',
                          'email': 'admin@runbox.com',
                          'msg_per_page': 0,
                          'folder': 'Encoding Test',
                          'sig_above': 'NO',
                          'charset': null,
                          'comp_new_window': null,
                          'status': 0
                      },
                      'reply_to': 'admin@runbox.com',
                      'smtp_address': null,
                      'is_smtp_enabled': 0,
                      'signature': 'xxx',
                      'smtp_port': null,
                      'id': 16448,
                      'email': 'admin@runbox.com',
                      'reference_type': 'preference',
                      'smtp_username': null
                     },
                     {

                         'smtp_address': null,
                         'signature': '<p>ą</p>\r\n<p>eex</p>',
                         'is_smtp_enabled': 0,
                         'smtp_port': null,
                         'from_name': 'folder1',
                         'smtp_password': null,
                         'type': 'external_email',
                         'reply_to': 'admin@runbox.com',
                         'reference': {
                             'comp_new_window': null,
                             'status': 0,
                             'charset': null,
                             'folder': 'LALA',
                             'sig_above': 'NO',
                             'email': 'admin@runbox.com',
                             'msg_per_page': 0,
                             'name': 'folder1',
                             'reply_to': 'admin@runbox.com',
                             'default_bcc': '',
                             'use_sig_for_reply': 'YES',
                             'signature': '<p>ą</p>\r\n<p>eex</p>',
                             'save_sent': 'n'
                         },
                         'name': 'folder1',
                         'email': 'admin@runbox.com',
                         'reference_type': 'preference',
                         'smtp_username': null,
                         'id': 16450
                     }
                    ]
        };
    }

    contacts(): any[] {
        return [
            [
                '/contacts/ID-MR-POSTCODE.vcf',
                'BEGIN:VCARD\nVERSION:3.0\nNICKNAME:Postpat\nN:Postcode;Patrick;;;\nUID:ID-MR-POSTCODE\nORG:Post Office #42\n'
                + 'TEL;TYPE=work:333333333\nEMAIL;TYPE=work:patrick@post.no\nFN:Postpat\nEND:VCARD'
            ],
            [
                '/contacts/ID-GROUP1.vcf',
                'BEGIN:VCARD\nVERSION:4.0\nUID:ID-GROUP1\nKIND:GROUP\nFN:Group #1\nMEMBER:urn:uuid:ID-GROUP1-MEMBER1\nEND:VCARD',
            ],
            [
                '/contacts/ID-GROUP1-MEMBER1.vcf',
                'BEGIN:VCARD\nVERSION:3.0\nUID:ID-GROUP1-MEMBER1\nFN:Group #1 member #1\nNOTE:member 1-1 note\nEND:VCARD',
            ],
        ];
    }

    getMessage(mailid: number): any {
        let message_obj = mail_message_obj;
        message_obj.status = 'success';
        if (mailid === 11) {
            message_obj = JSON.parse(JSON.stringify(mail_message_obj));
            const to = message_obj.result.headers['to'];
            delete message_obj.result.headers['to'];
            message_obj.result.headers['cc'] = to;
            message_obj.result.headers['subject'] = 'No \'To\', just \'CC\'';
            message_obj.result.mid = mailid;
        }
        if (mailid === 12) {
            message_obj = JSON.parse(JSON.stringify(mail_message_obj));
            message_obj.result.headers['to'].value[0].address = 'TESTMAIL@TESTMAIL.COM';
            message_obj.result.headers['to'].text = 'TESTMAIL@TESTMAIL.COM';
            message_obj.result.headers['subject'] = 'Default from fix test';
            message_obj.result.mid = mailid;
        }
        if (mailid === 13) {
            message_obj = JSON.parse(JSON.stringify(mail_message_obj));
            const to = message_obj.result.headers['to'];
            delete message_obj.result.headers['to'];
            message_obj.result.headers['cc'] = to;
            message_obj.result.headers['subject'] = '';
            message_obj.result.mid = mailid;
        }
        if (mailid === 15) {
            message_obj = JSON.parse(JSON.stringify(mail_message_obj));
            message_obj.result.headers['subject'] = 'Attachment test';
            message_obj.result.mid = mailid;
            message_obj.result.attachments = [{
                'filename': 'mock-attachment.txt',
                'contentType': 'text/plain',
                'size': 46,
            }];
        }
        // This one warns, we couldnt find it!
        if (mailid === 14) {
            message_obj = {
              'status':'warning',
              'errors': [
                 'Email content missing'
              ]
           };
        }

        return message_obj;
    }
}
