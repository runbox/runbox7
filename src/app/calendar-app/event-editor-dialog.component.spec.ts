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
// MERCHANTABILITY OR FITNESS FOR A PARTICULAR PURPOSE. See the GNU
// General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Runbox 7. If not, see <https://www.gnu.org/licenses/>.
// ---------- END RUNBOX LICENSE ----------

import ICAL from 'ical.js';
import { EventEditorDialogComponent } from './event-editor-dialog.component';
import { RunboxCalendarEvent } from './runbox-calendar-event';

describe('EventEditorDialogComponent', () => {
    function eventWithEnd(dtend: string): RunboxCalendarEvent {
        return new RunboxCalendarEvent(
            'testcal/testev',
            new ICAL.Event(new ICAL.Component([
                'vevent', [
                    [ 'uid',     {}, 'text', 'demo@example.invalid' ],
                    [ 'dtstart', {}, 'date-time', '2027-01-04T09:00:00Z' ],
                    [ 'dtend',   {}, 'date-time', dtend ],
                    [ 'summary', {}, 'text', 'Weekly sync' ],
                ]
            ])),
            ICAL.Time.fromDateTimeString('2027-01-04T09:00:00Z'),
            ICAL.Time.fromDateTimeString(dtend),
            'UTC'
        );
    }

    function openEditor(event: RunboxCalendarEvent): EventEditorDialogComponent {
        return new EventEditorDialogComponent(
            { open: () => null } as any,
            { close: () => null } as any,
            {
                event,
                is_new: false,
                calendars: [{ id: 'testcal/testev', toString: () => 'Test' }],
                settings: {},
            } as any
        );
    }

    it('keeps the stored end time when a timed event is renamed repeatedly', () => {
        const event = eventWithEnd('2027-01-04T10:00:00Z');
        expect(event.end.getHours()).toBe(9);
        expect(event.end.getMinutes()).toBe(59);
        expect(event.end.getSeconds()).toBe(59);

        for (const title of ['Renamed once', 'Renamed twice', 'Renamed thrice']) {
            const editor = openEditor(event);
            editor.event_title = title;
            editor.onSubmitClick();
            expect(event.toIcal()).toContain('DTEND:20270104T100000Z');
        }
        expect(event.toIcal()).toContain('SUMMARY:Renamed thrice');
    });

    it('keeps a one-minute appointment from collapsing to zero length on rename', () => {
        const event = eventWithEnd('2027-01-04T09:01:00Z');

        const editor = openEditor(event);
        editor.event_title = 'Renamed';
        editor.onSubmitClick();

        expect(event.toIcal()).toContain('DTSTART:20270104T090000Z');
        expect(event.toIcal()).toContain('DTEND:20270104T090100Z');
    });
});
