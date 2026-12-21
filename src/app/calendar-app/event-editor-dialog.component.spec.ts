// --------- BEGIN RUNBOX LICENSE ---------
// Copyright (C) 2016-2021 Runbox Solutions AS (runbox.com).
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

import { EventEditorDialogComponent } from './event-editor-dialog.component';
import { RunboxCalendarEvent } from './runbox-calendar-event';
import { RunboxCalendar } from './runbox-calendar';
import { CalendarSettings } from './calendar-settings';
import ICAL from 'ical.js';

// GH-2048: editing only the title of an event must not change its start or end.
describe('EventEditorDialogComponent', () => {
    const calendars = [new RunboxCalendar({ id: 'demo', displayname: 'Demo' })];

    function eventFromIcs(lines: string[]): RunboxCalendarEvent {
        const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN', 'BEGIN:VEVENT',
            'UID:demo@example.invalid', 'DTSTAMP:20261201T000000Z', ...lines,
            'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
        const vevent = new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent('vevent');
        const icalEvent = new ICAL.Event(vevent);
        return new RunboxCalendarEvent('demo/1', icalEvent, icalEvent.startDate, icalEvent.endDate, 'UTC');
    }

    // Opens the editor for an existing event, changes only the title and presses Update,
    // then returns the event as a fresh copy parsed from the saved iCalendar data.
    function renameAndReopen(event: RunboxCalendarEvent, title: string): { event: RunboxCalendarEvent, ical: string } {
        let result: RunboxCalendarEvent;
        const dialogRef = { close: (value: RunboxCalendarEvent) => { result = value; } };
        const dialog = new EventEditorDialogComponent(null, dialogRef as any, {
            event, calendars, settings: new CalendarSettings({}), is_new: false,
        });
        dialog.event_title = title;
        dialog.onSubmitClick();
        const saved = result.toIcal();
        const vevent = new ICAL.Component(ICAL.parse(saved)).getFirstSubcomponent('vevent');
        const icalEvent = new ICAL.Event(vevent);
        return { event: new RunboxCalendarEvent('demo/1', icalEvent, icalEvent.startDate, icalEvent.endDate, 'UTC'), ical: saved };
    }

    // Reads DTSTART/DTEND straight from the saved iCalendar text.
    function icalProp(ical: string, name: string): string {
        const line = ical.split(/\r?\n/).find(l => l.startsWith(name));
        return line ? line.substring(line.indexOf(':') + 1) : undefined;
    }

    it('keeps the end of a timed event when only the title is edited, repeatedly (GH-2048)', () => {
        let event = eventFromIcs(['SUMMARY:Weekly sync', 'DTSTART:20270104T090000Z', 'DTEND:20270104T100000Z']);
        for (let i = 1; i <= 3; i++) {
            const saved = renameAndReopen(event, 'Renamed ' + i);
            event = saved.event;
            expect(event.title).toBe('Renamed ' + i);
            expect(icalProp(saved.ical, 'DTSTART')).toBe('20270104T090000Z', 'start after rename ' + i);
            expect(icalProp(saved.ical, 'DTEND')).toBe('20270104T100000Z', 'end after rename ' + i);
        }
    });

    it('keeps the duration of a one-minute timed event when the title is edited (GH-2048)', () => {
        const saved = renameAndReopen(
            eventFromIcs(['SUMMARY:Short', 'DTSTART:20270104T090000Z', 'DTEND:20270104T090100Z']), 'Short renamed');
        expect(icalProp(saved.ical, 'DTSTART')).toBe('20270104T090000Z');
        expect(icalProp(saved.ical, 'DTEND')).toBe('20270104T090100Z');
    });

    it('keeps the dates of an all-day event when the title is edited (GH-2048)', () => {
        let event = eventFromIcs(['SUMMARY:Holiday', 'DTSTART;VALUE=DATE:20270104', 'DTEND;VALUE=DATE:20270106']);
        for (let i = 1; i <= 2; i++) {
            const saved = renameAndReopen(event, 'Holiday ' + i);
            event = saved.event;
            expect(event.allDay).toBe(true);
            expect(icalProp(saved.ical, 'DTSTART')).toBe('20270104', 'all-day start after rename ' + i);
            expect(icalProp(saved.ical, 'DTEND')).toBe('20270106', 'all-day end after rename ' + i);
        }
    });
});
